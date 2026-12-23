import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME, signAuthToken } from '../middleware/auth.js';
import { User, type IUser } from '../models/User.js';
import {
  authSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../schemas/auth.schema.js';
import { isSmtpConfigured, sendPasswordResetEmail } from '../utils/email.js';
import { AppError } from '../utils/errors.js';

export const OAUTH_STATE_COOKIE_NAME = 'readly_oauth_state';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

function serializeUser(user: Pick<IUser, '_id' | 'email' | 'name' | 'avatarUrl'>) {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name ?? '',
    avatarUrl: user.avatarUrl ?? '',
  };
}

function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(env.googleClientId && env.googleClientSecret);
}

function getGoogleRedirectUri(): string {
  return env.googleRedirectUri || `${env.frontendUrl}/api/auth/google/callback`;
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getProviders(_req: Request, res: Response): void {
  res.status(200).json({
    google: isGoogleOAuthConfigured(),
  });
}

export function startGoogleOAuth(_req: Request, res: Response): void {
  if (!isGoogleOAuthConfigured()) {
    res.redirect(302, `${env.frontendUrl}/login?error=oauth_not_configured`);
    return;
  }

  const state = crypto.randomBytes(24).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');

  const signedState = jwt.sign({ state, codeVerifier }, env.jwtSecret, {
    expiresIn: '10m',
  });

  res.cookie(OAUTH_STATE_COOKIE_NAME, signedState, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 10 * 60 * 1000,
    path: '/',
  });

  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: getGoogleRedirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    access_type: 'online',
    prompt: 'select_account',
  });

  res.redirect(302, `${GOOGLE_AUTH_URL}?${params.toString()}`);
}

export async function googleOAuthCallback(req: Request, res: Response): Promise<void> {
  const redirectWithError = (errorCode: string) => {
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.nodeEnv === 'production',
      path: '/',
    });
    res.redirect(302, `${env.frontendUrl}/login?error=${encodeURIComponent(errorCode)}`);
  };

  if (!isGoogleOAuthConfigured()) {
    redirectWithError('oauth_not_configured');
    return;
  }

  if (typeof req.query.error === 'string' && req.query.error.length > 0) {
    redirectWithError('oauth_cancelled');
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const stateCookie = req.cookies?.[OAUTH_STATE_COOKIE_NAME] as string | undefined;

  if (!code || !state || !stateCookie) {
    redirectWithError('oauth_invalid_state');
    return;
  }

  let codeVerifier = '';
  try {
    const payload = jwt.verify(stateCookie, env.jwtSecret) as jwt.JwtPayload;
    if (
      typeof payload.state !== 'string' ||
      typeof payload.codeVerifier !== 'string' ||
      !safeTimingEqual(payload.state, state)
    ) {
      redirectWithError('oauth_invalid_state');
      return;
    }
    codeVerifier = payload.codeVerifier;
  } catch {
    redirectWithError('oauth_invalid_state');
    return;
  }

  res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  });

  try {
    const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: getGoogleRedirectUri(),
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }).toString(),
    });

    if (!tokenResponse.ok) {
      const errorBody = await tokenResponse.text().catch(() => '');
      console.error('Google OAuth token exchange failed:', tokenResponse.status, errorBody);
      redirectWithError('oauth_failed');
      return;
    }

    const tokenData = (await tokenResponse.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      console.error('Google OAuth token exchange missing access_token');
      redirectWithError('oauth_failed');
      return;
    }

    const userInfoResponse = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userInfoResponse.ok) {
      const errorBody = await userInfoResponse.text().catch(() => '');
      console.error('Google OAuth userinfo failed:', userInfoResponse.status, errorBody);
      redirectWithError('oauth_failed');
      return;
    }

    const profile = (await userInfoResponse.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email) {
      console.error('Google OAuth userinfo missing sub or email');
      redirectWithError('oauth_failed');
      return;
    }

    if (profile.email_verified === false) {
      redirectWithError('oauth_unverified_email');
      return;
    }

    const normalizedEmail = profile.email.toLowerCase().trim();
    let user = await User.findOne({ googleId: profile.sub });

    if (!user) {
      user = await User.findOne({ email: normalizedEmail });
      if (user) {
        user.googleId = profile.sub;
        if (!user.name && profile.name) user.name = profile.name;
        if (!user.avatarUrl && profile.picture) user.avatarUrl = profile.picture;
        await user.save();
      } else {
        user = await User.create({
          email: normalizedEmail,
          googleId: profile.sub,
          name: profile.name ?? '',
          avatarUrl: profile.picture ?? '',
          passwordHash: null,
        });
      }
    } else {
      let dirty = false;
      if (profile.name && user.name !== profile.name) {
        user.name = profile.name;
        dirty = true;
      }
      if (profile.picture && user.avatarUrl !== profile.picture) {
        user.avatarUrl = profile.picture;
        dirty = true;
      }
      if (dirty) await user.save();
    }

    const authToken = signAuthToken({ id: user._id.toString(), email: user.email });
    setAuthCookie(res, authToken);
    res.redirect(302, `${env.frontendUrl}/dashboard`);
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    redirectWithError('oauth_failed');
  }
}

export async function register(req: Request, res: Response): Promise<void> {
  const { email, password } = authSchema.parse(req.body);
  const normalizedEmail = email.toLowerCase();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ email: normalizedEmail, passwordHash });
  const serialized = serializeUser(user);

  setAuthCookie(res, signAuthToken({ id: serialized.id, email: serialized.email }));
  res.status(201).json({ user: serialized });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = authSchema.parse(req.body);
  const normalizedEmail = email.toLowerCase();

  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (!user.passwordHash) {
    throw new AppError(
      401,
      'OAUTH_ACCOUNT',
      'This account uses Google Sign-In. Please continue with Google or reset your password.'
    );
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const serialized = serializeUser(user);
  setAuthCookie(res, signAuthToken({ id: serialized.id, email: serialized.email }));
  res.status(200).json({ user: serialized });
}

export function logout(_req: Request, res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  });
  res.status(200).json({ ok: true });
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await User.findById(req.user!.id).select('email name avatarUrl').lean();
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists');
  }
  res.status(200).json({ user: serializeUser(user) });
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const { email } = forgotPasswordSchema.parse(req.body);

  if (!isSmtpConfigured()) {
    throw new AppError(
      503,
      'SMTP_NOT_CONFIGURED',
      'Email service is not configured. Please set SMTP credentials in backend/.env.'
    );
  }

  const normalizedEmail = email.toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (user) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.resetTokenHash = tokenHash;
    user.resetTokenExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const resetUrl = `${env.frontendUrl}/login?mode=reset&token=${encodeURIComponent(rawToken)}`;
    await sendPasswordResetEmail(user.email, resetUrl);
  }

  res.status(200).json({
    message: 'If an account exists for that email, a password reset link has been sent.',
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const { token, password } = resetPasswordSchema.parse(req.body);
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    resetTokenHash: tokenHash,
    resetTokenExpiresAt: { $gt: new Date() },
  });

  if (!user) {
    throw new AppError(400, 'INVALID_RESET_TOKEN', 'Reset link is invalid or has expired');
  }

  user.passwordHash = await bcrypt.hash(password, 10);
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
  await user.save();

  res.status(200).json({ message: 'Password updated successfully. You can now log in.' });
}

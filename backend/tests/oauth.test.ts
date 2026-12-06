import crypto from 'node:crypto';
import fs from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';

let mongoServer: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  const systemBinary = fs.existsSync('/opt/homebrew/bin/mongod')
    ? '/opt/homebrew/bin/mongod'
    : undefined;

  mongoServer = await MongoMemoryServer.create({
    binary: systemBinary ? { systemBinary } : undefined,
  });
  await connectDB(mongoServer.getUri());
});

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await User.deleteMany({});
  env.googleClientId = 'test-google-client-id';
  env.googleClientSecret = 'test-google-client-secret';
  env.googleRedirectUri = 'http://localhost:3000/api/auth/google/callback';
  env.frontendUrl = 'http://localhost:3000';
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Google OAuth 2.0 flow', () => {
  it('reports google provider availability via /api/auth/providers', async () => {
    const enabled = await request(app).get('/api/auth/providers');
    expect(enabled.status).toBe(200);
    expect(enabled.body).toEqual({ google: true });

    env.googleClientId = '';
    env.googleClientSecret = '';
    const disabled = await request(app).get('/api/auth/providers');
    expect(disabled.status).toBe(200);
    expect(disabled.body).toEqual({ google: false });
  });

  it('redirects to login error when OAuth is not configured', async () => {
    env.googleClientId = '';
    env.googleClientSecret = '';

    const res = await request(app).get('/api/auth/google');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://localhost:3000/login?error=oauth_not_configured');
  });

  it('completes full PKCE authorization code flow and creates an OAuth user', async () => {
    const agent = request.agent(app);

    const startRes = await agent.get('/api/auth/google');
    expect(startRes.status).toBe(302);

    const authLocation = new URL(startRes.headers.location);
    expect(authLocation.origin + authLocation.pathname).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth'
    );
    expect(authLocation.searchParams.get('client_id')).toBe('test-google-client-id');
    expect(authLocation.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/auth/google/callback'
    );
    expect(authLocation.searchParams.get('response_type')).toBe('code');
    expect(authLocation.searchParams.get('scope')).toBe('openid email profile');
    expect(authLocation.searchParams.get('code_challenge_method')).toBe('S256');

    const state = authLocation.searchParams.get('state')!;
    const codeChallenge = authLocation.searchParams.get('code_challenge')!;
    expect(state.length).toBeGreaterThan(10);
    expect(codeChallenge.length).toBeGreaterThan(20);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'google-access-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: 'google-sub-123',
            email: 'Reader.OAuth@Example.com',
            email_verified: true,
            name: 'OAuth Reader',
            picture: 'https://example.com/avatar.png',
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        )
      );

    const callbackRes = await agent
      .get('/api/auth/google/callback')
      .query({ code: 'auth-code-xyz', state });

    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.location).toBe('http://localhost:3000/dashboard');

    // Verify PKCE code_verifier hashes to code_challenge
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const tokenCallBody = new URLSearchParams(fetchSpy.mock.calls[0][1]?.body as string);
    expect(tokenCallBody.get('code')).toBe('auth-code-xyz');
    expect(tokenCallBody.get('grant_type')).toBe('authorization_code');
    const codeVerifier = tokenCallBody.get('code_verifier')!;
    const recomputedChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');
    expect(recomputedChallenge).toBe(codeChallenge);

    // Session cookie works on /api/auth/me
    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toMatchObject({
      email: 'reader.oauth@example.com',
      name: 'OAuth Reader',
      avatarUrl: 'https://example.com/avatar.png',
    });

    // OAuth-only account cannot sign in via password until password is set
    const pwLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'reader.oauth@example.com', password: 'password123' });
    expect(pwLogin.status).toBe(401);
    expect(pwLogin.body.error.code).toBe('OAUTH_ACCOUNT');
  });

  it('links Google account to existing email/password user and supports multiple non-OAuth users', async () => {
    const agent1 = request.agent(app);
    await agent1
      .post('/api/auth/register')
      .send({ email: 'existing@example.com', password: 'password123' })
      .expect(201);

    // Second password-only user ensures partial unique googleId index does not collide on null/undefined
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'second@example.com', password: 'password123' })
      .expect(201);

    const startRes = await agent1.get('/api/auth/google');
    const state = new URL(startRes.headers.location).searchParams.get('state')!;

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'tok' }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: 'google-sub-existing',
            email: 'existing@example.com',
            email_verified: true,
            name: 'Existing User',
          }),
          { status: 200 }
        )
      );

    const cb = await agent1.get('/api/auth/google/callback').query({ code: 'c1', state });
    expect(cb.status).toBe(302);
    expect(cb.headers.location).toBe('http://localhost:3000/dashboard');

    const users = await User.find({ email: 'existing@example.com' });
    expect(users).toHaveLength(1);
    expect(users[0].googleId).toBe('google-sub-existing');
  });

  it('rejects invalid state, cancelled OAuth, unverified emails, and failed token exchanges', async () => {
    const agent = request.agent(app);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // User cancelled at consent screen
    const cancelled = await agent
      .get('/api/auth/google/callback')
      .query({ error: 'access_denied' });
    expect(cancelled.status).toBe(302);
    expect(cancelled.headers.location).toBe('http://localhost:3000/login?error=oauth_cancelled');

    // Missing cookie / invalid state
    const badState = await agent
      .get('/api/auth/google/callback')
      .query({ code: 'abc', state: 'wrong-state' });
    expect(badState.status).toBe(302);
    expect(badState.headers.location).toBe('http://localhost:3000/login?error=oauth_invalid_state');
    expect(fetchSpy).not.toHaveBeenCalled();

    // Start valid flow, then return mismatched state
    await agent.get('/api/auth/google').expect(302);
    const mismatched = await agent
      .get('/api/auth/google/callback')
      .query({ code: 'abc', state: 'tampered-state' });
    expect(mismatched.status).toBe(302);
    expect(mismatched.headers.location).toBe(
      'http://localhost:3000/login?error=oauth_invalid_state'
    );
    expect(fetchSpy).not.toHaveBeenCalled();

    // Unverified Google email
    const start2 = await agent.get('/api/auth/google');
    const state2 = new URL(start2.headers.location).searchParams.get('state')!;
    fetchSpy
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'tok' }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: 'sub-unverified',
            email: 'unverified@example.com',
            email_verified: false,
          }),
          { status: 200 }
        )
      );

    const unverifiedRes = await agent
      .get('/api/auth/google/callback')
      .query({ code: 'c2', state: state2 });
    expect(unverifiedRes.status).toBe(302);
    expect(unverifiedRes.headers.location).toBe(
      'http://localhost:3000/login?error=oauth_unverified_email'
    );
    await agent.get('/api/auth/me').expect(401);

    // Failed token exchange
    const start3 = await agent.get('/api/auth/google');
    const state3 = new URL(start3.headers.location).searchParams.get('state')!;
    fetchSpy.mockResolvedValueOnce(new Response('bad_request', { status: 400 }));

    const failedRes = await agent
      .get('/api/auth/google/callback')
      .query({ code: 'c3', state: state3 });
    expect(failedRes.status).toBe(302);
    expect(failedRes.headers.location).toBe('http://localhost:3000/login?error=oauth_failed');
  });
});

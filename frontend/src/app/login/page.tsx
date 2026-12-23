'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ApiError, GOOGLE_OAUTH_URL, authApi } from '@/lib/api';
import { ReadlyLogo } from '@/components/ReadlyLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuthStore } from '@/store/useAuthStore';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_cancelled: 'Google sign-in was cancelled.',
  oauth_invalid_state: 'Security verification failed. Please try signing in with Google again.',
  oauth_failed: 'Could not complete Google sign-in. Please try again.',
  oauth_not_configured:
    'Google OAuth is not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
  oauth_unverified_email: 'Your Google account email must be verified to sign in.',
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.03 21.14 7.19 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.01c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.25H1.02A11.96 11.96 0 0 0 0 11.7c0 1.93.46 3.76 1.02 5.45l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.19 0 3.03 2.86 1.02 6.85l4.01 3.14c.98-2.95 3.73-5.24 6.97-5.24Z"
      />
    </svg>
  );
}

const DECORATIVE_SPINES = [
  { h: 'h-20', w: 'w-5', bg: 'bg-[#F6F2E9]/14' },
  { h: 'h-28', w: 'w-7', bg: 'bg-[#DBA44E]/35' },
  { h: 'h-24', w: 'w-6', bg: 'bg-[#F6F2E9]/18' },
  { h: 'h-32', w: 'w-8', bg: 'bg-[#66B89A]/28' },
  { h: 'h-22', w: 'w-5', bg: 'bg-[#F6F2E9]/12' },
  { h: 'h-26', w: 'w-6', bg: 'bg-[#F6F2E9]/22' },
  { h: 'h-30', w: 'w-7', bg: 'bg-[#DBA44E]/24' },
  { h: 'h-20', w: 'w-6', bg: 'bg-[#F6F2E9]/14' },
];

function AuthFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, checked, fetchMe, setUser } = useAuthStore();

  const paramMode = searchParams.get('mode') as AuthMode | null;
  const resetToken = searchParams.get('token') ?? '';
  const oauthErrorParam = searchParams.get('error') ?? '';

  const [mode, setMode] = useState<AuthMode>(
    paramMode === 'register' || paramMode === 'forgot' || paramMode === 'reset'
      ? paramMode
      : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [googleEnabled, setGoogleEnabled] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(OAUTH_ERROR_MESSAGES[oauthErrorParam] ?? '');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (
      paramMode === 'login' ||
      paramMode === 'register' ||
      paramMode === 'forgot' ||
      paramMode === 'reset'
    ) {
      setMode(paramMode);
    }
  }, [paramMode]);

  useEffect(() => {
    if (oauthErrorParam) {
      setError(OAUTH_ERROR_MESSAGES[oauthErrorParam] ?? 'Authentication failed. Please try again.');
    }
  }, [oauthErrorParam]);

  useEffect(() => {
    if (!checked) {
      void fetchMe();
    }
  }, [checked, fetchMe]);

  useEffect(() => {
    let active = true;
    authApi
      .providers()
      .then((res) => {
        if (active) setGoogleEnabled(res.google);
      })
      .catch(() => {
        // leave default true so server redirect handles configuration state
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user && mode !== 'reset') {
      router.replace('/dashboard');
    }
  }, [user, mode, router]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setNotice('');
    setPassword('');
    setConfirmPassword('');
  };

  const handleGoogleSignIn = () => {
    if (!googleEnabled) {
      setError(OAUTH_ERROR_MESSAGES.oauth_not_configured);
      return;
    }
    window.location.assign(GOOGLE_OAUTH_URL);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (mode === 'register' || mode === 'reset') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await authApi.login(email.trim(), password);
        setUser(res.user);
        router.push('/dashboard');
      } else if (mode === 'register') {
        const res = await authApi.register(email.trim(), password);
        setUser(res.user);
        router.push('/dashboard');
      } else if (mode === 'forgot') {
        const res = await authApi.forgotPassword(email.trim());
        setNotice(res.message);
      } else if (mode === 'reset') {
        if (!resetToken) {
          setError('Missing password reset token. Request a new reset link.');
          return;
        }
        const res = await authApi.resetPassword(resetToken, password);
        setNotice(res.message);
        setMode('login');
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  const showOAuthSection = mode === 'login' || mode === 'register';

  return (
    <div className="paper-grain min-h-screen bg-[var(--paper-bg)] lg:grid lg:grid-cols-12">
      {/* Left Split-Leaf Ex Libris Cover Panel (desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#274059] p-12 text-[#F7F2E7] dark:bg-[#16212D] lg:col-span-5 lg:flex">
        <span
          aria-hidden="true"
          className="book-spine-crease pointer-events-none absolute inset-y-0 left-0 w-10 opacity-70"
        />

        <div className="relative z-10">
          <Link href="/" className="inline-block rounded-lg">
            <ReadlyLogo size="md" tone="inverted" />
          </Link>
        </div>

        <div className="relative z-10 max-w-sm space-y-6">
          <span
            aria-hidden="true"
            className="block h-[2px] w-10 rounded-full bg-[#DBA44E]/80"
          />
          <blockquote className="font-display text-[1.85rem] font-normal italic leading-[1.3] tracking-[-0.01em] text-[#FCFBF7]">
            “A room without books is like a body without a soul.”
          </blockquote>
          <p className="text-sm text-[#F7F2E7]/72">
            Your private catalog for physical shelves, bookmarked pages, and the stories you
            share with friends.
          </p>
        </div>

        {/* Quiet minimal row of standing book spines */}
        <div aria-hidden="true" className="relative z-10">
          <div className="flex items-end gap-2">
            {DECORATIVE_SPINES.map((spine, idx) => (
              <div
                key={idx}
                className={`${spine.h} ${spine.w} ${spine.bg} rounded-t-[3px] border border-[#FCFBF7]/15 ${
                  idx === 5 ? 'origin-bottom rotate-6' : ''
                }`}
              />
            ))}
          </div>
          <div className="h-[2px] w-full rounded-full bg-[#FCFBF7]/20" />
        </div>
      </aside>

      {/* Right Flyleaf Auth Form */}
      <div className="flex min-h-screen flex-col px-5 py-6 sm:px-8 lg:col-span-7">
        <div className="mx-auto flex w-full max-w-md items-center justify-between lg:max-w-lg lg:justify-end">
          <Link href="/" className="lg:hidden">
            <ReadlyLogo size="sm" />
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-10">
          <div
            style={{ boxShadow: 'var(--shadow-card)' }}
            className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-7 sm:p-8"
          >
            {showOAuthSection && (
              <div className="mb-6 grid grid-cols-2 rounded-xl bg-[var(--paper-muted)] p-1">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`rounded-lg py-2 text-sm font-medium transition ${
                    mode === 'login'
                      ? 'bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`rounded-lg py-2 text-sm font-medium transition ${
                    mode === 'register'
                      ? 'bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  Register
                </button>
              </div>
            )}

            <h1 className="font-display text-2xl font-medium text-[var(--ink-primary)]">
              {mode === 'login' && 'Welcome back to your shelves'}
              {mode === 'register' && 'Create your private library'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'reset' && 'Choose a new password'}
            </h1>
            <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
              {mode === 'login' && 'Sign in to revisit your collection and pick up where you left off.'}
              {mode === 'register' && 'Your shelves, reading progress, and loans always stay private.'}
              {mode === 'forgot' && 'Enter your account email and we will send a reset link.'}
              {mode === 'reset' && 'Enter your new password below.'}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
              >
                {error}
              </div>
            )}
            {notice && (
              <div className="mt-4 rounded-lg border border-[var(--forest)]/30 bg-[var(--forest-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--forest)]">
                {notice}
              </div>
            )}

            {showOAuthSection && (
              <div className="mt-6">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper-bg)] px-4 py-2.5 text-sm font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)]"
                >
                  <GoogleIcon />
                  <span>Continue with Google</span>
                </button>

                {!googleEnabled && (
                  <p className="mt-1.5 text-center text-[11px] text-[var(--ink-muted)]">
                    Google OAuth requires server configuration.
                  </p>
                )}

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-[var(--paper-border)]" />
                  <span className="text-xs text-[var(--ink-muted)]">or continue with email</span>
                  <div className="h-px flex-1 bg-[var(--paper-border)]" />
                </div>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className={showOAuthSection ? 'space-y-4' : 'mt-5 space-y-4'}
            >
              {mode !== 'reset' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
                  />
                </div>
              )}

              {mode !== 'forgot' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                    {mode === 'reset' ? 'New Password' : 'Password'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
                  />
                </div>
              )}

              {(mode === 'register' || mode === 'reset') && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[#FCFBF7] shadow-xs transition hover:opacity-92 disabled:opacity-50 dark:text-[#121519]"
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                  ? 'Create Account'
                  : mode === 'forgot'
                  ? 'Send Reset Link'
                  : 'Save New Password'}
              </button>
            </form>

            <div className="mt-5 text-center text-xs text-[var(--ink-secondary)]">
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="font-medium text-[var(--accent)] hover:underline"
                >
                  Forgot your password?
                </button>
              )}
              {(mode === 'forgot' || mode === 'reset') && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-medium text-[var(--accent)] hover:underline"
                >
                  Back to Sign In
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-secondary)]">
          Loading…
        </div>
      }
    >
      <AuthFormContent />
    </Suspense>
  );
}

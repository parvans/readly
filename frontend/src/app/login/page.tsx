'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ApiError, authApi } from '@/lib/api';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuthStore } from '@/store/useAuthStore';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

function AuthFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, checked, fetchMe, setUser } = useAuthStore();

  const paramMode = searchParams.get('mode') as AuthMode | null;
  const resetToken = searchParams.get('token') ?? '';

  const [mode, setMode] = useState<AuthMode>(
    paramMode === 'register' || paramMode === 'forgot' || paramMode === 'reset'
      ? paramMode
      : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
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
    if (!checked) {
      void fetchMe();
    }
  }, [checked, fetchMe]);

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

  return (
    <div className="flex min-h-screen flex-col bg-[var(--paper-bg)] px-4 py-6">
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 text-base font-semibold tracking-tight text-[var(--ink-primary)]"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-xs font-bold text-white">
            R
          </span>
          <span>Readly</span>
        </Link>
        <ThemeToggle />
      </div>

      <div className="mx-auto my-auto w-full max-w-md py-10">
        <div className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-7 shadow-sm">
          {(mode === 'login' || mode === 'register') && (
            <div className="mb-6 grid grid-cols-2 rounded-xl bg-[var(--paper-muted)] p-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-lg py-2 text-sm font-medium transition ${
                  mode === 'login'
                    ? 'bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)]'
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
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                Register
              </button>
            </div>
          )}

          <h1 className="text-xl font-semibold text-[var(--ink-primary)]">
            {mode === 'login' && 'Welcome back'}
            {mode === 'register' && 'Create your library'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'reset' && 'Choose a new password'}
          </h1>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            {mode === 'login' && 'Sign in to access your private book collection.'}
            {mode === 'register' && 'Your shelves, reading progress, and loans stay private.'}
            {mode === 'forgot' && 'Enter your account email and we will send a reset link.'}
            {mode === 'reset' && 'Enter your new password below.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-lg border border-[var(--forest)]/30 bg-[var(--forest-soft)] px-3 py-2 text-xs text-[var(--forest)]">
                {notice}
              </div>
            )}

            {mode !== 'reset' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  {mode === 'reset' ? 'New Password' : 'Password'}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            {(mode === 'register' || mode === 'reset') && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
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

          <div className="mt-4 text-center text-xs text-[var(--ink-secondary)]">
            {mode === 'login' && (
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="text-[var(--accent)] hover:underline"
              >
                Forgot your password?
              </button>
            )}
            {(mode === 'forgot' || mode === 'reset') && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-[var(--accent)] hover:underline"
              >
                Back to Sign In
              </button>
            )}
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
          Loading...
        </div>
      }
    >
      <AuthFormContent />
    </Suspense>
  );
}

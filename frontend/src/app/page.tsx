'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowRight,
  BookMarked,
  BookOpenCheck,
  Github,
  Layers,
  Linkedin,
} from 'lucide-react';
import { BookshelfMatrixCanvas } from '@/components/BookshelfMatrixCanvas';
import { ReadlyLogo } from '@/components/ReadlyLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuthStore } from '@/store/useAuthStore';

export default function LandingPage() {
  const { user, checked, fetchMe } = useAuthStore();

  useEffect(() => {
    if (!checked) {
      void fetchMe();
    }
  }, [checked, fetchMe]);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <BookshelfMatrixCanvas />

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
        <ReadlyLogo size="md" />

        <div className="flex items-center gap-3">
          <ThemeToggle />
          {user ? (
            <Link
              href="/dashboard"
              className="rounded-lg bg-[var(--ink-primary)] px-4 py-2 text-sm font-medium text-[var(--paper-bg)] transition hover:opacity-90"
            >
              Open Library
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)]"
            >
              Sign In
            </Link>
          )}
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-6 pb-20 pt-14 sm:pt-20">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">
            Personal Physical Library
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-5xl">
            Every physical book you own, cleanly indexed.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-[var(--ink-secondary)] sm:text-lg">
            Readly skips the social feeds and clutter. Organize books by custom categories and exact
            physical shelves, log page-by-page reading progress, and remember who borrowed your
            copies.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={user ? '/dashboard' : '/login?mode=register'}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:opacity-90"
            >
              <span>{user ? 'Go to Library Dashboard' : 'Create Your Private Library'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            {!user && (
              <Link
                href="/login"
                className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-5 py-3 text-sm font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)]"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>

        <section className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]/92 p-5 backdrop-blur-[2px]">
            <BookMarked className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="mt-3 text-sm font-semibold">Focused Catalog</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Track Title, Author, optional ISBN, page count, and instant search across your private
              shelf inventory.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]/92 p-5 backdrop-blur-[2px]">
            <Layers className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="mt-3 text-sm font-semibold">Physical Shelves</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Map Room / Bookcase / Shelf hierarchies or custom spots like “Bedroom Desk - Top”.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]/92 p-5 backdrop-blur-[2px]">
            <BookOpenCheck className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="mt-3 text-sm font-semibold">Page Progress</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Log your current page number in seconds; reading state and completion update
              automatically.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]/92 p-5 backdrop-blur-[2px]">
            <ArrowLeftRight className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="mt-3 text-sm font-semibold">Lending Tracker</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              See overdue loans at a glance, mark books returned in one click, and keep full loan
              history.
            </p>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[var(--paper-border)] bg-[var(--paper-bg)]/90 backdrop-blur-[2px]">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-6 py-6 text-xs text-[var(--ink-secondary)] sm:flex-row">
          <p>© 2026 Readly · Build by Parvan S</p>
          <div className="flex items-center gap-4">
            <a
              href="https://www.linkedin.com/in/parvans"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 transition hover:text-[var(--ink-primary)]"
            >
              <Linkedin className="h-3.5 w-3.5" />
              <span>LinkedIn</span>
            </a>
            <a
              href="https://github.com/parvans"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 transition hover:text-[var(--ink-primary)]"
            >
              <Github className="h-3.5 w-3.5" />
              <span>GitHub</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

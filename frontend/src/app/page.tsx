'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  BookMarked,
  BookOpenCheck,
  Github,
  Layers,
  Linkedin,
} from 'lucide-react';
import { BookCover } from '@/components/BookCover';
import { BookshelfMatrixCanvas } from '@/components/BookshelfMatrixCanvas';
import { ReadlyLogo } from '@/components/ReadlyLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuthStore } from '@/store/useAuthStore';

const FEATURES = [
  {
    icon: BookMarked,
    title: 'Focused catalog',
    description:
      'Keep title, author, optional ISBN, and page count in one calm index you can search in a heartbeat.',
  },
  {
    icon: Layers,
    title: 'Physical shelves',
    description:
      'Map rooms, bookcases, and favorite corners like “Bedroom Desk - Top” so no volume goes missing.',
  },
  {
    icon: BookOpenCheck,
    title: 'Page progress',
    description:
      'Bookmark your current page in seconds. Reading state and completion update on their own.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Lending ledger',
    description:
      'Remember every friend who borrowed a copy, spot overdue returns, and keep the full history.',
  },
];

export default function LandingPage() {
  const { user, checked, fetchMe } = useAuthStore();

  useEffect(() => {
    if (!checked) {
      void fetchMe();
    }
  }, [checked, fetchMe]);

  return (
    <div className="paper-grain relative flex min-h-screen flex-col overflow-hidden bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <BookshelfMatrixCanvas />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5 sm:px-8">
        <ReadlyLogo size="md" />

        <div className="flex items-center gap-3">
          <ThemeToggle />
          {user ? (
            <Link
              href="/dashboard"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[#FCFBF7] shadow-xs transition hover:opacity-92 dark:text-[#121519]"
            >
              Open Library
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-lg border border-[var(--paper-border-strong)] bg-[var(--paper-surface)]/90 px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] backdrop-blur-xs transition hover:border-[var(--accent)]"
            >
              Sign In
            </Link>
          )}
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-6 pb-20 pt-10 sm:px-8 sm:pt-16">
        {/* Asymmetric Hero: Literary Copy + Tactile Living Bookplate Shelf */}
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="animate-hero-settle lg:col-span-7">
            <h1 className="font-display max-w-[16ch] text-[2.6rem] font-medium leading-[1.07] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[3.5rem]">
              Every physical book you own, cleanly indexed.
            </h1>
            <p className="mt-6 max-w-[54ch] text-base leading-relaxed text-[var(--ink-secondary)] sm:text-[1.1rem]">
              A quiet home for the books on your shelves. Organize volumes by room and genre,
              tuck a digital bookmark at your latest page, and always remember who borrowed a
              favorite copy.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                href={user ? '/dashboard' : '/login?mode=register'}
                className="inline-flex items-center justify-center rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-[#FCFBF7] shadow-sm transition hover:opacity-92 dark:text-[#121519]"
              >
                {user ? 'Go to Library Dashboard' : 'Create Your Private Library'}
              </Link>
              {!user && (
                <Link
                  href="/login"
                  className="rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper-surface)]/90 px-6 py-3 text-sm font-semibold text-[var(--ink-primary)] backdrop-blur-xs transition hover:border-[var(--accent)]"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>

          {/* Tactile Shelf Vignette */}
          <div
            aria-hidden="true"
            className="animate-hero-settle-delay mx-auto w-full max-w-md lg:col-span-5 lg:max-w-none"
          >
            <div
              style={{ boxShadow: 'var(--shadow-card)' }}
              className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]/94 p-6 pb-5 backdrop-blur-xs sm:p-7 sm:pb-6"
            >
              {/* Three cloth-bound editions resting on a quiet shelf ledge */}
              <div className="flex items-end justify-center gap-4 px-2 pb-3 pt-2">
                <div className="-rotate-2 transition-transform duration-300 hover:rotate-0">
                  <BookCover
                    title="Invisible Cities"
                    author="Italo Calvino"
                    size="sm"
                    className="h-36 w-[98px]"
                  />
                </div>
                <div className="relative -translate-y-2.5">
                  <BookCover
                    title="The Shadow of the Wind"
                    author="Carlos Ruiz Zafón"
                    size="sm"
                    className="h-44 w-[118px]"
                  />
                  <span className="absolute right-4 -bottom-3 h-5 w-2.5 rounded-b-[2px] bg-[var(--brass)] shadow-xs" />
                </div>
                <div className="rotate-2 transition-transform duration-300 hover:rotate-0">
                  <BookCover
                    title="A Field Guide to Getting Lost"
                    author="Rebecca Solnit"
                    size="sm"
                    className="h-32 w-[90px]"
                  />
                </div>
              </div>

              {/* Linen shelf ledge */}
              <div className="shelf-ledge h-2.5 w-full rounded-full shadow-inner" />

              {/* Quiet bookmark note beneath the shelf */}
              <div className="mt-5 flex items-start justify-between gap-4 border-t border-[var(--paper-border)] pt-4">
                <div>
                  <p className="font-display text-base font-medium text-[var(--ink-primary)]">
                    The Shadow of the Wind
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                    Nightstand shelf, left by your reading lamp
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold tabular-nums text-[var(--accent)]">
                  p. 214 / 487
                </span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
                <div className="h-full w-[44%] rounded-full bg-[var(--accent)]" />
              </div>

              <div className="mt-4 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--forest)]" />
                  1 on shelf
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                  1 reading now
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--brass)]" />
                  1 lent to Maya
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Quiet Editorial Ledger — unboxed, top hairline rules */}
        <section
          aria-label="What Readly helps you keep track of"
          className="mt-20 grid gap-8 sm:grid-cols-2 lg:mt-24 lg:grid-cols-4"
        >
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="border-t border-[var(--paper-border-strong)]/80 pt-5"
              >
                <Icon className="h-5 w-5 text-[var(--accent)]" strokeWidth={1.75} />
                <h2 className="font-display mt-3.5 text-lg font-medium text-[var(--ink-primary)]">
                  {feature.title}
                </h2>
                <p className="mt-2 max-w-[34ch] text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </section>
      </main>

      <footer className="relative z-10 border-t border-[var(--paper-border)] bg-[var(--paper-bg)]/85 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-6 text-xs text-[var(--ink-secondary)] sm:flex-row sm:px-8">
          <p>© 2026 Readly · Build by Parvan S</p>
          <div className="flex items-center gap-5">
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

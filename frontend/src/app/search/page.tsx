'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BookmarkPlus, Check, CheckCircle2, Loader2, Search, X } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { AuthGuard } from '@/components/AuthGuard';
import { BookCover } from '@/components/BookCover';
import { ApiError, wishlistApi } from '@/lib/api';
import { useBookSearchStore } from '@/store/useBookSearchStore';
import type { WishlistSearchCandidate } from '@/types';

const EXAMPLE_QUERIES = [
  'Designing Data-Intensive Applications',
  'Piranesi by Susanna Clarke',
  'System design classics',
];

function SearchPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = (searchParams?.get('q') ?? '').trim();

  const {
    submittedQuery,
    results,
    isSearching,
    error,
    setQuery,
    startSearch,
    clearSearch,
    markCandidateSaved,
  } = useBookSearchStore();

  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!urlQuery) return;
    const state = useBookSearchStore.getState();
    if (state.submittedQuery !== urlQuery) {
      setQuery(urlQuery);
      void startSearch(urlQuery);
    }
  }, [urlQuery, setQuery, startSearch]);

  const handleSaveCandidate = async (candidate: WishlistSearchCandidate) => {
    const key = `${candidate.title}::${candidate.author}`;
    setActionError('');
    setNotice('');
    setSavingKey(key);

    try {
      const { item } = await wishlistApi.create({
        title: candidate.title,
        author: candidate.author,
        isbn: candidate.isbn,
        totalPages: candidate.totalPages,
        coverImageUrl: candidate.coverImageUrl,
        summary: candidate.summary,
        publicationYear: candidate.publicationYear,
      });

      markCandidateSaved(candidate.title, candidate.author);
      setNotice(`Saved "${item.title}" to your wishlist.`);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not save book to wishlist');
    } finally {
      setSavingKey(null);
    }
  };

  const handleExampleSearch = (sampleQuery: string) => {
    setActionError('');
    setNotice('');
    router.replace(`/search?q=${encodeURIComponent(sampleQuery)}`);
    void startSearch(sampleQuery);
  };

  const handleCancel = () => {
    clearSearch();
    setActionError('');
    setNotice('');
    router.replace('/search');
  };

  const activeTitle = submittedQuery || urlQuery;
  const visibleError = actionError || error;

  return (
    <AuthGuard>
      <div className="paper-grain min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
          <section className="flex flex-col gap-3 border-b border-[var(--paper-border)] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-display text-3xl font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[2.15rem]">
                {activeTitle ? `Results for “${activeTitle}”` : 'Find books for your wishlist'}
              </h1>
              <p className="mt-1 max-w-[60ch] text-sm text-[var(--ink-secondary)]">
                Search any title, author, ISBN, or topic from the top bar and save books you plan
                to buy and read next.
              </p>
            </div>

            <div className="flex items-center gap-3">
              {results !== null && !isSearching && (
                <span className="text-xs font-medium tabular-nums text-[var(--ink-muted)]">
                  {results.length} {results.length === 1 ? 'book found' : 'books found'}
                </span>
              )}
              <Link
                href="/wishlist"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] transition hover:border-[var(--paper-border-strong)]"
              >
                <BookmarkPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                View Wishlist
              </Link>
            </div>
          </section>

          {visibleError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger)]"
            >
              {visibleError}
            </div>
          )}

          {notice && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--forest)]/30 bg-[var(--forest-soft)] px-4 py-3 text-sm font-medium text-[var(--forest)]">
              <span>{notice}</span>
              <Link href="/wishlist" className="text-xs font-semibold underline">
                Open saved wishlist
              </Link>
            </div>
          )}

          {isSearching ? (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-3">
                <div className="flex items-center gap-2.5 text-sm text-[var(--ink-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                  <span>Searching books for “{activeTitle}”…</span>
                </div>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--paper-border)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] transition hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-44 animate-pulse rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]"
                  />
                ))}
              </div>
            </section>
          ) : results !== null ? (
            results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-surface)] px-6 py-14 text-center">
                <Search className="mx-auto h-8 w-8 text-[var(--accent)]/70" />
                <h2 className="font-display mt-3 text-xl font-medium text-[var(--ink-primary)]">
                  No matching books found
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-secondary)]">
                  Try another title, author name, ISBN, or broader topic in the top search bar.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {results.map((candidate) => {
                  const key = `${candidate.title}::${candidate.author}`;
                  const isSaving = savingKey === key;

                  return (
                    <article
                      key={key}
                      style={{ boxShadow: 'var(--shadow-card)' }}
                      className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5"
                    >
                      <div className="flex items-start gap-4">
                        <BookCover
                          title={candidate.title}
                          author={candidate.author}
                          coverImageUrl={candidate.coverImageUrl}
                          size="sm"
                          className="h-28 w-[74px]"
                        />
                        <div className="min-w-0 flex-1">
                          <h2 className="font-display text-lg font-medium leading-snug text-[var(--ink-primary)]">
                            {candidate.title}
                          </h2>
                          <p className="mt-0.5 text-xs italic text-[var(--ink-secondary)]">
                            {candidate.author}
                          </p>
                          <p className="mt-2 text-[11.5px] tabular-nums text-[var(--ink-muted)]">
                            ~{candidate.totalPages} pp
                            {candidate.publicationYear ? ` · ${candidate.publicationYear}` : ''}
                            {candidate.isbn ? ` · ISBN ${candidate.isbn}` : ''}
                          </p>
                          {candidate.summary && (
                            <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                              {candidate.summary}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-end border-t border-[var(--paper-border)]/70 pt-3">
                        {candidate.alreadyInLibrary ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--forest-soft)] px-3 py-1.5 text-xs font-medium text-[var(--forest)]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Already in your library
                          </span>
                        ) : candidate.alreadyInWishlist ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--paper-muted)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                            <Check className="h-3.5 w-3.5" />
                            Saved in wishlist
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => void handleSaveCandidate(candidate)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 disabled:opacity-50 dark:text-[#121519]"
                          >
                            <BookmarkPlus className="h-3.5 w-3.5" />
                            {isSaving ? 'Saving…' : 'Save to Wishlist'}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-surface)] px-6 py-14 text-center">
              <Search className="mx-auto h-8 w-8 text-[var(--accent)]/70" />
              <h2 className="font-display mt-3 text-xl font-medium text-[var(--ink-primary)]">
                Search books from anywhere in Readly
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-secondary)]">
                Type a book title, author, or subject in the header search bar above and press
                Enter, or start with one of these examples:
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {EXAMPLE_QUERIES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => handleExampleSearch(example)}
                    className="rounded-full border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </AuthGuard>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--paper-bg)] px-4 py-12 text-center text-sm text-[var(--ink-secondary)]">
          Loading search…
        </div>
      }
    >
      <SearchPageContent />
    </Suspense>
  );
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';
import { ApiError, booksApi, loansApi } from '@/lib/api';
import type { Book, Loan } from '@/types';
import { BookCover } from '@/components/BookCover';
import { LendBookModal } from '@/components/LendBookModal';

interface BookSideDrawerProps {
  bookId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function BookSideDrawer({ bookId, onClose, onUpdated }: BookSideDrawerProps) {
  const [book, setBook] = useState<Book | null>(null);
  const [activeLoan, setActiveLoan] = useState<Loan | null>(null);
  const [loading, setLoading] = useState(false);
  const [pageInput, setPageInput] = useState('0');
  const [savingProgress, setSavingProgress] = useState(false);
  const [returningLoan, setReturningLoan] = useState(false);
  const [lendOpen, setLendOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bookId) {
      setBook(null);
      setActiveLoan(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    setFeedback('');

    booksApi
      .get(bookId)
      .then((res) => {
        if (cancelled) return;
        setBook(res.book);
        setActiveLoan(res.activeLoan);
        setPageInput(String(res.book.currentPage));
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Failed to load book');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [bookId]);

  if (!bookId) return null;

  const handleSaveProgress = async (nextPageValue?: number) => {
    if (!book) return;
    setError('');
    setFeedback('');

    const targetPage = nextPageValue ?? Number(pageInput);
    if (!Number.isInteger(targetPage) || targetPage < 0 || targetPage > book.totalPages) {
      setError(`Enter a whole page number between 0 and ${book.totalPages}.`);
      return;
    }

    setSavingProgress(true);
    try {
      const { book: updated } = await booksApi.updateProgress(book.id, targetPage);
      setBook(updated);
      setPageInput(String(updated.currentPage));
      setFeedback('Progress saved.');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update progress');
    } finally {
      setSavingProgress(false);
    }
  };

  const handleMarkReturned = async () => {
    if (!activeLoan || !book) return;
    setError('');
    setReturningLoan(true);
    try {
      await loansApi.markReturned(activeLoan.id);
      setActiveLoan(null);
      setBook({ ...book, status: 'AVAILABLE' });
      setFeedback('Book marked returned.');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not mark returned');
    } finally {
      setReturningLoan(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/35 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--paper-border)] bg-[var(--paper-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--paper-border)] px-5 py-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Quick Actions
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading && <p className="text-sm text-[var(--ink-secondary)]">Loading book...</p>}

          {error && (
            <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {feedback && (
            <div className="mb-4 rounded-lg border border-[var(--forest)]/30 bg-[var(--forest-soft)] px-3 py-2 text-xs text-[var(--forest)]">
              {feedback}
            </div>
          )}

          {book && !loading && (
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <BookCover
                  title={book.title}
                  author={book.author}
                  coverImageUrl={book.coverImageUrl}
                  className="h-28 w-20"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold leading-snug text-[var(--ink-primary)]">
                    {book.title}
                  </h2>
                  <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">{book.author}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <span className="rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-xs text-[var(--ink-secondary)]">
                      {book.categoryName}
                    </span>
                    <span className="rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-xs text-[var(--ink-secondary)]">
                      {book.shelfLabel}
                    </span>
                  </div>
                </div>
              </div>

              <section className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                    Edit Progress
                  </h3>
                  <span className="text-xs font-medium text-[var(--ink-secondary)]">
                    {book.percentComplete}% ·{' '}
                    {book.readingState === 'NOT_STARTED'
                      ? 'Not Started'
                      : book.readingState === 'COMPLETED'
                      ? 'Completed'
                      : 'In Progress'}
                  </span>
                </div>

                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all"
                    style={{ width: `${book.percentComplete}%` }}
                  />
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={book.totalPages}
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    aria-label="Current page"
                    className="w-24 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-surface)] px-3 py-1.5 text-sm tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                  />
                  <span className="text-xs text-[var(--ink-muted)]">/ {book.totalPages} pp</span>
                  <button
                    type="button"
                    disabled={savingProgress}
                    onClick={() => handleSaveProgress()}
                    className="ml-auto rounded-lg bg-[var(--ink-primary)] px-3 py-1.5 text-xs font-medium text-[var(--paper-bg)] transition hover:opacity-90 disabled:opacity-50"
                  >
                    {savingProgress ? 'Saving...' : 'Update'}
                  </button>
                </div>

                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveProgress(Math.min(book.totalPages, book.currentPage + 10))
                    }
                    className="rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    +10 pages
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveProgress(book.totalPages)}
                    className="rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    Mark Completed
                  </button>
                </div>
              </section>

              <section className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Lending</h3>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                      book.status === 'LENT_OUT'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-[var(--forest-soft)] text-[var(--forest)]'
                    }`}
                  >
                    {book.status === 'LENT_OUT' ? 'Lent Out' : 'On Shelf'}
                  </span>
                </div>

                {activeLoan ? (
                  <div className="mt-3 space-y-2 text-xs text-[var(--ink-secondary)]">
                    <p>
                      Borrowed by{' '}
                      <span className="font-semibold text-[var(--ink-primary)]">
                        {activeLoan.borrowerName}
                      </span>
                    </p>
                    <p>Lent on: {new Date(activeLoan.lentDate).toLocaleDateString()}</p>
                    {activeLoan.dueDate && (
                      <p>Due: {new Date(activeLoan.dueDate).toLocaleDateString()}</p>
                    )}
                    {activeLoan.notes && <p className="italic">“{activeLoan.notes}”</p>}
                    <button
                      type="button"
                      disabled={returningLoan}
                      onClick={handleMarkReturned}
                      className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--forest)] px-3 py-2 text-xs font-medium text-white transition hover:opacity-90 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {returningLoan ? 'Returning...' : 'Mark Returned'}
                    </button>
                  </div>
                ) : (
                  <div className="mt-3">
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Currently available on your shelf.
                    </p>
                    <button
                      type="button"
                      onClick={() => setLendOpen(true)}
                      className="mt-3 w-full rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-medium text-white transition hover:opacity-90"
                    >
                      Lend Book
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {book && (
          <div className="border-t border-[var(--paper-border)] px-5 py-3">
            <Link
              href={`/books/${book.id}`}
              onClick={onClose}
              className="inline-flex w-full items-center justify-between rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-4 py-2.5 text-sm font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)]"
            >
              <span>Full Book Details & History</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>

      {book && (
        <LendBookModal
          open={lendOpen}
          bookId={book.id}
          bookTitle={book.title}
          onClose={() => setLendOpen(false)}
          onLent={(loan) => {
            setActiveLoan(loan);
            setBook({ ...book, status: 'LENT_OUT' });
            setFeedback(`Lent to ${loan.borrowerName}.`);
            onUpdated();
          }}
        />
      )}
    </div>
  );
}

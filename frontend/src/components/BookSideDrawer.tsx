'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Trash2, X } from 'lucide-react';
import { ApiError, booksApi, loansApi } from '@/lib/api';
import { BOOK_STATUS_META } from '@/lib/bookStatus';
import type { Book, Loan } from '@/types';
import { BookCover } from '@/components/BookCover';
import { LendBookModal } from '@/components/LendBookModal';
import { ReadingProgressCard } from '@/components/ReadingProgressCard';

interface BookSideDrawerProps {
  bookId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function BookSideDrawer({ bookId, onClose, onUpdated }: BookSideDrawerProps) {
  const [book, setBook] = useState<Book | null>(null);
  const [activeLoan, setActiveLoan] = useState<Loan | null>(null);
  const [loading, setLoading] = useState(false);
  const [returningLoan, setReturningLoan] = useState(false);
  const [lendOpen, setLendOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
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
    setConfirmDelete(false);

    booksApi
      .get(bookId)
      .then((res) => {
        if (cancelled) return;
        setBook(res.book);
        setActiveLoan(res.activeLoan);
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

  useEffect(() => {
    if (!bookId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lendOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bookId, lendOpen, onClose]);

  if (!bookId) return null;

  const handleSaveProgress = async (targetPage: number) => {
    if (!book) return;
    setError('');
    setFeedback('');

    try {
      const { book: updated } = await booksApi.updateProgress(book.id, targetPage);
      setBook(updated);
      setFeedback(
        updated.readingState === 'COMPLETED'
          ? 'Book marked completed!'
          : targetPage === 0
          ? 'Reading progress reset for re-read.'
          : 'Progress saved.'
      );
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update progress');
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

  const handleDeleteBook = async () => {
    if (!book) return;
    setError('');
    setDeleting(true);
    try {
      await booksApi.delete(book.id);
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete book');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Book quick actions"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-fade-in fixed inset-0 z-40 flex justify-end bg-[#14191F]/40 backdrop-blur-[2px]"
    >
      <div
        style={{ boxShadow: 'var(--shadow-overlay)' }}
        className="animate-drawer-in flex h-full w-full max-w-md flex-col border-l border-[var(--paper-border)] bg-[var(--paper-surface)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--paper-border)] px-5 py-4">
          <span className="font-display text-base font-medium text-[var(--ink-secondary)]">
            Book details
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-lg p-1.5 text-[var(--ink-secondary)] transition hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading && <p className="text-sm text-[var(--ink-secondary)]">Loading book…</p>}

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
            >
              {error}
            </div>
          )}
          {feedback && (
            <div className="mb-4 rounded-xl border border-[var(--forest)]/30 bg-[var(--forest-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--forest)]">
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
                  size="sm"
                  className="h-32 w-[86px]"
                />
                <div className="min-w-0 flex-1 pt-0.5">
                  <h2 className="font-display text-xl font-medium leading-snug text-[var(--ink-primary)]">
                    {book.title}
                  </h2>
                  <p className="font-display mt-0.5 text-sm italic text-[var(--ink-secondary)]">
                    {book.author}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-xs text-[var(--ink-secondary)]">
                      {book.categoryName}
                    </span>
                    <span className="rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-xs text-[var(--ink-secondary)]">
                      {book.status === 'READING'
                        ? `Off shelf (home: ${book.shelfLabel})`
                        : book.shelfLabel}
                    </span>
                  </div>
                </div>
              </div>

              <ReadingProgressCard
                book={book}
                variant="drawer"
                onUpdateProgress={handleSaveProgress}
              />

              <section className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-medium text-[var(--ink-primary)]">
                    Lending
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ${BOOK_STATUS_META[book.status].badgeClass}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${BOOK_STATUS_META[book.status].dotClass}`}
                    />
                    {BOOK_STATUS_META[book.status].label}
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
                    {activeLoan.notes && (
                      <p className="font-display italic text-[var(--ink-secondary)]">
                        “{activeLoan.notes}”
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={returningLoan}
                      onClick={handleMarkReturned}
                      className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--forest)] px-3 py-2.5 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 disabled:opacity-50 dark:text-[#121519]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {returningLoan ? 'Returning...' : 'Mark Returned'}
                    </button>
                  </div>
                ) : book.status === 'READING' ? (
                  <div className="mt-3">
                    <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                      Currently reading — books in progress are off the shelf and cannot be lent
                      until completed or reset.
                    </p>
                    <button
                      type="button"
                      disabled
                      className="mt-3 w-full cursor-not-allowed rounded-xl bg-[var(--paper-muted)] px-3 py-2.5 text-xs font-medium text-[var(--ink-muted)]"
                    >
                      Lend Book
                    </button>
                  </div>
                ) : (
                  <div className="mt-3">
                    <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {book.readingState === 'COMPLETED'
                        ? 'Finished reading — currently on your shelf and ready to lend.'
                        : 'Currently available on your shelf.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setLendOpen(true)}
                      className="mt-3 w-full rounded-xl bg-[var(--accent)] px-3 py-2.5 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 dark:text-[#121519]"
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
          <div className="space-y-2.5 border-t border-[var(--paper-border)] px-5 py-3.5">
            {confirmDelete ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3.5 py-2">
                <span className="text-xs font-medium text-[var(--danger)]">
                  Delete from library?
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDeleteBook()}
                    className="rounded-lg bg-[var(--danger)] px-2.5 py-1 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                  >
                    {deleting ? 'Deleting…' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex items-center gap-2">
              <Link
                href={`/books/${book.id}`}
                onClick={onClose}
                className="inline-flex flex-1 items-center justify-between rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper-bg)] px-4 py-2.5 text-sm font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)]"
              >
                <span>Full Book Details & History</span>
                <ArrowRight className="h-4 w-4 text-[var(--accent)]" />
              </Link>
              <button
                type="button"
                disabled={book.status === 'LENT_OUT' || deleting}
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete book from collection"
                title={
                  book.status === 'LENT_OUT'
                    ? 'Mark this book returned before deleting'
                    : 'Delete book from library'
                }
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--danger)]/35 bg-[var(--paper-bg)] p-2.5 text-[var(--danger)] transition hover:bg-[var(--danger-soft)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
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

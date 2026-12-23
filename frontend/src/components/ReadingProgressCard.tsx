'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Pencil, RotateCcw } from 'lucide-react';
import type { Book } from '@/types';

interface ReadingProgressCardProps {
  book: Book;
  variant?: 'drawer' | 'detail';
  onUpdateProgress: (nextPage: number) => Promise<void>;
}

export function ReadingProgressCard({
  book,
  variant = 'drawer',
  onUpdateProgress,
}: ReadingProgressCardProps) {
  const [pageInput, setPageInput] = useState(String(book.currentPage));
  const [isEditingCompleted, setIsEditingCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    setPageInput(String(book.currentPage));
    setIsEditingCompleted(false);
    setLocalError('');
  }, [book.id, book.currentPage]);

  const isCompleted = book.readingState === 'COMPLETED';
  const isLentOut = book.status === 'LENT_OUT';
  const showCompletedView = isCompleted && !isEditingCompleted;

  const parsedInput = Number(pageInput);
  const isUnchanged =
    pageInput.trim() === '' ||
    (Number.isInteger(parsedInput) && parsedInput === book.currentPage);

  const submitPage = async (targetPage: number) => {
    setLocalError('');
    if (!Number.isInteger(targetPage) || targetPage < 0 || targetPage > book.totalPages) {
      setLocalError(`Enter a whole page number between 0 and ${book.totalPages}.`);
      return;
    }

    setSaving(true);
    try {
      await onUpdateProgress(targetPage);
      setIsEditingCompleted(false);
    } finally {
      setSaving(false);
    }
  };

  const statusLabel =
    book.readingState === 'NOT_STARTED'
      ? 'Not Started'
      : book.readingState === 'COMPLETED'
      ? 'Completed'
      : 'In Progress';

  const containerClass =
    variant === 'drawer'
      ? 'rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-4'
      : 'rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5';

  return (
    <section
      style={variant === 'detail' ? { boxShadow: 'var(--shadow-card)' } : undefined}
      className={containerClass}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-lg font-medium text-[var(--ink-primary)]">
          {variant === 'drawer' ? 'Edit Progress' : 'Reading Progress'}
        </h3>
        <span className="text-xs font-medium tabular-nums text-[var(--ink-secondary)]">
          {book.percentComplete}% · {statusLabel}
        </span>
      </div>

      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isCompleted ? 'bg-[var(--forest)]' : 'bg-[var(--accent)]'
          }`}
          style={{ width: `${book.percentComplete}%` }}
        />
      </div>

      {localError && (
        <p className="mt-2 text-xs font-medium text-[var(--danger)]">{localError}</p>
      )}

      {isLentOut ? (
        <p className="mt-3 rounded-lg bg-[var(--paper-muted)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
          Progress updates are locked while this book is lent out.
        </p>
      ) : showCompletedView ? (
        <div className="mt-3 space-y-3">
          <div className="flex items-center gap-2 rounded-lg bg-[var(--forest-soft)] px-3 py-2 text-xs font-medium text-[var(--forest)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Completed · All {book.totalPages} pages read</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitPage(0)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:text-[var(--ink-primary)] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Re-read</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setIsEditingCompleted(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:text-[var(--ink-primary)] disabled:opacity-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit Page</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={book.totalPages}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              aria-label="Current page"
              className={`rounded-lg border border-[var(--paper-border)] px-3 py-1.5 text-sm tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--accent)] ${
                variant === 'drawer'
                  ? 'w-24 bg-[var(--paper-surface)]'
                  : 'w-28 bg-[var(--paper-bg)] py-2'
              }`}
            />
            <span className="text-xs text-[var(--ink-muted)]">
              {variant === 'drawer' ? `/ ${book.totalPages} pp` : `of ${book.totalPages} pages`}
            </span>
            <button
              type="button"
              disabled={saving || isUnchanged}
              onClick={() => void submitPage(Number(pageInput))}
              className="ml-auto rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-45 dark:text-[#121519]"
            >
              {saving ? 'Saving...' : variant === 'drawer' ? 'Update' : 'Save Page'}
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-2">
            {!isCompleted ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void submitPage(Math.min(book.totalPages, book.currentPage + 10))
                  }
                  className="rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-50"
                >
                  +10 pages
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void submitPage(book.totalPages)}
                  className="rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-50"
                >
                  Mark Completed
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPageInput(String(book.currentPage));
                  setIsEditingCompleted(false);
                  setLocalError('');
                }}
                className="rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                Cancel
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

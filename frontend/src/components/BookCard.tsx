'use client';

import type { Book, ReadingState } from '@/types';
import { BookCover } from '@/components/BookCover';

const stateLabels: Record<ReadingState, string> = {
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
};

interface BookItemProps {
  book: Book;
  onSelect: (bookId: string) => void;
}

export function BookCard({ book, onSelect }: BookItemProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(book.id)}
      className="group flex w-full flex-col justify-between rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-4 text-left transition hover:border-[var(--accent)]/60 hover:shadow-sm"
    >
      <div className="flex items-start gap-3.5">
        <BookCover
          title={book.title}
          author={book.author}
          coverImageUrl={book.coverImageUrl}
          className="h-24 w-16"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 text-sm font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)]">
              {book.title}
            </h3>
          </div>
          <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">{book.author}</p>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
              {book.categoryName || 'Uncategorized'}
            </span>
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                book.status === 'LENT_OUT'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-[var(--forest-soft)] text-[var(--forest)]'
              }`}
            >
              {book.status === 'LENT_OUT' ? 'Lent Out' : 'On Shelf'}
            </span>
          </div>
          <p className="mt-1.5 truncate text-[11px] text-[var(--ink-muted)]">
            Shelf: {book.shelfLabel}
          </p>
        </div>
      </div>

      <div className="mt-4 border-t border-[var(--paper-border)] pt-3">
        <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
          <span>{stateLabels[book.readingState]}</span>
          <span className="font-medium tabular-nums">
            {book.currentPage} / {book.totalPages} pp ({book.percentComplete}%)
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all"
            style={{ width: `${book.percentComplete}%` }}
          />
        </div>
      </div>
    </button>
  );
}

export function BookRow({ book, onSelect }: BookItemProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(book.id)}
      className="group flex w-full flex-col gap-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-3 text-left transition hover:border-[var(--accent)]/60 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-center gap-3">
        <BookCover
          title={book.title}
          author={book.author}
          coverImageUrl={book.coverImageUrl}
          className="h-14 w-10"
        />
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)]">
            {book.title}
          </h3>
          <p className="truncate text-xs text-[var(--ink-secondary)]">
            {book.author} · {book.categoryName} · {book.shelfLabel}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-4">
        <div className="w-36">
          <div className="flex justify-between text-[11px] text-[var(--ink-secondary)]">
            <span>{stateLabels[book.readingState]}</span>
            <span className="tabular-nums">{book.percentComplete}%</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
            <div
              className="h-full rounded-full bg-[var(--accent)]"
              style={{ width: `${book.percentComplete}%` }}
            />
          </div>
        </div>

        <span
          className={`rounded-md px-2 py-1 text-xs font-medium ${
            book.status === 'LENT_OUT'
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'bg-[var(--forest-soft)] text-[var(--forest)]'
          }`}
        >
          {book.status === 'LENT_OUT' ? 'Lent Out' : 'On Shelf'}
        </span>
      </div>
    </button>
  );
}

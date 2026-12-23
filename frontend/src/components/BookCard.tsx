'use client';

import type { Book, ReadingState } from '@/types';
import { BookCover } from '@/components/BookCover';
import { BOOK_STATUS_META } from '@/lib/bookStatus';

const stateLabels: Record<ReadingState, string> = {
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
};

interface BookItemProps {
  book: Book;
  onSelect: (bookId: string) => void;
  featured?: boolean;
}

export function BookCard({ book, onSelect, featured = false }: BookItemProps) {
  const statusMeta = BOOK_STATUS_META[book.status];
  const shelfText =
    book.status === 'READING' ? 'Off Shelf (Currently Reading)' : `Shelf: ${book.shelfLabel}`;
  const isCompleted = book.readingState === 'COMPLETED';

  return (
    <button
      type="button"
      onClick={() => onSelect(book.id)}
      style={{ boxShadow: 'var(--shadow-card)' }}
      className={`group relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[var(--paper-border-strong)] ${
        featured
          ? 'border-[var(--accent)]/25 bg-[var(--paper-surface)]'
          : 'border-[var(--paper-border)] bg-[var(--paper-surface)]'
      }`}
    >
      {featured && (
        <span
          aria-hidden="true"
          className="absolute right-5 top-0 h-3.5 w-2 rounded-b-[2px] bg-[var(--brass)] shadow-xs"
        />
      )}

      <div className="flex items-start gap-4">
        <BookCover
          title={book.title}
          author={book.author}
          coverImageUrl={book.coverImageUrl}
          size="sm"
          className="h-28 w-[74px] transition-transform duration-200 group-hover:-translate-y-0.5"
        />
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="font-display line-clamp-2 text-[1.0625rem] font-medium leading-snug text-[var(--ink-primary)] transition-colors group-hover:text-[var(--accent)]">
            {book.title}
          </h3>
          <p className="mt-0.5 truncate text-[13px] text-[var(--ink-secondary)]">{book.author}</p>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
              {book.categoryName || 'Uncategorized'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
            >
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
              {statusMeta.label}
            </span>
          </div>

          <p className="mt-2 truncate text-[11.5px] text-[var(--ink-muted)]">{shelfText}</p>
        </div>
      </div>

      <div className="mt-4 border-t border-[var(--paper-border)]/80 pt-3">
        <div className="flex items-center justify-between text-[11.5px] text-[var(--ink-secondary)]">
          <span>{stateLabels[book.readingState]}</span>
          <span className="font-medium tabular-nums text-[var(--ink-primary)]">
            {book.currentPage} / {book.totalPages} pp ({book.percentComplete}%)
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isCompleted ? 'bg-[var(--forest)]' : 'bg-[var(--accent)]'
            }`}
            style={{ width: `${book.percentComplete}%` }}
          />
        </div>
      </div>
    </button>
  );
}

export function BookRow({ book, onSelect }: BookItemProps) {
  const statusMeta = BOOK_STATUS_META[book.status];
  const shelfText = book.status === 'READING' ? 'Off Shelf (Reading)' : book.shelfLabel;
  const isCompleted = book.readingState === 'COMPLETED';

  return (
    <button
      type="button"
      onClick={() => onSelect(book.id)}
      className="group flex w-full flex-col gap-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-3 text-left transition hover:border-[var(--paper-border-strong)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <BookCover
          title={book.title}
          author={book.author}
          coverImageUrl={book.coverImageUrl}
          size="xs"
          className="h-14 w-10"
        />
        <div className="min-w-0">
          <h3 className="font-display truncate text-base font-medium text-[var(--ink-primary)] transition-colors group-hover:text-[var(--accent)]">
            {book.title}
          </h3>
          <p className="truncate text-xs text-[var(--ink-secondary)]">
            <span>{book.author}</span>
            <span className="mx-1.5 text-[var(--paper-border-strong)]">/</span>
            <span>{book.categoryName}</span>
            <span className="mx-1.5 text-[var(--paper-border-strong)]">/</span>
            <span className="text-[var(--ink-muted)]">{shelfText}</span>
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-4">
        <div className="w-36">
          <div className="flex justify-between text-[11px] text-[var(--ink-secondary)]">
            <span>{stateLabels[book.readingState]}</span>
            <span className="font-medium tabular-nums">{book.percentComplete}%</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
            <div
              className={`h-full rounded-full transition-all ${
                isCompleted ? 'bg-[var(--forest)]' : 'bg-[var(--accent)]'
              }`}
              style={{ width: `${book.percentComplete}%` }}
            />
          </div>
        </div>

        <span
          className={`inline-flex min-w-[82px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
        >
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
          {statusMeta.label}
        </span>
      </div>
    </button>
  );
}

'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { BookPagination } from '@/types';

interface PaginationControlsProps {
  pagination: BookPagination;
  onPageChange: (page: number) => void;
}

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 3) {
    pages.push('ellipsis');
  }

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }

  if (current < total - 2) {
    pages.push('ellipsis');
  }

  pages.push(total);
  return pages;
}

export function PaginationControls({ pagination, onPageChange }: PaginationControlsProps) {
  const { page, limit, totalCount, totalPages, hasPrevPage, hasNextPage } = pagination;
  if (totalCount === 0 || totalPages <= 1) return null;

  const startItem = (page - 1) * limit + 1;
  const endItem = Math.min(totalCount, page * limit);
  const pageItems = buildPageNumbers(page, totalPages);

  return (
    <nav
      aria-label="Library pagination"
      className="flex flex-col items-center justify-between gap-3 border-t border-[var(--paper-border)] pt-4 sm:flex-row"
    >
      <p className="text-xs text-[var(--ink-muted)] tabular-nums">
        Showing <span className="font-medium text-[var(--ink-secondary)]">{startItem}</span>–
        <span className="font-medium text-[var(--ink-secondary)]">{endItem}</span> of{' '}
        <span className="font-medium text-[var(--ink-secondary)]">{totalCount}</span> books
      </p>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={!hasPrevPage}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Previous</span>
        </button>

        {pageItems.map((item, idx) =>
          item === 'ellipsis' ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-1.5 text-xs text-[var(--ink-muted)]"
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={item === page ? 'page' : undefined}
              className={`min-w-[32px] rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums transition ${
                item === page
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[#FCFBF7] dark:text-[#121519]'
                  : 'border-[var(--paper-border)] bg-[var(--paper-surface)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          disabled={!hasNextPage}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </nav>
  );
}

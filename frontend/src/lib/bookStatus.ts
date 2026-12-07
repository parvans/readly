import type { BookStatus } from '@/types';

export const BOOK_STATUS_META: Record<
  BookStatus,
  { label: string; detailLabel: string; badgeClass: string }
> = {
  AVAILABLE: {
    label: 'On Shelf',
    detailLabel: 'Available on Shelf',
    badgeClass: 'bg-[var(--forest-soft)] text-[var(--forest)]',
  },
  READING: {
    label: 'Reading',
    detailLabel: 'Currently Reading (Off Shelf)',
    badgeClass: 'bg-[var(--accent-soft)] text-[var(--accent)]',
  },
  LENT_OUT: {
    label: 'Lent Out',
    detailLabel: 'Lent Out',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
};

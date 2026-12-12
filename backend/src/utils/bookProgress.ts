import type { BookStatus, IBook } from '../models/Book.js';

export type ReadingState = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export interface DerivedProgress {
  readingState: ReadingState;
  percentComplete: number;
}

export function deriveBookProgress(currentPage: number, totalPages: number): DerivedProgress {
  const safeTotal = Math.max(1, totalPages);
  const clampedPage = Math.min(Math.max(0, currentPage), safeTotal);

  let readingState: ReadingState;
  if (clampedPage === 0) {
    readingState = 'NOT_STARTED';
  } else if (clampedPage >= safeTotal) {
    readingState = 'COMPLETED';
  } else {
    readingState = 'IN_PROGRESS';
  }

  const percentComplete = Math.round((clampedPage / safeTotal) * 100);
  return { readingState, percentComplete };
}

export interface BookDTO {
  id: string;
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  currentPage: number;
  coverImageUrl: string;
  categoryId: string;
  categoryName: string;
  shelfId: string;
  shelfLabel: string;
  status: BookStatus;
  readingState: ReadingState;
  percentComplete: number;
  createdAt: string;
  updatedAt: string;
}

type PopulatedRef =
  | { _id?: { toString(): string }; name?: string; label?: string }
  | { toString(): string }
  | null
  | undefined;

function extractRefId(ref: PopulatedRef): string {
  if (!ref) return '';
  if (typeof ref === 'object' && '_id' in ref && ref._id) {
    return ref._id.toString();
  }
  return ref.toString();
}

/**
 * 
 * @param book 
 * @param categoryNameOverride 
 * @param shelfLabelOverride 
 * @returns 
 * This is a function that serializes a book to a BookDTO.
 */
export function serializeBook(
  book: IBook | (Record<string, unknown> & { _id: { toString(): string } }),
  categoryNameOverride?: string,
  shelfLabelOverride?: string
): BookDTO {
  const b = book as unknown as {
    _id: { toString(): string };
    title: string;
    author: string;
    isbn?: string;
    totalPages: number;
    currentPage: number;
    coverImageUrl?: string;
    categoryId: PopulatedRef;
    shelfId: PopulatedRef;
    status: BookStatus;
    createdAt: Date | string;
    updatedAt: Date | string;
  };

  const progress = deriveBookProgress(b.currentPage, b.totalPages);
  const categoryName =
    categoryNameOverride ??
    (typeof b.categoryId === 'object' && b.categoryId && 'name' in b.categoryId
      ? b.categoryId.name ?? ''
      : '');
  const shelfLabel =
    shelfLabelOverride ??
    (typeof b.shelfId === 'object' && b.shelfId && 'label' in b.shelfId
      ? b.shelfId.label ?? ''
      : '');

  return {
    id: b._id.toString(),
    title: b.title,
    author: b.author,
    isbn: b.isbn ?? '',
    totalPages: b.totalPages,
    currentPage: b.currentPage,
    coverImageUrl: b.coverImageUrl ?? '',
    categoryId: extractRefId(b.categoryId),
    categoryName,
    shelfId: extractRefId(b.shelfId),
    shelfLabel,
    status: b.status,
    readingState: progress.readingState,
    percentComplete: progress.percentComplete,
    createdAt: new Date(b.createdAt).toISOString(),
    updatedAt: new Date(b.updatedAt).toISOString(),
  };
}

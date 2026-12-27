export type BookStatus = 'AVAILABLE' | 'READING' | 'LENT_OUT';
export type ReadingState = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type ThemePreference = 'light' | 'dark';

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
}

export interface Category {
  id: string;
  name: string;
  bookCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Shelf {
  id: string;
  label: string;
  room: string;
  bookcase: string;
  shelfName: string;
  bookCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Book {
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

export interface LibraryKPIs {
  totalBooks: number;
  currentlyReading: number;
  lentOut: number;
}

export interface BookPagination {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface IsbnLookupResponse {
  book: {
    isbn: string;
    title: string;
    author: string;
    totalPages: number | null;
    coverImageUrl: string;
    source: 'google_books' | 'open_library' | 'merged';
  };
  existingBook: {
    id: string;
    title: string;
  } | null;
}

export interface Loan {
  id: string;
  bookId: string;
  bookTitle?: string;
  bookAuthor?: string;
  bookCoverImageUrl?: string;
  borrowerName: string;
  lentDate: string;
  dueDate: string | null;
  returnedDate: string | null;
  notes: string;
  isOverdue?: boolean;
  createdAt: string;
}

export interface WishlistSearchCandidate {
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  publicationYear: number | null;
  coverImageUrl: string;
  summary: string;
  alreadyInLibrary: boolean;
  alreadyInWishlist: boolean;
}

export interface WishlistItem {
  id: string;
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  coverImageUrl: string;
  summary: string;
  notes: string;
  publicationYear: number | null;
  createdAt: string;
  updatedAt: string;
}

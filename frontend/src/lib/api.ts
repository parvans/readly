import type {
  AuthUser,
  Book,
  BookPagination,
  BookStatus,
  Category,
  IsbnLookupResponse,
  LibraryKPIs,
  Loan,
  ReadingState,
  Shelf,
  WishlistItem,
  WishlistSearchCandidate,
} from '@/types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errObj = data?.error;
    throw new ApiError(
      res.status,
      errObj?.code ?? 'REQUEST_FAILED',
      errObj?.message ?? `Request failed (${res.status})`
    );
  }
  return data as T;
}

export const GOOGLE_OAUTH_URL = '/api/auth/google';

export const authApi = {
  providers: () => apiFetch<{ google: boolean }>('/api/auth/providers'),
  me: () => apiFetch<{ user: AuthUser }>('/api/auth/me'),
  login: (email: string, password: string) =>
    apiFetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
    
  register: (email: string, password: string) =>
    apiFetch<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  forgotPassword: (email: string) =>
    apiFetch<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, password: string) =>
    apiFetch<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }),
};

export interface BookFiltersQuery {
  q?: string;
  categoryId?: string;
  shelfId?: string;
  readingState?: ReadingState | '';
  availability?: BookStatus | '';
  page?: number;
  limit?: number;
}

export interface BookPayload {
  title: string;
  author: string;
  isbn?: string;
  totalPages: number;
  currentPage?: number;
  coverImageUrl?: string;
  categoryId: string;
  shelfId: string;
}

export const booksApi = {
  list: (filters: BookFiltersQuery = {}) => {
    const params = new URLSearchParams();
    if (filters.q) params.set('q', filters.q);
    if (filters.categoryId) params.set('categoryId', filters.categoryId);
    if (filters.shelfId) params.set('shelfId', filters.shelfId);
    if (filters.readingState) params.set('readingState', filters.readingState);
    if (filters.availability) params.set('availability', filters.availability);
    if (filters.page) params.set('page', String(filters.page));
    if (filters.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    return apiFetch<{
      books: Book[];
      kpis: LibraryKPIs;
      pagination: BookPagination;
    }>(`/api/books${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) =>
    apiFetch<{ book: Book; activeLoan: Loan | null; loanHistory: Loan[] }>(`/api/books/${id}`),
  lookupByIsbn: (isbn: string) =>
    apiFetch<IsbnLookupResponse>(`/api/books/lookup/${encodeURIComponent(isbn)}`),
  create: (payload: BookPayload) =>
    apiFetch<{ book: Book }>('/api/books', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: Partial<BookPayload>) =>
    apiFetch<{ book: Book }>(`/api/books/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateProgress: (id: string, currentPage: number) =>
    apiFetch<{ book: Book }>(`/api/books/${id}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ currentPage }),
    }),
  delete: (id: string) => apiFetch<{ ok: boolean }>(`/api/books/${id}`, { method: 'DELETE' }),
};

export const categoriesApi = {
  list: () => apiFetch<{ categories: Category[] }>('/api/categories'),
  create: (name: string) =>
    apiFetch<{ category: Category }>('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  update: (id: string, name: string) =>
    apiFetch<{ category: Category }>(`/api/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  delete: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/categories/${id}`, { method: 'DELETE' }),
};

export interface ShelfPayload {
  label?: string;
  room?: string;
  bookcase?: string;
  shelfName?: string;
}

export const shelvesApi = {
  list: () => apiFetch<{ shelves: Shelf[] }>('/api/shelves'),
  getBooks: (id: string) =>
    apiFetch<{ shelf: Shelf; books: Book[] }>(`/api/shelves/${id}/books`),
  create: (payload: ShelfPayload) =>
    apiFetch<{ shelf: Shelf }>('/api/shelves', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: ShelfPayload) =>
    apiFetch<{ shelf: Shelf }>(`/api/shelves/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  delete: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/shelves/${id}`, { method: 'DELETE' }),
};

export const loansApi = {
  list: () => apiFetch<{ activeLoans: Loan[]; pastLoans: Loan[] }>('/api/loans'),
  create: (payload: {
    bookId: string;
    borrowerName: string;
    lentDate?: string;
    dueDate?: string | null;
    notes?: string;
  }) =>
    apiFetch<{ loan: Loan }>('/api/loans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markReturned: (id: string, returnedDate?: string) =>
    apiFetch<{ loan: Loan }>(`/api/loans/${id}/return`, {
      method: 'POST',
      body: JSON.stringify(returnedDate ? { returnedDate } : {}),
    }),
};

export interface WishlistCreatePayload {
  title: string;
  author: string;
  isbn?: string;
  totalPages?: number;
  coverImageUrl?: string;
  summary?: string;
  notes?: string;
  publicationYear?: number | null;
}

export const wishlistApi = {
  search: (query: string, signal?: AbortSignal) =>
    apiFetch<{ results: WishlistSearchCandidate[] }>('/api/wishlist/search', {
      method: 'POST',
      body: JSON.stringify({ query }),
      signal,
    }),
  list: (q?: string) => {
    const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return apiFetch<{ items: WishlistItem[] }>(`/api/wishlist${qs}`);
  },
  create: (payload: WishlistCreatePayload) =>
    apiFetch<{ item: WishlistItem }>('/api/wishlist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: string, notes: string) =>
    apiFetch<{ item: WishlistItem }>(`/api/wishlist/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ notes }),
    }),
  delete: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/wishlist/${id}`, {
      method: 'DELETE',
    }),
  moveToLibrary: (id: string, payload: BookPayload) =>
    apiFetch<{ book: Book; removedWishlistId: string }>(`/api/wishlist/${id}/move-to-library`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

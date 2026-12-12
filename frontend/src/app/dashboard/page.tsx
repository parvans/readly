'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutGrid, List, Plus, RotateCcw, ScanBarcode, Search } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { AuthGuard } from '@/components/AuthGuard';
import { BookCard, BookRow } from '@/components/BookCard';
import { BookFormModal } from '@/components/BookFormModal';
import { BookSideDrawer } from '@/components/BookSideDrawer';
import { PaginationControls } from '@/components/PaginationControls';
import { booksApi, categoriesApi, shelvesApi } from '@/lib/api';
import { useDebounce } from '@/hooks/useDebounce';
import { useUIStore } from '@/store/useUIStore';
import type {
  Book,
  BookPagination,
  BookStatus,
  Category,
  LibraryKPIs,
  ReadingState,
  Shelf,
} from '@/types';

export default function DashboardPage() {
  const {
    viewMode,
    setViewMode,
    selectedBookId,
    openBookDrawer,
    closeBookDrawer,
    isAddBookOpen,
    startAddBookInScanMode,
    setAddBookOpen,
    filters,
    page,
    setFilter,
    setPage,
    resetFilters,
  } = useUIStore();

  const [books, setBooks] = useState<Book[]>([]);
  const [currentlyReadingBooks, setCurrentlyReadingBooks] = useState<Book[]>([]);
  const [kpis, setKpis] = useState<LibraryKPIs>({
    totalBooks: 0,
    currentlyReading: 0,
    lentOut: 0,
  });
  const [pagination, setPagination] = useState<BookPagination>({
    page: 1,
    limit: 10,
    totalCount: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const debouncedSearch = useDebounce(filters.q, 300);

  const effectiveFilters = useMemo(
    () => ({
      q: debouncedSearch,
      categoryId: filters.categoryId,
      shelfId: filters.shelfId,
      readingState: filters.readingState,
      availability: filters.availability,
      page,
      limit: 10,
    }),
    [
      debouncedSearch,
      filters.categoryId,
      filters.shelfId,
      filters.readingState,
      filters.availability,
      page,
    ]
  );

  const loadMetadata = useCallback(async () => {
    try {
      const [catRes, shelfRes] = await Promise.all([categoriesApi.list(), shelvesApi.list()]);
      setCategories(catRes.categories);
      setShelves(shelfRes.shelves);
    } catch {
      // handled when books fetch fails
    }
  }, []);

  const loadBooks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [filteredRes, readingRes] = await Promise.all([
        booksApi.list(effectiveFilters),
        booksApi.list({ readingState: 'IN_PROGRESS', limit: 50 }),
      ]);
      setBooks(filteredRes.books);
      setKpis(filteredRes.kpis);
      setPagination(filteredRes.pagination);
      if (filteredRes.pagination.page !== page) {
        setPage(filteredRes.pagination.page);
      }
      setCurrentlyReadingBooks(readingRes.books);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load books');
    } finally {
      setLoading(false);
    }
  }, [effectiveFilters, page, setPage]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(
        filters.q ||
          filters.categoryId ||
          filters.shelfId ||
          filters.readingState ||
          filters.availability
      ),
    [filters]
  );

  return (
    <AuthGuard>
      <div className="min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-6xl space-y-8 px-4 py-7 sm:px-6">
          {/* Top KPI Strip & Primary Action */}
          <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid flex-1 grid-cols-3 gap-3 sm:max-w-xl">
              <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                  Total Books
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                  {kpis.totalBooks}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                  Currently Reading
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--accent)]">
                  {kpis.currentlyReading}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                  Lent Out
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--forest)]">
                  {kpis.lentOut}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddBookOpen(true, true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-2.5 text-sm font-medium text-[var(--ink-primary)] shadow-xs transition hover:border-[var(--accent)]"
              >
                <ScanBarcode className="h-4 w-4 text-[var(--accent)]" />
                <span>Scan ISBN</span>
              </button>
              <button
                type="button"
                onClick={() => setAddBookOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:opacity-90"
              >
                <Plus className="h-4 w-4" />
                <span>Add Book</span>
              </button>
            </div>
          </section>

          {/* Top: Currently Reading Section */}
          {currentlyReadingBooks.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Currently Reading
                </h2>
                <span className="text-xs text-[var(--ink-muted)]">
                  {currentlyReadingBooks.length} in progress
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {currentlyReadingBooks.map((book) => (
                  <BookCard key={`reading-${book.id}`} book={book} onSelect={openBookDrawer} />
                ))}
              </div>
            </section>
          )}

          {/* Middle: Search & Multi-Filter Controls */}
          <section className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  type="search"
                  value={filters.q}
                  onChange={(e) => setFilter('q', e.target.value)}
                  placeholder="Search by Title, Author, or ISBN..."
                  className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] py-2 pl-9 pr-3 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <select
                  value={filters.categoryId}
                  onChange={(e) => setFilter('categoryId', e.target.value)}
                  aria-label="Filter by Category"
                  className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>

                <select
                  value={filters.shelfId}
                  onChange={(e) => setFilter('shelfId', e.target.value)}
                  aria-label="Filter by Physical Shelf"
                  className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="">All Shelves</option>
                  {shelves.map((shelf) => (
                    <option key={shelf.id} value={shelf.id}>
                      {shelf.label}
                    </option>
                  ))}
                </select>

                <select
                  value={filters.readingState}
                  onChange={(e) =>
                    setFilter('readingState', e.target.value as ReadingState | '')
                  }
                  aria-label="Filter by Reading State"
                  className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="">All Reading States</option>
                  <option value="NOT_STARTED">Not Started</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="COMPLETED">Completed</option>
                </select>

                <select
                  value={filters.availability}
                  onChange={(e) =>
                    setFilter('availability', e.target.value as BookStatus | '')
                  }
                  aria-label="Filter by Availability"
                  className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="">All Availability</option>
                  <option value="AVAILABLE">On Shelf</option>
                  <option value="READING">Reading</option>
                  <option value="LENT_OUT">Lent Out</option>
                </select>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--paper-border)] px-2.5 py-2 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                )}

                <div className="ml-auto flex items-center rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    className={`rounded-md p-1.5 ${
                      viewMode === 'grid'
                        ? 'bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-xs'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    className={`rounded-md p-1.5 ${
                      viewMode === 'list'
                        ? 'bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-xs'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Bottom: All Books Grid / List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                All Books
              </h2>
              <span className="text-xs text-[var(--ink-muted)]">
                {pagination.totalCount} {pagination.totalCount === 1 ? 'book' : 'books'}
                {pagination.totalPages > 1 ? ` · Page ${pagination.page} of ${pagination.totalPages}` : ''}
              </span>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-44 animate-pulse rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)]"
                  />
                ))}
              </div>
            ) : books.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--paper-border)] bg-[var(--paper-surface)] p-10 text-center">
                <p className="text-sm font-medium text-[var(--ink-primary)]">
                  {hasActiveFilters
                    ? 'No books match your current search or filters.'
                    : 'Your library is empty.'}
                </p>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  {hasActiveFilters
                    ? 'Try clearing a filter to see more books.'
                    : 'Add your first physical book to start tracking shelves, progress, and loans.'}
                </p>
                {!hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => setAddBookOpen(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Book
                  </button>
                )}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {books.map((book) => (
                  <BookCard key={book.id} book={book} onSelect={openBookDrawer} />
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {books.map((book) => (
                  <BookRow key={book.id} book={book} onSelect={openBookDrawer} />
                ))}
              </div>
            )}

            {!loading && (
              <PaginationControls
                pagination={pagination}
                onPageChange={(nextPage) => {
                  setPage(nextPage);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}
          </section>
        </main>

        <BookSideDrawer
          bookId={selectedBookId}
          onClose={closeBookDrawer}
          onUpdated={() => {
            void loadBooks();
          }}
        />

        <BookFormModal
          open={isAddBookOpen}
          startInScanMode={startAddBookInScanMode}
          onClose={() => setAddBookOpen(false)}
          categories={categories}
          shelves={shelves}
          onCategoryCreated={(cat) => setCategories((prev) => [...prev, cat])}
          onShelfCreated={(shelf) => setShelves((prev) => [...prev, shelf])}
          onSaved={() => {
            void loadBooks();
            void loadMetadata();
          }}
        />
      </div>
    </AuthGuard>
  );
}

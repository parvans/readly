'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, LayoutGrid, List, Plus, RotateCcw, ScanBarcode, Search } from 'lucide-react';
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

  const activeFilterCount = useMemo(
    () =>
      [
        filters.q,
        filters.categoryId,
        filters.shelfId,
        filters.readingState,
        filters.availability,
      ].filter(Boolean).length,
    [filters]
  );
  const hasActiveFilters = activeFilterCount > 0;

  return (
    <AuthGuard>
      <div className="paper-grain min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-6xl space-y-9 px-4 py-8 sm:px-6">
          {/* Library Heading, Quiet Summary Ledger & Primary Actions */}
          <section className="flex flex-col gap-6 border-b border-[var(--paper-border)] pb-7 md:flex-row md:items-end md:justify-between">
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-3xl font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[2.15rem]">
                  Your library
                </h1>
                <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                  Every volume on your shelves, on your nightstand, and out with friends.
                </p>
              </div>

              {/* Unboxed Editorial Stat Strip */}
              <div className="flex flex-wrap items-center gap-x-8 gap-y-3 pt-1">
                <div>
                  <p className="font-display text-3xl font-medium tabular-nums leading-none text-[var(--ink-primary)]">
                    {kpis.totalBooks}
                  </p>
                  <p className="mt-1.5 text-xs text-[var(--ink-muted)]">Total books</p>
                </div>

                <span aria-hidden="true" className="h-8 w-px bg-[var(--paper-border)]" />

                <div>
                  <p className="font-display text-3xl font-medium tabular-nums leading-none text-[var(--accent)]">
                    {kpis.currentlyReading}
                  </p>
                  <p className="mt-1.5 text-xs text-[var(--ink-muted)]">Currently reading</p>
                </div>

                <span aria-hidden="true" className="h-8 w-px bg-[var(--paper-border)]" />

                <div>
                  <p className="font-display text-3xl font-medium tabular-nums leading-none text-[var(--brass)]">
                    {kpis.lentOut}
                  </p>
                  <p className="mt-1.5 text-xs text-[var(--ink-muted)]">Lent out</p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setAddBookOpen(true, true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper-surface)] px-4 py-2.5 text-sm font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)]"
              >
                <ScanBarcode className="h-4 w-4 text-[var(--accent)]" />
                <span>Scan ISBN</span>
              </button>
              <button
                type="button"
                onClick={() => setAddBookOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[#FCFBF7] shadow-xs transition hover:opacity-92 dark:text-[#121519]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Book</span>
              </button>
            </div>
          </section>

          {/* Currently Reading Shelf */}
          {currentlyReadingBooks.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display text-xl font-medium text-[var(--ink-primary)]">
                  Currently reading
                </h2>
                <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {currentlyReadingBooks.length}{' '}
                  {currentlyReadingBooks.length === 1 ? 'book' : 'books'} in progress
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {currentlyReadingBooks.map((book) => (
                  <BookCard
                    key={`reading-${book.id}`}
                    book={book}
                    featured
                    onSelect={openBookDrawer}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Search & Multi-Filter Bar */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-xl font-medium text-[var(--ink-primary)]">
                All books
              </h2>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {pagination.totalCount} {pagination.totalCount === 1 ? 'book' : 'books'}
                {pagination.totalPages > 1
                  ? ` — Page ${pagination.page} of ${pagination.totalPages}`
                  : ''}
              </span>
            </div>

            <div
              style={{ boxShadow: 'var(--shadow-card)' }}
              className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-3.5"
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    type="search"
                    value={filters.q}
                    onChange={(e) => setFilter('q', e.target.value)}
                    placeholder="Search by title, author, or ISBN..."
                    className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] py-2 pl-9 pr-3 text-sm text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                  <select
                    value={filters.categoryId}
                    onChange={(e) => setFilter('categoryId', e.target.value)}
                    aria-label="Filter by Category"
                    className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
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
                    className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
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
                    className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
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
                    className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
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
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs font-medium text-[var(--accent)] transition hover:border-[var(--accent)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset ({activeFilterCount})
                    </button>
                  )}

                  <div className="ml-auto flex items-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid view"
                      aria-pressed={viewMode === 'grid'}
                      className={`rounded-lg p-1.5 transition ${
                        viewMode === 'grid'
                          ? 'bg-[var(--paper-surface)] text-[var(--accent)] shadow-xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="List view"
                      aria-pressed={viewMode === 'list'}
                      className={`rounded-lg p-1.5 transition ${
                        viewMode === 'list'
                          ? 'bg-[var(--paper-surface)] text-[var(--accent)] shadow-xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-4 text-sm font-medium text-[var(--danger)]"
              >
                {error}
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-48 animate-pulse rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]"
                  />
                ))}
              </div>
            ) : books.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-surface)]/80 px-6 py-14 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <BookOpen className="h-6 w-6" strokeWidth={1.6} />
                </span>
                <p className="font-display mt-4 text-xl font-medium text-[var(--ink-primary)]">
                  {hasActiveFilters
                    ? 'No books match your current search or filters.'
                    : 'Your shelves are waiting for their first book.'}
                </p>
                <p className="mt-1.5 max-w-[44ch] text-sm text-[var(--ink-secondary)]">
                  {hasActiveFilters
                    ? 'Try clearing a filter or searching by a shorter title, author, or ISBN.'
                    : 'Add a book manually or scan its ISBN barcode to start tracking your library.'}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Clear filters
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setAddBookOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[#FCFBF7] hover:opacity-92 dark:text-[#121519]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Book
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddBookOpen(true, true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--paper-border-strong)] bg-[var(--paper-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)]"
                      >
                        <ScanBarcode className="h-3.5 w-3.5 text-[var(--accent)]" />
                        Scan ISBN
                      </button>
                    </>
                  )}
                </div>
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

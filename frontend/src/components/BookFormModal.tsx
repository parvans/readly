'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Loader2, Plus, ScanBarcode, Search, X } from 'lucide-react';
import { IsbnCameraScanner } from '@/components/IsbnCameraScanner';
import { ApiError, booksApi, categoriesApi, shelvesApi, wishlistApi } from '@/lib/api';
import type { Book, Category, Shelf, WishlistItem } from '@/types';

interface BookFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (book: Book) => void;
  categories: Category[];
  shelves: Shelf[];
  onCategoryCreated: (category: Category) => void;
  onShelfCreated: (shelf: Shelf) => void;
  initialBook?: Book | null;
  wishlistItem?: WishlistItem | null;
  startInScanMode?: boolean;
}

const SOURCE_LABELS: Record<'google_books' | 'open_library' | 'merged', string> = {
  google_books: 'Google Books',
  open_library: 'Open Library',
  merged: 'Google Books & Open Library',
};

export function BookFormModal({
  open,
  onClose,
  onSaved,
  categories,
  shelves,
  onCategoryCreated,
  onShelfCreated,
  initialBook,
  wishlistItem = null,
  startInScanMode = false,
}: BookFormModalProps) {
  const isEdit = Boolean(initialBook);
  const isFromWishlist = Boolean(!isEdit && wishlistItem);

  const [title, setTitle] = useState(initialBook?.title ?? '');
  const [author, setAuthor] = useState(initialBook?.author ?? '');
  const [isbn, setIsbn] = useState(initialBook?.isbn ?? '');
  const [totalPages, setTotalPages] = useState(
    initialBook ? String(initialBook.totalPages) : ''
  );
  const [currentPage, setCurrentPage] = useState(
    initialBook ? String(initialBook.currentPage) : '0'
  );
  const [isCompleted, setIsCompleted] = useState(
    Boolean(
      initialBook &&
        initialBook.totalPages > 0 &&
        initialBook.currentPage >= initialBook.totalPages
    )
  );
  const [coverImageUrl, setCoverImageUrl] = useState(initialBook?.coverImageUrl ?? '');
  const [categoryId, setCategoryId] = useState(
    initialBook?.categoryId ?? categories[0]?.id ?? ''
  );
  const [shelfId, setShelfId] = useState(initialBook?.shelfId ?? shelves[0]?.id ?? '');

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [showNewShelf, setShowNewShelf] = useState(false);
  const [newShelfLabel, setNewShelfLabel] = useState('');

  const [scannerOpen, setScannerOpen] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupNotice, setLookupNotice] = useState('');
  const [duplicateBook, setDuplicateBook] = useState<{ id: string; title: string } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setScannerOpen(false);
      return;
    }
    const sourceTitle = initialBook?.title ?? wishlistItem?.title ?? '';
    const sourceAuthor = initialBook?.author ?? wishlistItem?.author ?? '';
    const sourceIsbn = initialBook?.isbn ?? wishlistItem?.isbn ?? '';
    const sourcePages = initialBook
      ? String(initialBook.totalPages)
      : wishlistItem
      ? String(wishlistItem.totalPages)
      : '';

    setTitle(sourceTitle);
    setAuthor(sourceAuthor);
    setIsbn(sourceIsbn);
    setTotalPages(sourcePages);
    setCurrentPage(initialBook ? String(initialBook.currentPage) : '0');
    setIsCompleted(
      Boolean(
        initialBook &&
          initialBook.totalPages > 0 &&
          initialBook.currentPage >= initialBook.totalPages
      )
    );
    setCoverImageUrl(initialBook?.coverImageUrl ?? wishlistItem?.coverImageUrl ?? '');
    setCategoryId(initialBook?.categoryId ?? categories[0]?.id ?? '');
    setShelfId(initialBook?.shelfId ?? shelves[0]?.id ?? '');
    setShowNewCat(false);
    setNewCatName('');
    setShowNewShelf(false);
    setNewShelfLabel('');
    setScannerOpen(Boolean(startInScanMode && !initialBook && !wishlistItem));
    setLookingUp(false);
    setLookupNotice('');
    setDuplicateBook(null);
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialBook, wishlistItem, startInScanMode]);

  useEffect(() => {
    if (open && !categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [open, categoryId, categories]);

  useEffect(() => {
    if (open && !shelfId && shelves.length > 0) {
      setShelfId(shelves[0].id);
    }
  }, [open, shelfId, shelves]);

  const handleIsbnLookup = useCallback(
    async (rawIsbn: string) => {
      const cleaned = rawIsbn.trim();
      if (!cleaned) {
        setError('Enter or scan an ISBN first.');
        return;
      }

      setError('');
      setLookupNotice('');
      setDuplicateBook(null);
      setLookingUp(true);

      try {
        const res = await booksApi.lookupByIsbn(cleaned);
        setIsbn(res.book.isbn);
        if (res.book.title) setTitle(res.book.title);
        if (res.book.author) setAuthor(res.book.author);
        if (res.book.totalPages) {
          const pagesStr = String(res.book.totalPages);
          setTotalPages(pagesStr);
          if (isCompleted) {
            setCurrentPage(pagesStr);
          }
        } else {
          setTotalPages('');
          if (isCompleted) {
            setCurrentPage('0');
          }
        }
        setCoverImageUrl(res.book.coverImageUrl || '');
        if (res.existingBook) setDuplicateBook(res.existingBook);

        const missingPagesNote = res.book.totalPages
          ? ''
          : ' Total pages was not listed—please enter it below.';
        setLookupNotice(
          `Details filled from ${SOURCE_LABELS[res.book.source]}.${missingPagesNote} Choose a Category & Shelf to save.`
        );
      } catch (err) {
        setIsbn(cleaned);
        setError(err instanceof ApiError ? err.message : 'Could not look up ISBN');
      } finally {
        setLookingUp(false);
      }
    },
    [isCompleted]
  );

  const handleBarcodeDetected = useCallback(
    (detectedIsbn: string) => {
      setScannerOpen(false);
      setIsbn(detectedIsbn);
      void handleIsbnLookup(detectedIsbn);
    },
    [handleIsbnLookup]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleQuickCategory = async () => {
    if (!newCatName.trim()) return;
    setError('');
    try {
      const { category } = await categoriesApi.create(newCatName.trim());
      onCategoryCreated(category);
      setCategoryId(category.id);
      setNewCatName('');
      setShowNewCat(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create category');
    }
  };

  const handleQuickShelf = async () => {
    if (!newShelfLabel.trim()) return;
    setError('');
    try {
      const { shelf } = await shelvesApi.create({ label: newShelfLabel.trim() });
      onShelfCreated(shelf);
      setShelfId(shelf.id);
      setNewShelfLabel('');
      setShowNewShelf(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create shelf');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const total = Number(totalPages);
    const current = Number(currentPage || 0);
    if (!Number.isInteger(total) || total < 1) {
      setError('Total pages must be a positive whole number.');
      return;
    }
    if (!Number.isInteger(current) || current < 0 || current > total) {
      setError(`Current page must be between 0 and ${total}.`);
      return;
    }
    if (!categoryId || !shelfId) {
      setError('Please select or create both a Category and a Physical Shelf.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        author: author.trim(),
        isbn: isbn.trim(),
        totalPages: total,
        currentPage: current,
        coverImageUrl: coverImageUrl.trim(),
        categoryId,
        shelfId,
      };
      const res =
        isEdit && initialBook
          ? await booksApi.update(initialBook.id, payload)
          : wishlistItem
          ? await wishlistApi.moveToLibrary(wishlistItem.id, payload)
          : await booksApi.create(payload);
      onSaved(res.book);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save book');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-form-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#14191F]/50 p-4 backdrop-blur-[2px]"
    >
      <div
        style={{ boxShadow: 'var(--shadow-overlay)' }}
        className="animate-modal-in flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--paper-border)] px-6 pt-5 pb-3.5">
          <h2
            id="book-form-title"
            className="font-display text-xl font-medium text-[var(--ink-primary)]"
          >
            {isEdit
              ? 'Edit Book'
              : isFromWishlist
              ? 'Add from Wishlist to Library'
              : 'Add Book to Library'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close book form"
            className="rounded-lg p-1.5 text-[var(--ink-secondary)] transition hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {!isEdit && !isFromWishlist && (
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[var(--ink-primary)]">
                    Quick Add via ISBN Barcode
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Scan the book’s barcode to auto-fill title, author, pages, and cover.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen((v) => !v)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)]"
                >
                  <ScanBarcode className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{scannerOpen ? 'Hide Scanner' : 'Scan Barcode'}</span>
                </button>
              </div>

              {scannerOpen && (
                <div className="mt-3">
                  <IsbnCameraScanner
                    onDetected={handleBarcodeDetected}
                    onClose={() => setScannerOpen(false)}
                  />
                </div>
              )}
            </div>
          )}

          {isFromWishlist && (
            <div className="rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--accent)]">
              Choose a Category and Physical Shelf below. Saving will add this book to your
              personal library and remove it from your wishlist.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
            >
              {error}
            </div>
          )}

          {lookupNotice && (
            <div className="rounded-xl border border-[var(--forest)]/30 bg-[var(--forest-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--forest)]">
              {lookupNotice}
            </div>
          )}

          {duplicateBook && (
            <div className="rounded-xl border border-[var(--brass)]/35 bg-[var(--brass-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--brass)]">
              You already have{' '}
              <Link
                href={`/books/${duplicateBook.id}`}
                onClick={onClose}
                className="font-semibold underline"
              >
                {duplicateBook.title}
              </Link>{' '}
              with this ISBN in your library.
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              ISBN (optional)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="9781449373320"
                className="flex-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                disabled={lookingUp || !isbn.trim()}
                onClick={() => void handleIsbnLookup(isbn)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {lookingUp ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>{lookingUp ? 'Looking up...' : 'Lookup'}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Designing Data-Intensive Applications"
              className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Author *
            </label>
            <input
              type="text"
              required
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Martin Kleppmann"
              className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                Total Pages *
              </label>
              <input
                type="number"
                required
                min={1}
                value={totalPages}
                onChange={(e) => {
                  const nextTotal = e.target.value;
                  setTotalPages(nextTotal);
                  if (isCompleted) {
                    setCurrentPage(nextTotal || '0');
                  }
                }}
                placeholder="616"
                className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                Current Page
              </label>
              <input
                type="number"
                min={0}
                disabled={isCompleted}
                value={currentPage}
                onChange={(e) => setCurrentPage(e.target.value)}
                className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
            <input
              type="checkbox"
              checked={isCompleted}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsCompleted(checked);
                if (checked) {
                  setCurrentPage(totalPages || '0');
                } else {
                  setCurrentPage('0');
                }
              }}
              className="h-4 w-4 rounded border-[var(--paper-border)] accent-[var(--accent)]"
            />
            <span>Completed</span>
          </label>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">
                Category *
              </label>
              <button
                type="button"
                onClick={() => setShowNewCat((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
              >
                <Plus className="h-3 w-3" />
                New Category
              </button>
            </div>
            <select
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            >
              <option value="">Select category...</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {showNewCat && (
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g., System Design"
                  className="flex-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-1.5 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={handleQuickCategory}
                  className="rounded-lg bg-[var(--ink-primary)] px-3 py-1.5 text-xs font-medium text-[var(--paper-bg)]"
                >
                  Create
                </button>
              </div>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">
                Physical Shelf *
              </label>
              <button
                type="button"
                onClick={() => setShowNewShelf((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
              >
                <Plus className="h-3 w-3" />
                New Shelf
              </button>
            </div>
            <select
              required
              value={shelfId}
              onChange={(e) => setShelfId(e.target.value)}
              className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            >
              <option value="">Select physical shelf...</option>
              {shelves.map((shelf) => (
                <option key={shelf.id} value={shelf.id}>
                  {shelf.label}
                </option>
              ))}
            </select>
            {showNewShelf && (
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newShelfLabel}
                  onChange={(e) => setNewShelfLabel(e.target.value)}
                  placeholder='e.g., "Bedroom Desk - Top"'
                  className="flex-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-1.5 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={handleQuickShelf}
                  className="rounded-lg bg-[var(--ink-primary)] px-3 py-1.5 text-xs font-medium text-[var(--paper-bg)]"
                >
                  Create
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Cover Image URL (optional)
            </label>
            <div className="flex items-center gap-3">
              <input
                type="url"
                value={coverImageUrl}
                onChange={(e) => setCoverImageUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
              />
              {coverImageUrl && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <img
                    src={coverImageUrl}
                    alt="Cover preview"
                    className="h-14 w-10 rounded border border-[var(--paper-border)] object-cover bg-[var(--paper-muted)]"
                  />
                  <button
                    type="button"
                    onClick={() => setCoverImageUrl('')}
                    aria-label="Clear cover image URL"
                    title="Remove cover image"
                    className="rounded-md border border-[var(--paper-border)] p-1 text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          </div>

          <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--paper-border)] px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--paper-border)] px-4 py-2 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[#FCFBF7] transition hover:opacity-92 disabled:opacity-50 dark:text-[#121519]"
            >
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Book'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

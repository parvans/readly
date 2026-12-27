'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BookmarkPlus,
  BookPlus,
  Check,
  CheckCircle2,
  Loader2,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { AuthGuard } from '@/components/AuthGuard';
import { BookCover } from '@/components/BookCover';
import { BookFormModal } from '@/components/BookFormModal';
import { useDebounce } from '@/hooks/useDebounce';
import { ApiError, categoriesApi, shelvesApi, wishlistApi } from '@/lib/api';
import type {
  Book,
  Category,
  Shelf,
  WishlistItem,
  WishlistSearchCandidate,
} from '@/types';

export default function WishlistPage() {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const [aiQuery, setAiQuery] = useState('');
  const [searchingAi, setSearchingAi] = useState(false);
  const [searchResults, setSearchResults] = useState<WishlistSearchCandidate[] | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const [filterQuery, setFilterQuery] = useState('');
  const debouncedFilter = useDebounce(filterQuery, 250);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [movingItem, setMovingItem] = useState<WishlistItem | null>(null);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadWishlist = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await wishlistApi.list(debouncedFilter);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load wishlist');
    } finally {
      setLoadingList(false);
    }
  }, [debouncedFilter]);

  useEffect(() => {
    void loadWishlist();
  }, [loadWishlist]);

  useEffect(() => {
    Promise.all([categoriesApi.list(), shelvesApi.list()])
      .then(([catRes, shelfRes]) => {
        setCategories(catRes.categories);
        setShelves(shelfRes.shelves);
      })
      .catch(() => {
        // Metadata errors surface if modal needs them
      });
  }, []);

  const handleAiSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = aiQuery.trim();
    if (q.length < 2) {
      setError('Enter at least 2 characters to search for books.');
      return;
    }

    setError('');
    setNotice('');
    setSearchingAi(true);
    try {
      const res = await wishlistApi.search(q);
      setSearchResults(res.results);
      if (res.results.length === 0) {
        setNotice('No matching books returned. Try a more specific title, author, or topic.');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'AI book search failed');
    } finally {
      setSearchingAi(false);
    }
  };

  const handleSaveCandidate = async (candidate: WishlistSearchCandidate) => {
    const key = `${candidate.title}::${candidate.author}`;
    setError('');
    setNotice('');
    setSavingKey(key);

    try {
      const { item } = await wishlistApi.create({
        title: candidate.title,
        author: candidate.author,
        isbn: candidate.isbn,
        totalPages: candidate.totalPages,
        coverImageUrl: candidate.coverImageUrl,
        summary: candidate.summary,
        publicationYear: candidate.publicationYear,
      });

      setItems((prev) => [item, ...prev]);
      setSearchResults((prev) =>
        prev
          ? prev.map((entry) =>
              entry.title === candidate.title && entry.author === candidate.author
                ? { ...entry, alreadyInWishlist: true }
                : entry
            )
          : prev
      );
      setNotice(`Saved "${item.title}" to your wishlist.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save book to wishlist');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveNote = async (id: string) => {
    setError('');
    setSavingNote(true);
    try {
      const { item } = await wishlistApi.update(id, noteDraft);
      setItems((prev) => prev.map((entry) => (entry.id === id ? item : entry)));
      setEditingNoteId(null);
      setNotice('Buying note updated.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update note');
    } finally {
      setSavingNote(false);
    }
  };

  const handleRemove = async (id: string) => {
    setError('');
    setNotice('');
    setRemovingId(id);
    try {
      await wishlistApi.delete(id);
      setItems((prev) => prev.filter((entry) => entry.id !== id));
      setConfirmRemoveId(null);
      setNotice('Removed book from wishlist.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove wishlist item');
    } finally {
      setRemovingId(null);
    }
  };

  const handleMovedToLibrary = (book: Book) => {
    if (!movingItem) return;
    const movedId = movingItem.id;
    setItems((prev) => prev.filter((entry) => entry.id !== movedId));
    setSearchResults((prev) =>
      prev
        ? prev.map((entry) =>
            entry.title.toLowerCase() === book.title.toLowerCase()
              ? { ...entry, alreadyInLibrary: true, alreadyInWishlist: false }
              : entry
          )
        : prev
    );
    setMovingItem(null);
    setNotice(`Added "${book.title}" to your personal library and removed it from your wishlist.`);
  };

  return (
    <AuthGuard>
      <div className="paper-grain min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
          {/* Header & AI Book Search */}
          <section className="space-y-6 border-b border-[var(--paper-border)] pb-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="font-display text-3xl font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[2.15rem]">
                  Reading & buying wishlist
                </h1>
                <p className="mt-1 max-w-[60ch] text-sm text-[var(--ink-secondary)]">
                  Discover and queue books you plan to buy next. Wishlisted books stay separate from
                  your personal shelves until you add them to your library.
                </p>
              </div>
              <div className="shrink-0 text-left sm:text-right">
                <p className="font-display text-3xl font-medium tabular-nums leading-none text-[var(--ink-primary)]">
                  {items.length}
                </p>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">Saved to buy</p>
              </div>
            </div>

            <form
              onSubmit={handleAiSearch}
              style={{ boxShadow: 'var(--shadow-card)' }}
              className="flex flex-col gap-3 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-4 sm:flex-row sm:items-center"
            >
              <div className="relative flex-1">
                <Sparkles className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--accent)]" />
                <input
                  type="text"
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  placeholder="Search a book title, author, or topic with AI (e.g., Designing Data-Intensive Applications)…"
                  className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] py-2.5 pl-10 pr-3 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
              <button
                type="submit"
                disabled={searchingAi}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[#FCFBF7] shadow-xs transition hover:opacity-92 disabled:opacity-60 dark:text-[#121519]"
              >
                {searchingAi ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Searching…</span>
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    <span>Search Books</span>
                  </>
                )}
              </button>
            </form>
          </section>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger)]"
            >
              {error}
            </div>
          )}

          {notice && (
            <div className="rounded-xl border border-[var(--forest)]/30 bg-[var(--forest-soft)] px-4 py-3 text-sm font-medium text-[var(--forest)]">
              {notice}
            </div>
          )}

          {/* LLM Search Results Tray */}
          {searchResults !== null && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-xl font-medium text-[var(--ink-primary)]">
                  AI search results
                </h2>
                <button
                  type="button"
                  onClick={() => setSearchResults(null)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear results
                </button>
              </div>

              {searchResults.length > 0 && (
                <div className="grid gap-4 md:grid-cols-2">
                  {searchResults.map((candidate) => {
                    const key = `${candidate.title}::${candidate.author}`;
                    const isSaving = savingKey === key;

                    return (
                      <article
                        key={key}
                        style={{ boxShadow: 'var(--shadow-card)' }}
                        className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-4"
                      >
                        <div className="flex items-start gap-4">
                          <BookCover
                            title={candidate.title}
                            author={candidate.author}
                            coverImageUrl={candidate.coverImageUrl}
                            size="sm"
                            className="h-28 w-[74px]"
                          />
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display text-lg font-medium leading-snug text-[var(--ink-primary)]">
                              {candidate.title}
                            </h3>
                            <p className="mt-0.5 text-xs italic text-[var(--ink-secondary)]">
                              {candidate.author}
                            </p>
                            <p className="mt-2 text-[11.5px] tabular-nums text-[var(--ink-muted)]">
                              ~{candidate.totalPages} pp
                              {candidate.publicationYear ? ` · ${candidate.publicationYear}` : ''}
                              {candidate.isbn ? ` · ISBN ${candidate.isbn}` : ''}
                            </p>
                            {candidate.summary && (
                              <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                                {candidate.summary}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-end border-t border-[var(--paper-border)]/70 pt-3">
                          {candidate.alreadyInLibrary ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--forest-soft)] px-3 py-1.5 text-xs font-medium text-[var(--forest)]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Already in your library
                            </span>
                          ) : candidate.alreadyInWishlist ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--paper-muted)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                              <Check className="h-3.5 w-3.5" />
                              Saved in wishlist
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleSaveCandidate(candidate)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 disabled:opacity-50 dark:text-[#121519]"
                            >
                              <BookmarkPlus className="h-3.5 w-3.5" />
                              {isSaving ? 'Saving…' : 'Save to Wishlist'}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Saved Wishlist Collection */}
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-display text-xl font-medium text-[var(--ink-primary)]">
                Saved to buy & read
              </h2>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Filter saved wishlist…"
                  className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] py-2 pl-9 pr-3 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            {loadingList ? (
              <div className="grid gap-4 md:grid-cols-2">
                {Array.from({ length: 2 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-44 animate-pulse rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]"
                  />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-surface)] px-6 py-14 text-center">
                <BookmarkPlus className="mx-auto h-8 w-8 text-[var(--accent)]/70" />
                <h3 className="font-display mt-3 text-xl font-medium text-[var(--ink-primary)]">
                  {filterQuery ? 'No matching wishlist books' : 'Your wishlist is empty'}
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-secondary)]">
                  {filterQuery
                    ? 'Try clearing your filter to view all saved books.'
                    : 'Use the AI search bar above to find books you plan to buy and read next.'}
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {items.map((item) => {
                  const isEditingNote = editingNoteId === item.id;
                  const isConfirmingRemove = confirmRemoveId === item.id;

                  return (
                    <article
                      key={item.id}
                      style={{ boxShadow: 'var(--shadow-card)' }}
                      className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5"
                    >
                      <div className="flex items-start gap-4">
                        <BookCover
                          title={item.title}
                          author={item.author}
                          coverImageUrl={item.coverImageUrl}
                          size="sm"
                          className="h-28 w-[74px]"
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display text-lg font-medium leading-snug text-[var(--ink-primary)]">
                            {item.title}
                          </h3>
                          <p className="mt-0.5 text-xs italic text-[var(--ink-secondary)]">
                            {item.author}
                          </p>
                          <p className="mt-2 text-[11.5px] tabular-nums text-[var(--ink-muted)]">
                            {item.totalPages} pp
                            {item.publicationYear ? ` · ${item.publicationYear}` : ''}
                            {item.isbn ? ` · ISBN ${item.isbn}` : ''}
                          </p>
                          {item.summary && (
                            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                              {item.summary}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Buying Note */}
                      <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2">
                        {isEditingNote ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Hardcover edition, local bookstore, gift…"
                              className="flex-1 bg-transparent text-xs text-[var(--ink-primary)] outline-none"
                            />
                            <button
                              type="button"
                              disabled={savingNote}
                              onClick={() => void handleSaveNote(item.id)}
                              className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[#FCFBF7] dark:text-[#121519]"
                            >
                              {savingNote ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="rounded-md px-2 py-1 text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs text-[var(--ink-secondary)]">
                              {item.notes || 'No buying note added yet'}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(item.id);
                                setNoteDraft(item.notes);
                              }}
                              aria-label={`Edit note for ${item.title}`}
                              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
                            >
                              <Pencil className="h-3 w-3" />
                              Note
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--paper-border)]/80 pt-3">
                        <button
                          type="button"
                          onClick={() => setMovingItem(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--forest)] px-3.5 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 dark:text-[#121519]"
                        >
                          <BookPlus className="h-3.5 w-3.5" />
                          Add to Library
                        </button>

                        {isConfirmingRemove ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={removingId === item.id}
                              onClick={() => void handleRemove(item.id)}
                              className="rounded-lg bg-[var(--danger)] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                            >
                              {removingId === item.id ? 'Removing…' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="rounded-lg border border-[var(--paper-border)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(item.id)}
                            aria-label={`Remove ${item.title} from wishlist`}
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--danger)]/35 px-3 py-1.5 text-xs font-medium text-[var(--danger)] transition hover:bg-[var(--danger-soft)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>

        <BookFormModal
          open={Boolean(movingItem)}
          wishlistItem={movingItem}
          onClose={() => setMovingItem(null)}
          onSaved={handleMovedToLibrary}
          categories={categories}
          shelves={shelves}
          onCategoryCreated={(cat) => setCategories((prev) => [...prev, cat])}
          onShelfCreated={(shelf) => setShelves((prev) => [...prev, shelf])}
        />
      </div>
    </AuthGuard>
  );
}

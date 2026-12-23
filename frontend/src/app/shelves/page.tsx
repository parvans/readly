'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { BookOpen, Check, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { AuthGuard } from '@/components/AuthGuard';
import { BookCover } from '@/components/BookCover';
import { ApiError, categoriesApi, shelvesApi } from '@/lib/api';
import type { Book, Category, Shelf } from '@/types';

export default function ShelvesAndCategoriesPage() {
  const [activeTab, setActiveTab] = useState<'shelves' | 'categories'>('shelves');
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedShelf, setSelectedShelf] = useState<Shelf | null>(null);
  const [shelfBooks, setShelfBooks] = useState<Book[]>([]);

  // New Shelf form
  const [shelfMode, setShelfMode] = useState<'label' | 'hierarchy'>('hierarchy');
  const [shelfLabel, setShelfLabel] = useState('');
  const [room, setRoom] = useState('');
  const [bookcase, setBookcase] = useState('');
  const [shelfName, setShelfName] = useState('');

  // New Category form
  const [categoryName, setCategoryName] = useState('');

  // Inline rename states
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingShelfId, setEditingShelfId] = useState<string | null>(null);
  const [editingShelfLabel, setEditingShelfLabel] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [sRes, cRes] = await Promise.all([shelvesApi.list(), categoriesApi.list()]);
      setShelves(sRes.shelves);
      setCategories(cRes.categories);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load shelves & categories');
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadShelfBooks = async (shelf: Shelf) => {
    setSelectedShelf(shelf);
    setError('');
    try {
      const res = await shelvesApi.getBooks(shelf.id);
      setShelfBooks(res.books);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load shelf books');
    }
  };

  const handleCreateShelf = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const payload =
        shelfMode === 'label'
          ? { label: shelfLabel.trim() }
          : { room: room.trim(), bookcase: bookcase.trim(), shelfName: shelfName.trim() };
      const { shelf } = await shelvesApi.create(payload);
      setShelfLabel('');
      setRoom('');
      setBookcase('');
      setShelfName('');
      setNotice(`Created shelf "${shelf.label}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create shelf');
    }
  };

  const handleRenameShelf = async (id: string) => {
    setError('');
    try {
      await shelvesApi.update(id, { label: editingShelfLabel.trim() });
      setEditingShelfId(null);
      await loadAll();
      if (selectedShelf?.id === id) {
        setSelectedShelf((prev) => (prev ? { ...prev, label: editingShelfLabel.trim() } : null));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not rename shelf');
    }
  };

  const handleDeleteShelf = async (shelf: Shelf) => {
    setError('');
    setNotice('');
    try {
      await shelvesApi.delete(shelf.id);
      if (selectedShelf?.id === shelf.id) {
        setSelectedShelf(null);
        setShelfBooks([]);
      }
      setNotice(`Deleted shelf "${shelf.label}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete shelf');
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const { category } = await categoriesApi.create(categoryName.trim());
      setCategoryName('');
      setNotice(`Created category "${category.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create category');
    }
  };

  const handleRenameCategory = async (id: string) => {
    setError('');
    try {
      await categoriesApi.update(id, editingCatName.trim());
      setEditingCatId(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not rename category');
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    setError('');
    setNotice('');
    try {
      await categoriesApi.delete(cat.id);
      setNotice(`Deleted category "${cat.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete category');
    }
  };

  return (
    <AuthGuard>
      <div className="paper-grain min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6">
          <div className="flex flex-col gap-5 border-b border-[var(--paper-border)] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-display text-3xl font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[2.15rem]">
                Shelves & categories
              </h1>
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                Map the physical places your books live and the topics that connect them.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-1">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('shelves');
                  setError('');
                }}
                className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                  activeTab === 'shelves'
                    ? 'bg-[var(--accent)] text-[#FCFBF7] shadow-xs dark:text-[#121519]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                Physical Shelves ({shelves.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('categories');
                  setError('');
                }}
                className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                  activeTab === 'categories'
                    ? 'bg-[var(--accent)] text-[#FCFBF7] shadow-xs dark:text-[#121519]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                Categories ({categories.length})
              </button>
            </div>
          </div>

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

          {activeTab === 'shelves' ? (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Shelf Management */}
              <div className="space-y-5 lg:col-span-7">
                <form
                  onSubmit={handleCreateShelf}
                  style={{ boxShadow: 'var(--shadow-card)' }}
                  className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-medium text-[var(--ink-primary)]">
                      Add physical shelf
                    </h2>
                    <div className="flex gap-1 rounded-lg bg-[var(--paper-muted)] p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setShelfMode('hierarchy')}
                        className={`rounded-md px-2.5 py-1 transition ${
                          shelfMode === 'hierarchy'
                            ? 'bg-[var(--paper-surface)] font-medium text-[var(--ink-primary)] shadow-xs'
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        Room / Bookcase / Shelf
                      </button>
                      <button
                        type="button"
                        onClick={() => setShelfMode('label')}
                        className={`rounded-md px-2.5 py-1 transition ${
                          shelfMode === 'label'
                            ? 'bg-[var(--paper-surface)] font-medium text-[var(--ink-primary)] shadow-xs'
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        Custom Label
                      </button>
                    </div>
                  </div>

                  {shelfMode === 'hierarchy' ? (
                    <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="text"
                        value={room}
                        onChange={(e) => setRoom(e.target.value)}
                        placeholder="Room (e.g., Study)"
                        className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
                      />
                      <input
                        type="text"
                        value={bookcase}
                        onChange={(e) => setBookcase(e.target.value)}
                        placeholder="Bookcase (e.g., Oak)"
                        className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
                      />
                      <input
                        type="text"
                        value={shelfName}
                        onChange={(e) => setShelfName(e.target.value)}
                        placeholder="Shelf (e.g., Top)"
                        className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
                      />
                    </div>
                  ) : (
                    <div className="mt-3.5">
                      <input
                        type="text"
                        required
                        value={shelfLabel}
                        onChange={(e) => setShelfLabel(e.target.value)}
                        placeholder='e.g., "Bedroom Desk - Top"'
                        className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 dark:text-[#121519]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Shelf
                  </button>
                </form>

                <div className="space-y-3">
                  {shelves.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-surface)]/80 p-10 text-center text-sm text-[var(--ink-muted)]">
                      No physical shelves yet. Add your first room or desk spot above.
                    </div>
                  ) : (
                    shelves.map((shelf) => {
                      const isSelected = selectedShelf?.id === shelf.id;
                      return (
                        <div
                          key={shelf.id}
                          style={{ boxShadow: 'var(--shadow-card)' }}
                          className={`overflow-hidden rounded-2xl border bg-[var(--paper-surface)] transition ${
                            isSelected
                              ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/25'
                              : 'border-[var(--paper-border)] hover:border-[var(--paper-border-strong)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                            {editingShelfId === shelf.id ? (
                              <div className="flex flex-1 items-center gap-2">
                                <input
                                  type="text"
                                  value={editingShelfLabel}
                                  onChange={(e) => setEditingShelfLabel(e.target.value)}
                                  aria-label="Rename shelf"
                                  className="flex-1 rounded-lg border border-[var(--paper-border-strong)] bg-[var(--paper-bg)] px-2.5 py-1.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                                />
                                <button
                                  type="button"
                                  aria-label="Save shelf name"
                                  onClick={() => handleRenameShelf(shelf.id)}
                                  className="rounded-md p-1.5 text-[var(--forest)] hover:bg-[var(--forest-soft)]"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Cancel rename"
                                  onClick={() => setEditingShelfId(null)}
                                  className="rounded-md p-1.5 text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void loadShelfBooks(shelf)}
                                className="flex flex-1 items-center justify-between gap-3 text-left"
                              >
                                <span className="flex items-center gap-2.5">
                                  <Layers className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                                  <span className="font-display text-base font-medium text-[var(--ink-primary)]">
                                    {shelf.label}
                                  </span>
                                </span>
                                <span className="rounded-md bg-[var(--paper-muted)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--ink-secondary)]">
                                  {shelf.bookCount} {shelf.bookCount === 1 ? 'book' : 'books'}
                                </span>
                              </button>
                            )}

                            {editingShelfId !== shelf.id && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingShelfId(shelf.id);
                                    setEditingShelfLabel(shelf.label);
                                  }}
                                  aria-label={`Rename ${shelf.label}`}
                                  title="Rename shelf"
                                  className="rounded-md p-1.5 text-[var(--ink-secondary)] transition hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteShelf(shelf)}
                                  aria-label={`Delete ${shelf.label}`}
                                  title={
                                    shelf.bookCount > 0
                                      ? 'Remove books from shelf before deleting'
                                      : 'Delete shelf'
                                  }
                                  className="rounded-md p-1.5 text-[var(--ink-secondary)] transition hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                          {/* Physical linen shelf ledge cue */}
                          <div
                            aria-hidden="true"
                            className={`h-1.5 w-full ${
                              isSelected ? 'bg-[var(--accent)]/25' : 'shelf-ledge opacity-70'
                            }`}
                          />
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selected Shelf Contents with real mini book covers */}
              <div className="lg:col-span-5">
                <div
                  style={{ boxShadow: 'var(--shadow-card)' }}
                  className="sticky top-24 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5"
                >
                  <h2 className="font-display text-lg font-medium text-[var(--ink-primary)]">
                    {selectedShelf ? `On “${selectedShelf.label}”` : 'Shelf contents'}
                  </h2>

                  {!selectedShelf ? (
                    <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">
                      Select any physical shelf on the left to inspect every book currently
                      resting there.
                    </p>
                  ) : shelfBooks.length === 0 ? (
                    <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">
                      No books are currently sitting on this shelf. Books marked as Currently
                      Reading stay off the shelf until completed or reset.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-[var(--paper-border)]/75">
                      {shelfBooks.map((book) => (
                        <li key={book.id} className="py-3 first:pt-0 last:pb-0">
                          <Link
                            href={`/books/${book.id}`}
                            className="group flex items-center gap-3.5 rounded-lg"
                          >
                            <BookCover
                              title={book.title}
                              author={book.author}
                              coverImageUrl={book.coverImageUrl}
                              size="xs"
                              className="h-14 w-10"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-display truncate text-base font-medium text-[var(--ink-primary)] transition-colors group-hover:text-[var(--accent)]">
                                {book.title}
                              </p>
                              <p className="truncate text-xs text-[var(--ink-secondary)]">
                                {book.author} — {book.categoryName}
                              </p>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-xs font-medium tabular-nums text-[var(--ink-secondary)]">
                              <BookOpen className="h-3 w-3" /> {book.percentComplete}%
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-2xl space-y-5">
              <form
                onSubmit={handleCreateCategory}
                style={{ boxShadow: 'var(--shadow-card)' }}
                className="flex gap-2.5 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-4"
              >
                <input
                  type="text"
                  required
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="New category (e.g., System Design, Fiction, Biography)"
                  className="flex-1 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3.5 py-2 text-sm text-[var(--ink-primary)] outline-none transition focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 dark:text-[#121519]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </form>

              <div className="space-y-2.5">
                {categories.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-surface)]/80 p-10 text-center text-sm text-[var(--ink-muted)]">
                    No categories yet. Create your first genre or topic above.
                  </div>
                ) : (
                  categories.map((cat) => (
                    <div
                      key={cat.id}
                      style={{ boxShadow: 'var(--shadow-card)' }}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-3.5"
                    >
                      {editingCatId === cat.id ? (
                        <div className="flex flex-1 items-center gap-2">
                          <input
                            type="text"
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            aria-label="Rename category"
                            className="flex-1 rounded-lg border border-[var(--paper-border-strong)] bg-[var(--paper-bg)] px-2.5 py-1.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                          />
                          <button
                            type="button"
                            aria-label="Save category name"
                            onClick={() => handleRenameCategory(cat.id)}
                            className="rounded-md p-1.5 text-[var(--forest)] hover:bg-[var(--forest-soft)]"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel rename"
                            onClick={() => setEditingCatId(null)}
                            className="rounded-md p-1.5 text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-3">
                            <span className="font-display text-base font-medium text-[var(--ink-primary)]">
                              {cat.name}
                            </span>
                            <span className="rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-xs font-medium tabular-nums text-[var(--ink-secondary)]">
                              {cat.bookCount} {cat.bookCount === 1 ? 'book' : 'books'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCatId(cat.id);
                                setEditingCatName(cat.name);
                              }}
                              aria-label={`Rename ${cat.name}`}
                              title="Rename category"
                              className="rounded-md p-1.5 text-[var(--ink-secondary)] transition hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat)}
                              aria-label={`Delete ${cat.name}`}
                              title={
                                cat.bookCount > 0
                                  ? 'Safe delete: reassign books before deleting'
                                  : 'Delete category'
                              }
                              className="rounded-md p-1.5 text-[var(--ink-secondary)] transition hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </AuthGuard>
  );
}

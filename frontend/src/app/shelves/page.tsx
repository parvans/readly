'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { BookOpen, Pencil, Plus, Trash2, Check, X } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { AuthGuard } from '@/components/AuthGuard';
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
      <div className="min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold text-[var(--ink-primary)]">
                Shelves & Categories
              </h1>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Organize physical storage spots and custom book topics. Deletion is blocked while
                books are assigned.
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
                    ? 'bg-[var(--paper-muted)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)]'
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
                    ? 'bg-[var(--paper-muted)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                Categories ({categories.length})
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-[var(--forest)]/30 bg-[var(--forest-soft)] px-4 py-3 text-sm text-[var(--forest)]">
              {notice}
            </div>
          )}

          {activeTab === 'shelves' ? (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Shelf Management */}
              <div className="space-y-5 lg:col-span-7">
                <form
                  onSubmit={handleCreateShelf}
                  className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                      Add Physical Shelf
                    </h2>
                    <div className="flex gap-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setShelfMode('hierarchy')}
                        className={`rounded-md px-2.5 py-1 ${
                          shelfMode === 'hierarchy'
                            ? 'bg-[var(--paper-muted)] font-medium text-[var(--ink-primary)]'
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        Room / Bookcase / Shelf
                      </button>
                      <button
                        type="button"
                        onClick={() => setShelfMode('label')}
                        className={`rounded-md px-2.5 py-1 ${
                          shelfMode === 'label'
                            ? 'bg-[var(--paper-muted)] font-medium text-[var(--ink-primary)]'
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        Custom Label
                      </button>
                    </div>
                  </div>

                  {shelfMode === 'hierarchy' ? (
                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="text"
                        value={room}
                        onChange={(e) => setRoom(e.target.value)}
                        placeholder="Room (e.g., Study)"
                        className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                      />
                      <input
                        type="text"
                        value={bookcase}
                        onChange={(e) => setBookcase(e.target.value)}
                        placeholder="Bookcase (e.g., Oak)"
                        className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                      />
                      <input
                        type="text"
                        value={shelfName}
                        onChange={(e) => setShelfName(e.target.value)}
                        placeholder="Shelf (e.g., Top)"
                        className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  ) : (
                    <div className="mt-3">
                      <input
                        type="text"
                        required
                        value={shelfLabel}
                        onChange={(e) => setShelfLabel(e.target.value)}
                        placeholder='e.g., "Bedroom Desk - Top"'
                        className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Shelf
                  </button>
                </form>

                <div className="space-y-2">
                  {shelves.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--paper-border)] bg-[var(--paper-surface)] p-8 text-center text-xs text-[var(--ink-muted)]">
                      No physical shelves yet. Create one above.
                    </div>
                  ) : (
                    shelves.map((shelf) => {
                      const isSelected = selectedShelf?.id === shelf.id;
                      return (
                        <div
                          key={shelf.id}
                          className={`flex items-center justify-between gap-3 rounded-xl border bg-[var(--paper-surface)] px-4 py-3 transition ${
                            isSelected
                              ? 'border-[var(--accent)]'
                              : 'border-[var(--paper-border)]'
                          }`}
                        >
                          {editingShelfId === shelf.id ? (
                            <div className="flex flex-1 items-center gap-2">
                              <input
                                type="text"
                                value={editingShelfLabel}
                                onChange={(e) => setEditingShelfLabel(e.target.value)}
                                className="flex-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-1 text-sm text-[var(--ink-primary)] outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleRenameShelf(shelf.id)}
                                className="rounded-md p-1 text-[var(--forest)] hover:bg-[var(--forest-soft)]"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingShelfId(null)}
                                className="rounded-md p-1 text-[var(--ink-muted)]"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void loadShelfBooks(shelf)}
                              className="flex flex-1 items-center justify-between text-left"
                            >
                              <span className="text-sm font-medium text-[var(--ink-primary)]">
                                {shelf.label}
                              </span>
                              <span className="rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-xs tabular-nums text-[var(--ink-secondary)]">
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
                                title="Rename shelf"
                                className="rounded-md p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteShelf(shelf)}
                                title={
                                  shelf.bookCount > 0
                                    ? 'Remove books from shelf before deleting'
                                    : 'Delete shelf'
                                }
                                className="rounded-md p-1.5 text-[var(--ink-secondary)] hover:bg-red-500/10 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selected Shelf Contents */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5">
                  <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                    {selectedShelf ? `Books on "${selectedShelf.label}"` : 'Shelf Contents'}
                  </h2>

                  {!selectedShelf ? (
                    <p className="mt-3 text-xs text-[var(--ink-muted)]">
                      Click any physical shelf on the left to inspect all books stored there.
                    </p>
                  ) : shelfBooks.length === 0 ? (
                    <p className="mt-3 text-xs text-[var(--ink-muted)]">
                      No books are currently sitting on this shelf. Books marked as Currently Reading
                      stay off the shelf until completed or reset.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[var(--paper-border)]">
                      {shelfBooks.map((book) => (
                        <li key={book.id} className="py-2.5">
                          <Link
                            href={`/books/${book.id}`}
                            className="flex items-center justify-between gap-3 hover:text-[var(--accent)]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[var(--ink-primary)]">
                                {book.title}
                              </p>
                              <p className="truncate text-xs text-[var(--ink-secondary)]">
                                {book.author} · {book.categoryName}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs text-[var(--ink-muted)]">
                              <BookOpen className="inline h-3.5 w-3.5" /> {book.percentComplete}%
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
                className="flex gap-2 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-4"
              >
                <input
                  type="text"
                  required
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="New category (e.g., System Design, Fiction, Biography)"
                  className="flex-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </form>

              <div className="space-y-2">
                {categories.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--paper-border)] bg-[var(--paper-surface)] p-8 text-center text-xs text-[var(--ink-muted)]">
                    No categories yet. Create your first genre or topic above.
                  </div>
                ) : (
                  categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-4 py-3"
                    >
                      {editingCatId === cat.id ? (
                        <div className="flex flex-1 items-center gap-2">
                          <input
                            type="text"
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            className="flex-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-2.5 py-1 text-sm text-[var(--ink-primary)] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameCategory(cat.id)}
                            className="rounded-md p-1 text-[var(--forest)] hover:bg-[var(--forest-soft)]"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="rounded-md p-1 text-[var(--ink-muted)]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-medium text-[var(--ink-primary)]">
                              {cat.name}
                            </span>
                            <span className="rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-xs tabular-nums text-[var(--ink-secondary)]">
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
                              title="Rename category"
                              className="rounded-md p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat)}
                              title={
                                cat.bookCount > 0
                                  ? 'Safe delete: reassign books before deleting'
                                  : 'Delete category'
                              }
                              className="rounded-md p-1.5 text-[var(--ink-secondary)] hover:bg-red-500/10 hover:text-red-600"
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

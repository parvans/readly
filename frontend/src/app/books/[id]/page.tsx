'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { AuthGuard } from '@/components/AuthGuard';
import { BookCover } from '@/components/BookCover';
import { BookFormModal } from '@/components/BookFormModal';
import { LendBookModal } from '@/components/LendBookModal';
import { ReadingProgressCard } from '@/components/ReadingProgressCard';
import { ApiError, booksApi, categoriesApi, loansApi, shelvesApi } from '@/lib/api';
import { BOOK_STATUS_META } from '@/lib/bookStatus';
import type { Book, Category, Loan, Shelf } from '@/types';

export default function BookDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const bookId = params.id;

  const [book, setBook] = useState<Book | null>(null);
  const [activeLoan, setActiveLoan] = useState<Loan | null>(null);
  const [loanHistory, setLoanHistory] = useState<Loan[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [shelves, setShelves] = useState<Shelf[]>([]);

  const [loading, setLoading] = useState(true);
  const [returning, setReturning] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [lendOpen, setLendOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bookRes, catRes, shelfRes] = await Promise.all([
        booksApi.get(bookId),
        categoriesApi.list(),
        shelvesApi.list(),
      ]);
      setBook(bookRes.book);
      setActiveLoan(bookRes.activeLoan);
      setLoanHistory(bookRes.loanHistory);
      setCategories(catRes.categories);
      setShelves(shelfRes.shelves);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load book');
    } finally {
      setLoading(false);
    }
  }, [bookId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!confirmDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDelete(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDelete]);

  const handleUpdateProgress = async (nextPage: number) => {
    if (!book) return;
    setError('');
    setNotice('');
    try {
      const res = await booksApi.updateProgress(book.id, nextPage);
      setBook(res.book);
      setNotice(
        res.book.readingState === 'COMPLETED'
          ? 'Book marked as completed.'
          : nextPage === 0
          ? 'Reading progress reset for re-read.'
          : 'Reading progress updated.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update reading progress');
    }
  };

  const handleMarkReturned = async () => {
    if (!activeLoan) return;
    setError('');
    setNotice('');
    setReturning(true);
    try {
      await loansApi.markReturned(activeLoan.id);
      setNotice('Book marked as returned.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not mark book returned');
    } finally {
      setReturning(false);
    }
  };

  const handleDeleteBook = async () => {
    if (!book) return;
    setError('');
    setDeleting(true);
    try {
      await booksApi.delete(book.id);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete book');
      setConfirmDelete(false);
      setDeleting(false);
    }
  };

  return (
    <AuthGuard>
      <div className="paper-grain min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-[var(--ink-secondary)] transition hover:text-[var(--accent)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Library
          </Link>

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

          {loading ? (
            <div className="h-64 animate-pulse rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]" />
          ) : (
            book && (
              <>
                {/* Frontispiece Hero Sheet */}
                <section
                  style={{ boxShadow: 'var(--shadow-card)' }}
                  className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-6 sm:p-8"
                >
                  <div className="flex flex-col gap-7 sm:flex-row">
                    <div className="flex justify-center sm:block">
                      <BookCover
                        title={book.title}
                        author={book.author}
                        coverImageUrl={book.coverImageUrl}
                        size="lg"
                        className="h-56 w-40"
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-6">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0">
                          <h1 className="font-display text-3xl font-medium leading-tight tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[2.1rem]">
                            {book.title}
                          </h1>
                          <p className="font-display mt-1.5 text-lg italic text-[var(--ink-secondary)]">
                            {book.author}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--paper-border-strong)] bg-[var(--paper-bg)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--danger)]/35 px-3 py-1.5 text-xs font-medium text-[var(--danger)] transition hover:bg-[var(--danger-soft)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>

                      <dl className="grid grid-cols-2 gap-4 border-t border-[var(--paper-border)] pt-5 text-xs sm:grid-cols-4">
                        <div>
                          <dt className="text-[var(--ink-muted)]">Category</dt>
                          <dd className="mt-1 font-medium text-[var(--ink-primary)]">
                            {book.categoryName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">Physical shelf</dt>
                          <dd className="mt-1 font-medium text-[var(--ink-primary)]">
                            {book.status === 'READING'
                              ? `Off shelf (home: ${book.shelfLabel})`
                              : book.shelfLabel}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">ISBN</dt>
                          <dd className="mt-1 font-medium tabular-nums text-[var(--ink-primary)]">
                            {book.isbn || '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">Availability</dt>
                          <dd className="mt-1">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-medium ${BOOK_STATUS_META[book.status].badgeClass}`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 rounded-full ${BOOK_STATUS_META[book.status].dotClass}`}
                              />
                              {BOOK_STATUS_META[book.status].detailLabel}
                            </span>
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </section>

                <div className="grid gap-6 md:grid-cols-2">
                  <ReadingProgressCard
                    book={book}
                    variant="detail"
                    onUpdateProgress={handleUpdateProgress}
                  />

                  {/* Active Lending Status */}
                  <section
                    style={{ boxShadow: 'var(--shadow-card)' }}
                    className={`rounded-2xl border p-5 ${
                      activeLoan
                        ? 'border-[var(--brass)]/35 bg-[var(--paper-surface)]'
                        : 'border-[var(--paper-border)] bg-[var(--paper-surface)]'
                    }`}
                  >
                    <h2 className="font-display text-lg font-medium text-[var(--ink-primary)]">
                      Lending status
                    </h2>

                    {activeLoan ? (
                      <div className="mt-3 space-y-2 text-sm text-[var(--ink-secondary)]">
                        <p>
                          Currently lent to{' '}
                          <span className="font-semibold text-[var(--ink-primary)]">
                            {activeLoan.borrowerName}
                          </span>
                        </p>
                        <p className="text-xs">
                          Lent date: {new Date(activeLoan.lentDate).toLocaleDateString()}
                        </p>
                        {activeLoan.dueDate && (
                          <p className="text-xs">
                            Due date: {new Date(activeLoan.dueDate).toLocaleDateString()}
                          </p>
                        )}
                        {activeLoan.notes && (
                          <p className="font-display pt-1 text-sm italic text-[var(--ink-secondary)]">
                            “{activeLoan.notes}”
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={returning}
                          onClick={handleMarkReturned}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[var(--forest)] px-4 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 disabled:opacity-50 dark:text-[#121519]"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {returning ? 'Marking Returned...' : 'Mark Returned'}
                        </button>
                      </div>
                    ) : book.status === 'READING' ? (
                      <div className="mt-3">
                        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                          Currently reading — books in progress are off the shelf and cannot be
                          lent until completed or reset.
                        </p>
                        <button
                          type="button"
                          disabled
                          className="mt-4 cursor-not-allowed rounded-xl bg-[var(--paper-muted)] px-4 py-2 text-xs font-medium text-[var(--ink-muted)]"
                        >
                          Lend Book
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3">
                        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                          This book is resting on your shelf and ready to lend to a friend.
                        </p>
                        <button
                          type="button"
                          onClick={() => setLendOpen(true)}
                          className="mt-4 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 dark:text-[#121519]"
                        >
                          Lend Book
                        </button>
                      </div>
                    )}
                  </section>
                </div>

                {/* Past Lending History */}
                <section
                  style={{ boxShadow: 'var(--shadow-card)' }}
                  className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5 sm:p-6"
                >
                  <h2 className="font-display text-lg font-medium text-[var(--ink-primary)]">
                    Past lending history
                  </h2>
                  {loanHistory.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--ink-muted)]">
                      No past loans recorded for this book yet.
                    </p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[var(--paper-border)] text-[var(--ink-muted)]">
                            <th className="py-2 pr-4 font-medium">Borrower</th>
                            <th className="py-2 pr-4 font-medium">Lent date</th>
                            <th className="py-2 pr-4 font-medium">Due date</th>
                            <th className="py-2 pr-4 font-medium">Returned date</th>
                            <th className="py-2 font-medium">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--paper-border)]/70">
                          {loanHistory.map((loan) => (
                            <tr key={loan.id}>
                              <td className="py-2.5 pr-4 font-medium text-[var(--ink-primary)]">
                                {loan.borrowerName}
                              </td>
                              <td className="py-2.5 pr-4 tabular-nums text-[var(--ink-secondary)]">
                                {new Date(loan.lentDate).toLocaleDateString()}
                              </td>
                              <td className="py-2.5 pr-4 tabular-nums text-[var(--ink-secondary)]">
                                {loan.dueDate
                                  ? new Date(loan.dueDate).toLocaleDateString()
                                  : '—'}
                              </td>
                              <td className="py-2.5 pr-4 tabular-nums text-[var(--forest)]">
                                {loan.returnedDate
                                  ? new Date(loan.returnedDate).toLocaleDateString()
                                  : '—'}
                              </td>
                              <td className="py-2.5 text-[var(--ink-secondary)]">
                                {loan.notes || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <BookFormModal
                  open={editOpen}
                  onClose={() => setEditOpen(false)}
                  initialBook={book}
                  categories={categories}
                  shelves={shelves}
                  onCategoryCreated={(cat) => setCategories((prev) => [...prev, cat])}
                  onShelfCreated={(shelf) => setShelves((prev) => [...prev, shelf])}
                  onSaved={() => {
                    void loadData();
                  }}
                />

                <LendBookModal
                  open={lendOpen}
                  bookId={book.id}
                  bookTitle={book.title}
                  onClose={() => setLendOpen(false)}
                  onLent={() => {
                    void loadData();
                  }}
                />

                {confirmDelete && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="delete-book-title"
                    onClick={(e) => {
                      if (e.target === e.currentTarget) setConfirmDelete(false);
                    }}
                    className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#14191F]/50 p-4 backdrop-blur-[2px]"
                  >
                    <div
                      style={{ boxShadow: 'var(--shadow-overlay)' }}
                      className="animate-modal-in w-full max-w-sm rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-6"
                    >
                      <h3
                        id="delete-book-title"
                        className="font-display text-xl font-medium text-[var(--ink-primary)]"
                      >
                        Delete “{book.title}”?
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                        This permanently removes the book record and its loan history from your
                        library.
                      </p>
                      <div className="mt-6 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="rounded-lg border border-[var(--paper-border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--ink-secondary)] transition hover:text-[var(--ink-primary)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={handleDeleteBook}
                          className="rounded-lg bg-[var(--danger)] px-3.5 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 disabled:opacity-50"
                        >
                          {deleting ? 'Deleting...' : 'Delete Book'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )
          )}
        </main>
      </div>
    </AuthGuard>
  );
}

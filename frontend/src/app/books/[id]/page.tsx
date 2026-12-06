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
import { ApiError, booksApi, categoriesApi, loansApi, shelvesApi } from '@/lib/api';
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

  const [pageInput, setPageInput] = useState('0');
  const [loading, setLoading] = useState(true);
  const [savingPage, setSavingPage] = useState(false);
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
      setPageInput(String(bookRes.book.currentPage));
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

  const handleUpdateProgress = async () => {
    if (!book) return;
    setError('');
    setNotice('');
    const nextPage = Number(pageInput);
    if (!Number.isInteger(nextPage) || nextPage < 0 || nextPage > book.totalPages) {
      setError(`Current page must be a whole number between 0 and ${book.totalPages}.`);
      return;
    }

    setSavingPage(true);
    try {
      const res = await booksApi.updateProgress(book.id, nextPage);
      setBook(res.book);
      setPageInput(String(res.book.currentPage));
      setNotice('Reading progress updated.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update reading progress');
    } finally {
      setSavingPage(false);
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
      <div className="min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-4xl space-y-6 px-4 py-7 sm:px-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Library
          </Link>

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

          {loading ? (
            <div className="h-64 animate-pulse rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]" />
          ) : (
            book && (
              <>
                <section className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-6">
                  <div className="flex flex-col gap-6 sm:flex-row">
                    <BookCover
                      title={book.title}
                      author={book.author}
                      coverImageUrl={book.coverImageUrl}
                      className="h-44 w-32"
                    />

                    <div className="flex-1 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h1 className="text-2xl font-semibold text-[var(--ink-primary)]">
                            {book.title}
                          </h1>
                          <p className="mt-1 text-sm text-[var(--ink-secondary)]">{book.author}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--paper-border)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>

                      <dl className="grid grid-cols-2 gap-3 border-t border-[var(--paper-border)] pt-4 text-xs sm:grid-cols-4">
                        <div>
                          <dt className="text-[var(--ink-muted)]">Category</dt>
                          <dd className="mt-0.5 font-medium text-[var(--ink-primary)]">
                            {book.categoryName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">Physical Shelf</dt>
                          <dd className="mt-0.5 font-medium text-[var(--ink-primary)]">
                            {book.shelfLabel}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">ISBN</dt>
                          <dd className="mt-0.5 font-medium text-[var(--ink-primary)]">
                            {book.isbn || '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">Availability</dt>
                          <dd className="mt-0.5">
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 font-medium ${
                                book.status === 'LENT_OUT'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-[var(--forest-soft)] text-[var(--forest)]'
                              }`}
                            >
                              {book.status === 'LENT_OUT' ? 'Lent Out' : 'Available on Shelf'}
                            </span>
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </section>

                <div className="grid gap-6 md:grid-cols-2">
                  {/* Reading Progress Updater */}
                  <section className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                        Reading Progress
                      </h2>
                      <span className="text-xs font-medium text-[var(--ink-secondary)]">
                        {book.readingState === 'NOT_STARTED'
                          ? 'Not Started'
                          : book.readingState === 'COMPLETED'
                          ? 'Completed'
                          : 'In Progress'}{' '}
                        ({book.percentComplete}%)
                      </span>
                    </div>

                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all"
                        style={{ width: `${book.percentComplete}%` }}
                      />
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={book.totalPages}
                        value={pageInput}
                        onChange={(e) => setPageInput(e.target.value)}
                        aria-label="Current page"
                        className="w-28 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                      />
                      <span className="text-xs text-[var(--ink-muted)]">
                        of {book.totalPages} pages
                      </span>
                      <button
                        type="button"
                        disabled={savingPage}
                        onClick={handleUpdateProgress}
                        className="ml-auto rounded-lg bg-[var(--ink-primary)] px-4 py-2 text-xs font-medium text-[var(--paper-bg)] transition hover:opacity-90 disabled:opacity-50"
                      >
                        {savingPage ? 'Saving...' : 'Save Page'}
                      </button>
                    </div>
                  </section>

                  {/* Active Lending Status */}
                  <section className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5">
                    <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                      Lending Status
                    </h2>

                    {activeLoan ? (
                      <div className="mt-3 space-y-2 text-xs text-[var(--ink-secondary)]">
                        <p>
                          Currently lent to{' '}
                          <span className="font-semibold text-[var(--ink-primary)]">
                            {activeLoan.borrowerName}
                          </span>
                        </p>
                        <p>Lent Date: {new Date(activeLoan.lentDate).toLocaleDateString()}</p>
                        {activeLoan.dueDate && (
                          <p>Due Date: {new Date(activeLoan.dueDate).toLocaleDateString()}</p>
                        )}
                        {activeLoan.notes && <p className="italic">Notes: {activeLoan.notes}</p>}
                        <button
                          type="button"
                          disabled={returning}
                          onClick={handleMarkReturned}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--forest)] px-4 py-2 text-xs font-medium text-white transition hover:opacity-90 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {returning ? 'Marking Returned...' : 'Mark Returned'}
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3">
                        <p className="text-xs text-[var(--ink-secondary)]">
                          This book is currently on your shelf and available to lend.
                        </p>
                        <button
                          type="button"
                          onClick={() => setLendOpen(true)}
                          className="mt-4 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white transition hover:opacity-90"
                        >
                          Lend Book
                        </button>
                      </div>
                    )}
                  </section>
                </div>

                {/* Past Lending History */}
                <section className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-5">
                  <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                    Past Lending History
                  </h2>
                  {loanHistory.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--ink-muted)]">
                      No past loans recorded for this book.
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[var(--paper-border)] text-[var(--ink-muted)]">
                            <th className="py-2 pr-4 font-medium">Borrower</th>
                            <th className="py-2 pr-4 font-medium">Lent Date</th>
                            <th className="py-2 pr-4 font-medium">Due Date</th>
                            <th className="py-2 pr-4 font-medium">Returned Date</th>
                            <th className="py-2 font-medium">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--paper-border)]">
                          {loanHistory.map((loan) => (
                            <tr key={loan.id}>
                              <td className="py-2.5 pr-4 font-medium text-[var(--ink-primary)]">
                                {loan.borrowerName}
                              </td>
                              <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">
                                {new Date(loan.lentDate).toLocaleDateString()}
                              </td>
                              <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">
                                {loan.dueDate
                                  ? new Date(loan.dueDate).toLocaleDateString()
                                  : '—'}
                              </td>
                              <td className="py-2.5 pr-4 text-[var(--forest)]">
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
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
                    <div className="w-full max-w-sm rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-6 shadow-xl">
                      <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                        Delete “{book.title}”?
                      </h3>
                      <p className="mt-2 text-xs text-[var(--ink-secondary)]">
                        This permanently removes the book record and its loan history.
                      </p>
                      <div className="mt-5 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="rounded-lg border border-[var(--paper-border)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={handleDeleteBook}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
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

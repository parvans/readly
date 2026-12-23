'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { AuthGuard } from '@/components/AuthGuard';
import { BookCover } from '@/components/BookCover';
import { ApiError, loansApi } from '@/lib/api';
import type { Loan } from '@/types';

export default function LoansPage() {
  const [activeLoans, setActiveLoans] = useState<Loan[]>([]);
  const [pastLoans, setPastLoans] = useState<Loan[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [returningId, setReturningId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadLoans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await loansApi.list();
      setActiveLoans(res.activeLoans);
      setPastLoans(res.pastLoans);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load loans');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLoans();
  }, [loadLoans]);

  const handleMarkReturned = async (loanId: string) => {
    setError('');
    setReturningId(loanId);
    try {
      await loansApi.markReturned(loanId);
      await loadLoans();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not mark loan returned');
    } finally {
      setReturningId(null);
    }
  };

  const overdueCount = activeLoans.filter((loan) => loan.isOverdue).length;

  return (
    <AuthGuard>
      <div className="paper-grain min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
          <div className="flex flex-col gap-3 border-b border-[var(--paper-border)] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-display text-3xl font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[2.15rem]">
                Lending tracker
              </h1>
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                Keep track of the copies out with friends and every return you log.
              </p>
            </div>

            {!loading && activeLoans.length > 0 && (
              <div className="flex items-center gap-4 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5 text-[var(--brass)]">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--brass)]" />
                  {activeLoans.length} out right now
                </span>
                {overdueCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-[var(--danger)]">
                    <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--danger)]" />
                    {overdueCount} overdue
                  </span>
                )}
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger)]"
            >
              {error}
            </div>
          )}

          {/* Currently Lent Books */}
          <section className="space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-xl font-medium text-[var(--ink-primary)]">
                Currently lent books
              </h2>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {activeLoans.length} active
              </span>
            </div>

            {loading ? (
              <div className="h-32 animate-pulse rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]" />
            ) : activeLoans.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--paper-border-strong)] bg-[var(--paper-surface)]/80 p-10 text-center">
                <p className="font-display text-lg font-medium text-[var(--ink-primary)]">
                  All your books are safely home.
                </p>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  When you lend a copy from any book card or detail page, it will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeLoans.map((loan) => (
                  <div
                    key={loan.id}
                    style={{ boxShadow: 'var(--shadow-card)' }}
                    className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                      loan.isOverdue
                        ? 'border-[var(--danger)]/45 bg-[var(--danger-soft)]/50'
                        : 'border-[var(--paper-border)] bg-[var(--paper-surface)]'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <Link href={`/books/${loan.bookId}`} className="shrink-0">
                        <BookCover
                          title={loan.bookTitle || 'Book'}
                          author={loan.bookAuthor || ''}
                          coverImageUrl={loan.bookCoverImageUrl}
                          size="xs"
                          className="h-16 w-11"
                        />
                      </Link>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/books/${loan.bookId}`}
                            className="font-display text-lg font-medium text-[var(--ink-primary)] transition hover:text-[var(--accent)]"
                          >
                            {loan.bookTitle}
                          </Link>
                          {loan.isOverdue && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--danger-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
                              <AlertTriangle className="h-3 w-3" />
                              Overdue
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--ink-secondary)]">
                          Lent to{' '}
                          <span className="font-semibold text-[var(--ink-primary)]">
                            {loan.borrowerName}
                          </span>{' '}
                          on {new Date(loan.lentDate).toLocaleDateString()}
                          {loan.dueDate &&
                            ` — Due ${new Date(loan.dueDate).toLocaleDateString()}`}
                        </p>
                        {loan.notes && (
                          <p className="font-display text-xs italic text-[var(--ink-muted)]">
                            “{loan.notes}”
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={returningId === loan.id}
                      onClick={() => handleMarkReturned(loan.id)}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--forest)] px-4 py-2 text-xs font-semibold text-[#FCFBF7] transition hover:opacity-92 disabled:opacity-50 dark:text-[#121519]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {returningId === loan.id ? 'Returning...' : 'Mark Returned'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Collapsible Past Loan History Table */}
          <section
            style={{ boxShadow: 'var(--shadow-card)' }}
            className="overflow-hidden rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]"
          >
            <button
              type="button"
              onClick={() => setHistoryOpen((open) => !open)}
              aria-expanded={historyOpen}
              className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-[var(--paper-muted)]/40"
            >
              <div className="flex items-center gap-2">
                {historyOpen ? (
                  <ChevronDown className="h-4 w-4 text-[var(--ink-secondary)]" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[var(--ink-secondary)]" />
                )}
                <h2 className="font-display text-lg font-medium text-[var(--ink-primary)]">
                  Past loan history
                </h2>
              </div>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {pastLoans.length} returned
              </span>
            </button>

            {historyOpen && (
              <div className="border-t border-[var(--paper-border)] px-5 py-4">
                {pastLoans.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">No returned loans yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--paper-border)] text-[var(--ink-muted)]">
                          <th className="py-2 pr-4 font-medium">Book</th>
                          <th className="py-2 pr-4 font-medium">Borrower</th>
                          <th className="py-2 pr-4 font-medium">Lent date</th>
                          <th className="py-2 pr-4 font-medium">Due date</th>
                          <th className="py-2 pr-4 font-medium">Returned date</th>
                          <th className="py-2 font-medium">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--paper-border)]/70">
                        {pastLoans.map((loan) => (
                          <tr key={loan.id}>
                            <td className="py-2.5 pr-4 font-display text-sm font-medium text-[var(--ink-primary)]">
                              <Link
                                href={`/books/${loan.bookId}`}
                                className="hover:text-[var(--accent)]"
                              >
                                {loan.bookTitle}
                              </Link>
                            </td>
                            <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">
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
              </div>
            )}
          </section>
        </main>
      </div>
    </AuthGuard>
  );
}

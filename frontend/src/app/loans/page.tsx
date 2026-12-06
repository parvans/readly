'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { AuthGuard } from '@/components/AuthGuard';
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

  return (
    <AuthGuard>
      <div className="min-h-screen bg-[var(--paper-bg)]">
        <AppHeader />

        <main className="mx-auto max-w-5xl space-y-8 px-4 py-7 sm:px-6">
          <div>
            <h1 className="text-2xl font-semibold text-[var(--ink-primary)]">Lending Tracker</h1>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Monitor currently lent books, spot overdue due dates, and review past loan history.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Currently Lent Books */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                Currently Lent Books
              </h2>
              <span className="text-xs text-[var(--ink-muted)]">
                {activeLoans.length} active
              </span>
            </div>

            {loading ? (
              <div className="h-32 animate-pulse rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]" />
            ) : activeLoans.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--paper-border)] bg-[var(--paper-surface)] p-8 text-center text-xs text-[var(--ink-muted)]">
                All your books are currently on your shelves.
              </div>
            ) : (
              <div className="space-y-3">
                {activeLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className={`flex flex-col justify-between gap-4 rounded-2xl border bg-[var(--paper-surface)] p-4 sm:flex-row sm:items-center ${
                      loan.isOverdue
                        ? 'border-red-500/50 bg-red-500/5'
                        : 'border-[var(--paper-border)]'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/books/${loan.bookId}`}
                          className="text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)]"
                        >
                          {loan.bookTitle}
                        </Link>
                        {loan.isOverdue && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-300">
                            <AlertTriangle className="h-3 w-3" />
                            Overdue
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        Lent to{' '}
                        <span className="font-medium text-[var(--ink-primary)]">
                          {loan.borrowerName}
                        </span>{' '}
                        on {new Date(loan.lentDate).toLocaleDateString()}
                        {loan.dueDate &&
                          ` · Due ${new Date(loan.dueDate).toLocaleDateString()}`}
                      </p>
                      {loan.notes && (
                        <p className="text-xs italic text-[var(--ink-muted)]">“{loan.notes}”</p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={returningId === loan.id}
                      onClick={() => handleMarkReturned(loan.id)}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--forest)] px-4 py-2 text-xs font-medium text-white transition hover:opacity-90 disabled:opacity-50"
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
          <section className="rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)]">
            <button
              type="button"
              onClick={() => setHistoryOpen((open) => !open)}
              className="flex w-full items-center justify-between px-5 py-4 text-left"
            >
              <div className="flex items-center gap-2">
                {historyOpen ? (
                  <ChevronDown className="h-4 w-4 text-[var(--ink-secondary)]" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[var(--ink-secondary)]" />
                )}
                <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                  Past Loan History
                </h2>
              </div>
              <span className="text-xs text-[var(--ink-muted)]">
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
                          <th className="py-2 pr-4 font-medium">Lent Date</th>
                          <th className="py-2 pr-4 font-medium">Due Date</th>
                          <th className="py-2 pr-4 font-medium">Returned Date</th>
                          <th className="py-2 font-medium">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--paper-border)]">
                        {pastLoans.map((loan) => (
                          <tr key={loan.id}>
                            <td className="py-2.5 pr-4 font-medium text-[var(--ink-primary)]">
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
              </div>
            )}
          </section>
        </main>
      </div>
    </AuthGuard>
  );
}

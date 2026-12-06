'use client';

import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { ApiError, loansApi } from '@/lib/api';
import type { Loan } from '@/types';

interface LendBookModalProps {
  open: boolean;
  bookId: string;
  bookTitle: string;
  onClose: () => void;
  onLent: (loan: Loan) => void;
}

export function LendBookModal({
  open,
  bookId,
  bookTitle,
  onClose,
  onLent,
}: LendBookModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [borrowerName, setBorrowerName] = useState('');
  const [lentDate, setLentDate] = useState(today);
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { loan } = await loansApi.create({
        bookId,
        borrowerName: borrowerName.trim(),
        lentDate,
        dueDate: dueDate || null,
        notes: notes.trim(),
      });
      onLent(loan);
      setBorrowerName('');
      setDueDate('');
      setNotes('');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record loan');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--paper-border)] pb-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">Lend Book</h2>
            <p className="truncate text-xs text-[var(--ink-secondary)]">{bookTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Borrower Name *
            </label>
            <input
              type="text"
              required
              value={borrowerName}
              onChange={(e) => setBorrowerName(e.target.value)}
              placeholder="Alex Rivera"
              className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                Lent Date *
              </label>
              <input
                type="date"
                required
                value={lentDate}
                onChange={(e) => setLentDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                Due Date (optional)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Notes (optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Paperback copy with sticky notes"
              className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--paper-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--paper-border)] px-4 py-2 text-sm font-medium text-[var(--ink-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? 'Lending...' : 'Confirm Lend'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

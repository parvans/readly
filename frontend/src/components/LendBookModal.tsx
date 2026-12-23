'use client';

import { useEffect, useState, type FormEvent } from 'react';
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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lend-book-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#14191F]/50 p-4 backdrop-blur-[2px]"
    >
      <div
        style={{ boxShadow: 'var(--shadow-overlay)' }}
        className="animate-modal-in w-full max-w-md rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-surface)] p-6"
      >
        <div className="flex items-center justify-between border-b border-[var(--paper-border)] pb-3.5">
          <div className="min-w-0 pr-3">
            <h2 id="lend-book-title" className="font-display text-xl font-medium text-[var(--ink-primary)]">
              Lend Book
            </h2>
            <p className="truncate text-xs text-[var(--ink-secondary)]">{bookTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lend dialog"
            className="rounded-lg p-1.5 text-[var(--ink-secondary)] transition hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
            >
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
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[#FCFBF7] transition hover:opacity-92 disabled:opacity-50 dark:text-[#121519]"
            >
              {submitting ? 'Lending...' : 'Confirm Lend'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

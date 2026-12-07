import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReadingProgressCard } from '@/components/ReadingProgressCard';
import type { Book } from '@/types';

const completedBook: Book = {
  id: 'b1',
  title: 'Designing Data-Intensive Applications',
  author: 'Martin Kleppmann',
  isbn: '',
  totalPages: 320,
  currentPage: 320,
  coverImageUrl: '',
  categoryId: 'c1',
  categoryName: 'System Design',
  shelfId: 's1',
  shelfLabel: 'Nightstand',
  status: 'AVAILABLE',
  readingState: 'COMPLETED',
  percentComplete: 100,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const inProgressBook: Book = {
  ...completedBook,
  currentPage: 100,
  status: 'READING',
  readingState: 'IN_PROGRESS',
  percentComplete: 31,
};

const lentOutBook: Book = {
  ...completedBook,
  currentPage: 0,
  status: 'LENT_OUT',
  readingState: 'NOT_STARTED',
  percentComplete: 0,
};

describe('ReadingProgressCard', () => {
  it('replaces redundant buttons on completed books with completion banner, Re-read, and Edit Page', async () => {
    const onUpdateProgress = vi.fn().mockResolvedValue(undefined);

    render(
      <ReadingProgressCard
        book={completedBook}
        variant="drawer"
        onUpdateProgress={onUpdateProgress}
      />
    );

    expect(screen.getByText(/completed · all 320 pages read/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+10 pages' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark Completed' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Current page')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /re-read/i }));
    await waitFor(() => {
      expect(onUpdateProgress).toHaveBeenCalledWith(0);
    });

    fireEvent.click(screen.getByRole('button', { name: /edit page/i }));
    const input = screen.getByLabelText('Current page') as HTMLInputElement;
    const updateBtn = screen.getByRole('button', { name: 'Update' }) as HTMLButtonElement;
    expect(updateBtn.disabled).toBe(true);

    fireEvent.change(input, { target: { value: '250' } });
    expect(updateBtn.disabled).toBe(false);
    fireEvent.click(updateBtn);
    await waitFor(() => {
      expect(onUpdateProgress).toHaveBeenCalledWith(250);
    });
  });

  it('guards Save Page when unchanged on in-progress books and enables when edited', async () => {
    const onUpdateProgress = vi.fn().mockResolvedValue(undefined);

    render(
      <ReadingProgressCard
        book={inProgressBook}
        variant="detail"
        onUpdateProgress={onUpdateProgress}
      />
    );

    const saveBtn = screen.getByRole('button', { name: 'Save Page' }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Current page'), { target: { value: '140' } });
    expect(saveBtn.disabled).toBe(false);

    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(onUpdateProgress).toHaveBeenCalledWith(140);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Mark Completed' }));
    await waitFor(() => {
      expect(onUpdateProgress).toHaveBeenCalledWith(320);
    });
  });

  it('locks progress editing while a book is LENT_OUT', () => {
    render(
      <ReadingProgressCard
        book={lentOutBook}
        variant="drawer"
        onUpdateProgress={vi.fn()}
      />
    );

    expect(
      screen.getByText(/progress updates are locked while this book is lent out/i)
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Current page')).not.toBeInTheDocument();
  });
});

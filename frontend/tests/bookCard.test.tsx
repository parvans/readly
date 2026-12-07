import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BookCard } from '@/components/BookCard';
import type { Book } from '@/types';

const baseBook: Book = {
  id: 'b1',
  title: 'Dune',
  author: 'Frank Herbert',
  isbn: '',
  totalPages: 412,
  currentPage: 0,
  coverImageUrl: '',
  categoryId: 'c1',
  categoryName: 'Fiction',
  shelfId: 's1',
  shelfLabel: 'Living Room - A1',
  status: 'AVAILABLE',
  readingState: 'NOT_STARTED',
  percentComplete: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('BookCard status display', () => {
  it('shows On Shelf and shelf label when AVAILABLE', () => {
    render(<BookCard book={baseBook} onSelect={vi.fn()} />);
    expect(screen.getByText('On Shelf')).toBeInTheDocument();
    expect(screen.getByText('Shelf: Living Room - A1')).toBeInTheDocument();
  });

  it('shows Reading and Off Shelf when status is READING', () => {
    render(
      <BookCard
        book={{
          ...baseBook,
          currentPage: 100,
          status: 'READING',
          readingState: 'IN_PROGRESS',
          percentComplete: 24,
        }}
        onSelect={vi.fn()}
      />
    );
    expect(screen.getByText('Reading')).toBeInTheDocument();
    expect(screen.getByText('Off Shelf (Currently Reading)')).toBeInTheDocument();
  });

  it('shows Lent Out when status is LENT_OUT', () => {
    render(
      <BookCard
        book={{ ...baseBook, status: 'LENT_OUT' }}
        onSelect={vi.fn()}
      />
    );
    expect(screen.getByText('Lent Out')).toBeInTheDocument();
  });
});

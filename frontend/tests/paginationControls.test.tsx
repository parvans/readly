import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaginationControls } from '@/components/PaginationControls';
import { useUIStore } from '@/store/useUIStore';

describe('PaginationControls and UI store page reset', () => {
  beforeEach(() => {
    useUIStore.setState({ page: 1 });
    useUIStore.getState().resetFilters();
  });

  it('hides pagination when there is only one page', () => {
    const { container } = render(
      <PaginationControls
        pagination={{
          page: 1,
          limit: 10,
          totalCount: 8,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        }}
        onPageChange={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders page range and triggers page changes cleanly', () => {
    const onPageChange = vi.fn();
    render(
      <PaginationControls
        pagination={{
          page: 1,
          limit: 10,
          totalCount: 24,
          totalPages: 3,
          hasNextPage: true,
          hasPrevPage: false,
        }}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText(/showing/i)).toHaveTextContent('Showing 1–10 of 24 books');
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('resets store page back to 1 when filters change', () => {
    useUIStore.getState().setPage(3);
    expect(useUIStore.getState().page).toBe(3);

    useUIStore.getState().setFilter('q', 'dune');
    expect(useUIStore.getState().page).toBe(1);
  });
});

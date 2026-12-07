import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BookFormModal } from '@/components/BookFormModal';
import { booksApi } from '@/lib/api';

const categories = [{ id: 'cat-1', name: 'System Design', bookCount: 0 }];
const shelves = [{ id: 'shelf-1', label: 'Desk - Top', room: '', bookcase: '', shelfName: '', bookCount: 0 }];

describe('BookFormModal Completed checkbox', () => {
  it('sets currentPage to totalPages and disables input when checked, and resets to 0 when unchecked', async () => {
    const createSpy = vi.spyOn(booksApi, 'create').mockResolvedValue({
      book: {
        id: 'b-1',
        title: 'DDIA',
        author: 'Martin Kleppmann',
        isbn: '',
        totalPages: 616,
        currentPage: 616,
        coverImageUrl: '',
        categoryId: 'cat-1',
        categoryName: 'System Design',
        shelfId: 'shelf-1',
        shelfLabel: 'Desk - Top',
        status: 'AVAILABLE',
        readingState: 'COMPLETED',
        percentComplete: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <BookFormModal
        open={true}
        onClose={onClose}
        onSaved={onSaved}
        categories={categories}
        shelves={shelves}
        onCategoryCreated={vi.fn()}
        onShelfCreated={vi.fn()}
      />
    );

    const totalInput = screen.getByPlaceholderText('616') as HTMLInputElement;
    const currentInput = screen.getByDisplayValue('0') as HTMLInputElement;
    const completedCheckbox = screen.getByRole('checkbox', { name: /completed/i }) as HTMLInputElement;

    expect(completedCheckbox.checked).toBe(false);
    expect(currentInput.disabled).toBe(false);

    // Enter total pages, then mark Completed
    fireEvent.change(totalInput, { target: { value: '500' } });
    fireEvent.click(completedCheckbox);

    expect(completedCheckbox.checked).toBe(true);
    expect(currentInput.disabled).toBe(true);
    expect(currentInput.value).toBe('500');

    // Changing total pages while Completed is marked keeps currentPage synced
    fireEvent.change(totalInput, { target: { value: '616' } });
    expect(currentInput.value).toBe('616');

    // Uncheck Completed -> re-enables currentPage and resets to 0
    fireEvent.click(completedCheckbox);
    expect(completedCheckbox.checked).toBe(false);
    expect(currentInput.disabled).toBe(false);
    expect(currentInput.value).toBe('0');

    // Re-check Completed and submit form
    fireEvent.click(completedCheckbox);
    expect(currentInput.value).toBe('616');

    fireEvent.change(screen.getByPlaceholderText('Designing Data-Intensive Applications'), {
      target: { value: 'DDIA' },
    });
    fireEvent.change(screen.getByPlaceholderText('Martin Kleppmann'), {
      target: { value: 'Martin Kleppmann' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Book' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          totalPages: 616,
          currentPage: 616,
        })
      );
      expect(onSaved).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});

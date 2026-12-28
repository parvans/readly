import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WishlistPage from '@/app/wishlist/page';
import { BookSideDrawer } from '@/components/BookSideDrawer';
import { booksApi, categoriesApi, shelvesApi, wishlistApi } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import type { Book } from '@/types';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => '/wishlist',
}));

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const sampleBook: Book = {
  id: 'book-1',
  title: 'Piranesi',
  author: 'Susanna Clarke',
  isbn: '9781635575637',
  totalPages: 272,
  currentPage: 0,
  coverImageUrl: '',
  categoryId: 'cat-1',
  categoryName: 'Fantasy',
  shelfId: 'shelf-1',
  shelfLabel: 'Study - Top',
  status: 'AVAILABLE',
  readingState: 'NOT_STARTED',
  percentComplete: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('Wishlist page & personal collection delete', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
    useAuthStore.setState({
      user: { id: 'user-1', email: 'reader@example.com' },
      checked: true,
      loading: false,
    });
  });

  it('searches books with AI, saves to wishlist, moves to library, and removes from wishlist', async () => {
    vi.spyOn(wishlistApi, 'list').mockResolvedValue({ items: [] });
    vi.spyOn(categoriesApi, 'list').mockResolvedValue({
      categories: [{ id: 'cat-1', name: 'Fantasy', bookCount: 0 }],
    });
    vi.spyOn(shelvesApi, 'list').mockResolvedValue({
      shelves: [
        {
          id: 'shelf-1',
          label: 'Study - Top',
          room: 'Study',
          bookcase: '',
          shelfName: 'Top',
          bookCount: 0,
        },
      ],
    });

    const searchSpy = vi.spyOn(wishlistApi, 'search').mockResolvedValue({
      results: [
        {
          title: 'Piranesi',
          author: 'Susanna Clarke',
          isbn: '9781635575637',
          totalPages: 272,
          publicationYear: 2020,
          coverImageUrl: 'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg',
          summary: 'A labyrinthine house of tides.',
          alreadyInLibrary: false,
          alreadyInWishlist: false,
        },
      ],
    });

    const createSpy = vi.spyOn(wishlistApi, 'create').mockResolvedValue({
      item: {
        id: 'wish-1',
        title: 'Piranesi',
        author: 'Susanna Clarke',
        isbn: '9781635575637',
        totalPages: 272,
        coverImageUrl: 'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg',
        summary: 'A labyrinthine house of tides.',
        notes: '',
        publicationYear: 2020,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });

    const moveSpy = vi.spyOn(wishlistApi, 'moveToLibrary').mockResolvedValue({
      book: sampleBook,
      removedWishlistId: 'wish-1',
    });

    render(<WishlistPage />);

    const searchInput = await screen.findByPlaceholderText(/search a book title, author, or topic/i);
    fireEvent.change(searchInput, { target: { value: 'Piranesi' } });
    fireEvent.click(screen.getByRole('button', { name: /search books/i }));

    await waitFor(() => expect(searchSpy).toHaveBeenCalledWith('Piranesi'));
    expect(await screen.findByRole('heading', { name: 'Piranesi' })).toBeInTheDocument();
    const searchCoverImg = screen.getByRole('img', { name: /cover of piranesi/i });
    expect(searchCoverImg).toHaveAttribute(
      'src',
      'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg'
    );

    fireEvent.click(screen.getByRole('button', { name: /save to wishlist/i }));
    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Piranesi',
          coverImageUrl: 'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg',
        })
      )
    );
    expect(screen.getAllByRole('img', { name: /cover of piranesi/i })).toHaveLength(2);

    expect(await screen.findByRole('button', { name: /add to library/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /add to library/i }));

    expect(await screen.findByText(/add from wishlist to library/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Book' }));

    await waitFor(() => {
      expect(moveSpy).toHaveBeenCalledWith(
        'wish-1',
        expect.objectContaining({
          title: 'Piranesi',
          author: 'Susanna Clarke',
          coverImageUrl: 'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg',
          categoryId: 'cat-1',
          shelfId: 'shelf-1',
        })
      );
    });

    expect(
      await screen.findByText(/added "piranesi" to your personal library and removed it from your wishlist/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add to library/i })).not.toBeInTheDocument();
  });

  it('supports deleting a saved book from wishlist', async () => {
    vi.spyOn(wishlistApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'wish-2',
          title: 'Dune',
          author: 'Frank Herbert',
          isbn: '9780441172719',
          totalPages: 412,
          coverImageUrl: '',
          summary: 'Desert planet Arrakis.',
          notes: '',
          publicationYear: 1965,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    vi.spyOn(categoriesApi, 'list').mockResolvedValue({ categories: [] });
    vi.spyOn(shelvesApi, 'list').mockResolvedValue({ shelves: [] });
    const deleteSpy = vi.spyOn(wishlistApi, 'delete').mockResolvedValue({ ok: true });

    render(<WishlistPage />);

    expect(await screen.findByRole('heading', { name: 'Dune' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /remove dune from wishlist/i }));
    fireEvent.click(screen.getByRole('button', { name: /^confirm$/i }));

    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('wish-2'));
    expect(screen.queryByRole('heading', { name: 'Dune' })).not.toBeInTheDocument();
  });

  it('allows deleting a personal book directly from BookSideDrawer', async () => {
    vi.spyOn(booksApi, 'get').mockResolvedValue({
      book: sampleBook,
      activeLoan: null,
      loanHistory: [],
    });
    const deleteBookSpy = vi.spyOn(booksApi, 'delete').mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    const onUpdated = vi.fn();

    render(<BookSideDrawer bookId="book-1" onClose={onClose} onUpdated={onUpdated} />);

    expect(await screen.findByRole('heading', { name: 'Piranesi' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /delete book from collection/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(deleteBookSpy).toHaveBeenCalledWith('book-1');
      expect(onUpdated).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });
});

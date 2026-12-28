import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SearchPage from '@/app/search/page';
import { wishlistApi } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { useBookSearchStore } from '@/store/useBookSearchStore';

const pushMock = vi.fn();
const replaceMock = vi.fn();
let currentSearchParams = new URLSearchParams();
let currentPathname = '/search';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  usePathname: () => currentPathname,
  useSearchParams: () => currentSearchParams,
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

describe('Header search bar & dedicated /search page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
    replaceMock.mockReset();
    currentSearchParams = new URLSearchParams();
    currentPathname = '/search';
    useBookSearchStore.getState().clearSearch();
    useAuthStore.setState({
      user: { id: 'user-1', email: 'reader@example.com' },
      loading: false,
      checked: true,
    });
  });

  it('searches from the top header, renders coverImageUrl, and saves a result to wishlist', async () => {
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

    render(<SearchPage />);

    const [desktopSearchInput] = screen.getAllByPlaceholderText(/search books to add to wishlist/i);
    fireEvent.change(desktopSearchInput, { target: { value: 'Piranesi' } });
    fireEvent.submit(desktopSearchInput.closest('form')!);

    await waitFor(() =>
      expect(searchSpy).toHaveBeenCalledWith('Piranesi', expect.any(AbortSignal))
    );
    expect(replaceMock).toHaveBeenCalledWith('/search?q=Piranesi');

    expect(await screen.findByRole('heading', { name: 'Piranesi' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /cover of piranesi/i })).toHaveAttribute(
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
    expect(await screen.findByText(/saved in wishlist/i)).toBeInTheDocument();
  });

  it('aborts in-flight search and stops loading when Clear (X) is clicked or text is cleared', async () => {
    let capturedSignal: AbortSignal | undefined;
    let rejectPending: ((err: Error) => void) | undefined;

    vi.spyOn(wishlistApi, 'search').mockImplementation((_q, signal) => {
      capturedSignal = signal;
      return new Promise((_, reject) => {
        rejectPending = reject;
      });
    });

    render(<SearchPage />);

    const [desktopSearchInput] = screen.getAllByPlaceholderText(/search books to add to wishlist/i);
    fireEvent.change(desktopSearchInput, { target: { value: 'Clean Code' } });
    fireEvent.submit(desktopSearchInput.closest('form')!);

    expect(await screen.findByText(/searching books for/i)).toBeInTheDocument();
    expect(capturedSignal?.aborted).toBe(false);

    // Click inline Clear (X) button inside the search bar while still loading
    const [clearBtn] = screen.getAllByRole('button', { name: /clear search/i });
    fireEvent.click(clearBtn);

    expect(capturedSignal?.aborted).toBe(true);
    expect(useBookSearchStore.getState().isSearching).toBe(false);
    expect(screen.queryByText(/searching books for/i)).not.toBeInTheDocument();
    expect((desktopSearchInput as HTMLInputElement).value).toBe('');

    // Simulate late AbortError rejection from fetch — should not show an error alert
    const abortErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
    rejectPending?.(abortErr);

    // Start a second search, then clear text manually via Backspace/change to empty
    fireEvent.change(desktopSearchInput, { target: { value: 'Dune' } });
    fireEvent.submit(desktopSearchInput.closest('form')!);
    expect(await screen.findByText(/searching books for/i)).toBeInTheDocument();
    const secondSignal = capturedSignal;
    expect(secondSignal?.aborted).toBe(false);

    fireEvent.change(desktopSearchInput, { target: { value: '' } });
    expect(secondSignal?.aborted).toBe(true);
    expect(useBookSearchStore.getState().isSearching).toBe(false);
    expect(screen.queryByText(/searching books for/i)).not.toBeInTheDocument();
  });
});

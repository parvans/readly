import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookFormModal } from '@/components/BookFormModal';
import { booksApi } from '@/lib/api';

const {
  stopMock,
  trackStopMock,
  listVideoInputDevicesMock,
  cleanVideoSourceMock,
  decodeFromStreamMock,
  getUserMediaMock,
} = vi.hoisted(() => ({
  stopMock: vi.fn(),
  trackStopMock: vi.fn(),
  listVideoInputDevicesMock: vi.fn(),
  cleanVideoSourceMock: vi.fn(),
  decodeFromStreamMock: vi.fn(),
  getUserMediaMock: vi.fn(),
}));
let capturedCallback: ((result?: { getText: () => string }, err?: unknown) => void) | null = null;

vi.mock('@zxing/browser', () => ({
  BrowserCodeReader: {
    listVideoInputDevices: listVideoInputDevicesMock,
    cleanVideoSource: cleanVideoSourceMock,
  },
  BrowserMultiFormatOneDReader: class MockOneDReader {
    decodeFromStream = decodeFromStreamMock;
  },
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

const categories = [{ id: 'cat-1', name: 'System Design', bookCount: 0 }];
const shelves = [
  { id: 'shelf-1', label: 'Desk - Top', room: '', bookcase: '', shelfName: '', bookCount: 0 },
];

describe('BookFormModal ISBN Quick Add & Camera Scanner', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    stopMock.mockReset();
    trackStopMock.mockReset();
    cleanVideoSourceMock.mockReset();
    capturedCallback = null;

    const fakeStream = {
      getTracks: () => [{ stop: trackStopMock }],
      getVideoTracks: () => [{ getSettings: () => ({ deviceId: 'cam-back' }) }],
    } as unknown as MediaStream;

    getUserMediaMock.mockResolvedValue(fakeStream);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: getUserMediaMock,
      },
    });

    listVideoInputDevicesMock.mockResolvedValue([
      { deviceId: 'cam-back', label: 'Back Camera', kind: 'videoinput' },
    ]);

    decodeFromStreamMock.mockImplementation(
      async (
        _stream: MediaStream,
        _video: HTMLVideoElement,
        cb: typeof capturedCallback
      ) => {
        capturedCallback = cb;
        return { stop: stopMock };
      }
    );
  });

  it('looks up ISBN manually, auto-fills fields, and shows duplicate warning if owned', async () => {
    const lookupSpy = vi.spyOn(booksApi, 'lookupByIsbn').mockResolvedValue({
      book: {
        isbn: '9781449373320',
        title: 'Designing Data-Intensive Applications',
        author: 'Martin Kleppmann',
        totalPages: 616,
        coverImageUrl: 'https://example.com/ddia.jpg',
        source: 'google_books',
      },
      existingBook: {
        id: 'existing-1',
        title: 'Designing Data-Intensive Applications',
      },
    });

    render(
      <BookFormModal
        open={true}
        onClose={vi.fn()}
        onSaved={vi.fn()}
        categories={categories}
        shelves={shelves}
        onCategoryCreated={vi.fn()}
        onShelfCreated={vi.fn()}
      />
    );

    const isbnInput = screen.getByPlaceholderText('9781449373320') as HTMLInputElement;
    fireEvent.change(isbnInput, { target: { value: '978-1-4493-7332-0' } });
    fireEvent.click(screen.getByRole('button', { name: /lookup/i }));

    await waitFor(() => {
      expect(lookupSpy).toHaveBeenCalledWith('978-1-4493-7332-0');
    });

    expect(
      (screen.getByPlaceholderText('Designing Data-Intensive Applications') as HTMLInputElement)
        .value
    ).toBe('Designing Data-Intensive Applications');
    expect((screen.getByPlaceholderText('Martin Kleppmann') as HTMLInputElement).value).toBe(
      'Martin Kleppmann'
    );
    expect((screen.getByPlaceholderText('616') as HTMLInputElement).value).toBe('616');
    expect(screen.getByAltText('Cover preview')).toHaveAttribute(
      'src',
      'https://example.com/ddia.jpg'
    );
    expect(screen.getByText(/details filled from google books/i)).toBeInTheDocument();
    expect(screen.getByText(/you already have/i)).toBeInTheDocument();
  });

  it('scans barcode via camera once without restarting stream, stops tracks, and auto-fills form', async () => {
    const lookupSpy = vi.spyOn(booksApi, 'lookupByIsbn').mockResolvedValue({
      book: {
        isbn: '9780441172719',
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 412,
        coverImageUrl: 'https://example.com/dune.jpg',
        source: 'merged',
      },
      existingBook: null,
    });

    render(
      <BookFormModal
        open={true}
        startInScanMode={true}
        onClose={vi.fn()}
        onSaved={vi.fn()}
        categories={categories}
        shelves={shelves}
        onCategoryCreated={vi.fn()}
        onShelfCreated={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(decodeFromStreamMock).toHaveBeenCalledTimes(1);
    });
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);

    capturedCallback?.({ getText: () => '9780441172719' });

    await waitFor(() => {
      expect(stopMock).toHaveBeenCalled();
      expect(trackStopMock).toHaveBeenCalled();
      expect(lookupSpy).toHaveBeenCalledWith('9780441172719');
    });

    expect(
      (screen.getByPlaceholderText('Designing Data-Intensive Applications') as HTMLInputElement)
        .value
    ).toBe('Dune');
    expect((screen.getByPlaceholderText('Martin Kleppmann') as HTMLInputElement).value).toBe(
      'Frank Herbert'
    );
    expect(screen.getByText(/google books & open library/i)).toBeInTheDocument();
  });

  it('handles camera permission denial cleanly without blocking manual entry', async () => {
    getUserMediaMock.mockRejectedValue(new Error('Permission denied'));

    render(
      <BookFormModal
        open={true}
        startInScanMode={true}
        onClose={vi.fn()}
        onSaved={vi.fn()}
        categories={categories}
        shelves={shelves}
        onCategoryCreated={vi.fn()}
        onShelfCreated={vi.fn()}
      />
    );

    expect(await screen.findByText(/camera permission was denied/i)).toBeInTheDocument();
  });
});

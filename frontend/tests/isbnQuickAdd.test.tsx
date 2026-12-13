import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookFormModal } from '@/components/BookFormModal';
import { booksApi } from '@/lib/api';
import {
  createIsbnOneDReader,
  decodeBarcodeTextFromGrayscale,
  extractIsbnCandidate,
  flipGrayscaleHorizontal,
  rotateGrayscale90,
} from '@/lib/barcodeScanner';

const {
  trackStopMock,
  listVideoInputDevicesMock,
  cleanVideoSourceMock,
  getUserMediaMock,
} = vi.hoisted(() => ({
  trackStopMock: vi.fn(),
  listVideoInputDevicesMock: vi.fn(),
  cleanVideoSourceMock: vi.fn(),
  getUserMediaMock: vi.fn(),
}));

vi.mock('@zxing/browser', () => ({
  BrowserCodeReader: {
    listVideoInputDevices: listVideoInputDevicesMock,
    cleanVideoSource: cleanVideoSourceMock,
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

/** Render a real 95-module EAN-13 barcode onto a padded grayscale image buffer for decoder tests. */
function renderSyntheticEan13Grayscale(isbn13: string): {
  gray: Uint8ClampedArray;
  width: number;
  height: number;
} {
  const L_CODES = [
    '0001101',
    '0011001',
    '0010011',
    '0111101',
    '0100011',
    '0110001',
    '0101111',
    '0111011',
    '0110111',
    '0001011',
  ];
  const FIRST_PARITY = [
    'LLLLLL',
    'LLGLGG',
    'LLGGLG',
    'LLGGGL',
    'LGLLGG',
    'LGGLLG',
    'LGGGLL',
    'LGLGLG',
    'LGLGGL',
    'LGGLGL',
  ];
  const rCode = (digit: number) =>
    L_CODES[digit]
      .split('')
      .map((bit) => (bit === '1' ? '0' : '1'))
      .join('');
  const gCode = (digit: number) => rCode(digit).split('').reverse().join('');

  const first = Number(isbn13[0]);
  const parity = FIRST_PARITY[first];
  let bits = '101';
  for (let i = 0; i < 6; i++) {
    const digit = Number(isbn13[i + 1]);
    bits += parity[i] === 'L' ? L_CODES[digit] : gCode(digit);
  }
  bits += '01010';
  for (let i = 0; i < 6; i++) {
    const digit = Number(isbn13[i + 7]);
    bits += rCode(digit);
  }
  bits += '101';

  const moduleWidth = 3;
  const quietModules = 10;
  const totalModules = bits.length + quietModules * 2;
  const width = totalModules * moduleWidth;
  const height = 100;
  const gray = new Uint8ClampedArray(width * height).fill(255);

  for (let y = 15; y < 85; y++) {
    for (let m = 0; m < bits.length; m++) {
      if (bits[m] !== '1') continue;
      const startX = (quietModules + m) * moduleWidth;
      for (let dx = 0; dx < moduleWidth; dx++) {
        gray[y * width + startX + dx] = 0;
      }
    }
  }

  return { gray, width, height };
}

const categories = [{ id: 'cat-1', name: 'System Design', bookCount: 0 }];
const shelves = [
  { id: 'shelf-1', label: 'Desk - Top', room: '', bookcase: '', shelfName: '', bookCount: 0 },
];

describe('barcodeScanner decoding pipeline', () => {
  it('decodes real EAN-13 ISBN barcodes upright, rotated 90 degrees, and mirrored', () => {
    const isbn = '9780441172719';
    const { gray, width, height } = renderSyntheticEan13Grayscale(isbn);
    const { reader, hints } = createIsbnOneDReader();

    // Upright horizontal decode
    expect(decodeBarcodeTextFromGrayscale(gray, width, height, reader, hints)).toBe(isbn);

    // Vertical barcode (rotated 90 degrees clockwise)
    const rotated = rotateGrayscale90(gray, width, height);
    expect(
      decodeBarcodeTextFromGrayscale(rotated, height, width, reader, hints, {
        tryRotate90: true,
      })
    ).toBe(isbn);

    // Horizontally mirrored webcam frame
    const mirrored = flipGrayscaleHorizontal(gray, width, height);
    expect(
      decodeBarcodeTextFromGrayscale(mirrored, width, height, reader, hints, {
        tryMirrored: true,
      })
    ).toBe(isbn);
  });

  it('extracts ISBN-13 cleanly even when accompanied by a 5-digit price extension', () => {
    expect(extractIsbnCandidate('978-0-441-17271-9')).toBe('9780441172719');
    expect(extractIsbnCandidate('978044117271952999')).toBe('9780441172719');
    expect(extractIsbnCandidate('0123456789')).toBe('0123456789');
    expect(extractIsbnCandidate('12345')).toBeNull();
  });
});

describe('BookFormModal ISBN Quick Add & Camera Scanner', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    trackStopMock.mockReset();
    cleanVideoSourceMock.mockReset();

    const fakeStream = {
      getTracks: () => [{ stop: trackStopMock }],
      getVideoTracks: () => [
        {
          getSettings: () => ({ deviceId: 'cam-back' }),
          getCapabilities: () => ({ focusMode: ['continuous'], torch: false }),
          applyConstraints: vi.fn().mockResolvedValue(undefined),
        },
      ],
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

    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'readyState', {
      configurable: true,
      get: () => 4,
    });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', {
      configurable: true,
      get: () => 1280,
    });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', {
      configurable: true,
      get: () => 720,
    });

    // Clear any leftover BarcodeDetector between tests
    delete (globalThis as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;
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

  it('scans barcode via camera once, stops tracks, and auto-fills form', async () => {
    const detectMock = vi.fn().mockResolvedValue([{ rawValue: '9780441172719' }]);
    class MockBarcodeDetector {
      static async getSupportedFormats() {
        return ['ean_13', 'ean_8', 'upc_a'];
      }
      detect = detectMock;
    }
    (globalThis as unknown as { BarcodeDetector: unknown }).BarcodeDetector = MockBarcodeDetector;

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

    await waitFor(
      () => {
        expect(detectMock).toHaveBeenCalled();
        expect(trackStopMock).toHaveBeenCalled();
        expect(lookupSpy).toHaveBeenCalledWith('9780441172719');
      },
      { timeout: 2000 }
    );

    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByPlaceholderText('Designing Data-Intensive Applications') as HTMLInputElement)
        .value
    ).toBe('Dune');
    expect((screen.getByPlaceholderText('Martin Kleppmann') as HTMLInputElement).value).toBe(
      'Frank Herbert'
    );
    expect(screen.getByText(/google books & gemini ai/i)).toBeInTheDocument();
  });

  it('displays Gemini AI notice when lookup is fulfilled solely by LLM', async () => {
    vi.spyOn(booksApi, 'lookupByIsbn').mockResolvedValue({
      book: {
        isbn: '9780141036144',
        title: '1984',
        author: 'George Orwell',
        totalPages: null,
        coverImageUrl: '',
        source: 'llm',
      },
      existingBook: null,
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
    fireEvent.change(isbnInput, { target: { value: '9780141036144' } });
    fireEvent.click(screen.getByRole('button', { name: /lookup/i }));

    expect(await screen.findByText(/details filled from gemini ai/i)).toBeInTheDocument();
    expect(screen.getByText(/total pages was not listed/i)).toBeInTheDocument();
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

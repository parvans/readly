import { env } from '../config/env.js';
import { AppError } from './errors.js';

export interface IsbnLookupResult {
  isbn: string;
  title: string;
  author: string;
  totalPages: number | null;
  coverImageUrl: string;
  source: 'google_books' | 'open_library' | 'merged';
}

interface PartialBookData {
  title: string;
  author: string;
  totalPages: number | null;
  coverImageUrl: string;
}

export function normalizeIsbn(raw: string): string {
  return raw.replace(/[-\s]/g, '').toUpperCase();
}

export function isValidIsbn(isbn: string): boolean {
  if (/^[0-9]{9}[0-9X]$/.test(isbn)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const char = isbn[i];
      const digit = char === 'X' ? 10 : Number(char);
      sum += digit * (10 - i);
    }
    return sum % 11 === 0;
  }

  if (/^[0-9]{13}$/.test(isbn)) {
    let sum = 0;
    for (let i = 0; i < 13; i++) {
      const digit = Number(isbn[i]);
      sum += digit * (i % 2 === 0 ? 1 : 3);
    }
    return sum % 10 === 0;
  }

  return false;
}

function upgradeHttps(url: string | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('http://')) {
    return `https://${trimmed.slice('http://'.length)}`;
  }
  return trimmed.startsWith('https://') ? trimmed : '';
}

function formatTitle(title?: string, subtitle?: string): string {
  const base = (title ?? '').trim();
  const sub = (subtitle ?? '').trim();
  if (!base) return '';
  if (!sub || base.toLowerCase().includes(sub.toLowerCase())) {
    return base.slice(0, 200);
  }
  return `${base}: ${sub}`.slice(0, 200);
}

async function fetchFromGoogleBooks(
  isbn: string
): Promise<{ data: PartialBookData | null; failed: boolean }> {
  try {
    const params = new URLSearchParams({ q: `isbn:${isbn}` });
    if (env.googleBooksApiKey) {
      params.set('key', env.googleBooksApiKey);
    }
    const res = await fetch(`https://www.googleapis.com/books/v1/volumes?${params.toString()}`, {
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return { data: null, failed: true };
    }

    const body = (await res.json()) as {
      items?: Array<{
        volumeInfo?: {
          title?: string;
          subtitle?: string;
          authors?: string[];
          pageCount?: number;
          imageLinks?: { thumbnail?: string; smallThumbnail?: string };
        };
      }>;
    };

    const info = body.items?.[0]?.volumeInfo;
    if (!info || !info.title) {
      return { data: null, failed: false };
    }

    return {
      data: {
        title: formatTitle(info.title, info.subtitle),
        author: (info.authors ?? []).filter(Boolean).join(', ').slice(0, 200),
        totalPages:
          typeof info.pageCount === 'number' &&
          Number.isInteger(info.pageCount) &&
          info.pageCount > 0
            ? info.pageCount
            : null,
        coverImageUrl: upgradeHttps(
          info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail
        ),
      },
      failed: false,
    };
  } catch {
    return { data: null, failed: true };
  }
}

async function fetchFromOpenLibrary(
  isbn: string
): Promise<{ data: PartialBookData | null; failed: boolean }> {
  try {
    const params = new URLSearchParams({
      bibkeys: `ISBN:${isbn}`,
      jscmd: 'data',
      format: 'json',
    });
    const res = await fetch(`https://openlibrary.org/api/books?${params.toString()}`, {
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return { data: null, failed: true };
    }

    const body = (await res.json()) as Record<
      string,
      {
        title?: string;
        subtitle?: string;
        authors?: Array<{ name?: string }>;
        number_of_pages?: number;
        cover?: { large?: string; medium?: string; small?: string };
      }
    >;

    const entry = body[`ISBN:${isbn}`];
    if (!entry || !entry.title) {
      return { data: null, failed: false };
    }

    return {
      data: {
        title: formatTitle(entry.title, entry.subtitle),
        author: (entry.authors ?? [])
          .map((a) => (a.name ?? '').trim())
          .filter(Boolean)
          .join(', ')
          .slice(0, 200),
        totalPages:
          typeof entry.number_of_pages === 'number' &&
          Number.isInteger(entry.number_of_pages) &&
          entry.number_of_pages > 0
            ? entry.number_of_pages
            : null,
        coverImageUrl: upgradeHttps(
          entry.cover?.large ?? entry.cover?.medium ?? entry.cover?.small
        ),
      },
      failed: false,
    };
  } catch {
    return { data: null, failed: true };
  }
}

export async function lookupBookMetadataByIsbn(rawIsbn: string): Promise<IsbnLookupResult> {
  const isbn = normalizeIsbn(rawIsbn);
  const google = await fetchFromGoogleBooks(isbn);

  const googleComplete = Boolean(
    google.data &&
      google.data.title &&
      google.data.author &&
      google.data.totalPages &&
      google.data.coverImageUrl
  );

  if (googleComplete && google.data) {
    return {
      isbn,
      ...google.data,
      source: 'google_books',
    };
  }

  const openLibrary = await fetchFromOpenLibrary(isbn);

  if (!google.data && !openLibrary.data) {
    if (google.failed && openLibrary.failed) {
      throw new AppError(
        502,
        'LOOKUP_FAILED',
        'External book lookup services are currently unavailable. Please enter details manually.'
      );
    }
    throw new AppError(
      404,
      'ISBN_NOT_FOUND',
      `No book found for ISBN ${isbn}. You can still enter the details manually.`
    );
  }

  if (google.data && !openLibrary.data) {
    return {
      isbn,
      ...google.data,
      source: 'google_books',
    };
  }

  if (!google.data && openLibrary.data) {
    return {
      isbn,
      ...openLibrary.data,
      source: 'open_library',
    };
  }

  const g = google.data!;
  const o = openLibrary.data!;
  const usedOpenLibrary =
    (!g.title && Boolean(o.title)) ||
    (!g.author && Boolean(o.author)) ||
    (!g.totalPages && Boolean(o.totalPages)) ||
    (!g.coverImageUrl && Boolean(o.coverImageUrl));

  return {
    isbn,
    title: g.title || o.title,
    author: g.author || o.author,
    totalPages: g.totalPages ?? o.totalPages,
    coverImageUrl: g.coverImageUrl || o.coverImageUrl,
    source: usedOpenLibrary ? 'merged' : 'google_books',
  };
}

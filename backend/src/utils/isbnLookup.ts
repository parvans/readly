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

const EXTERNAL_TIMEOUT_MS = 8000;
const EXTERNAL_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'Readly/1.0 (Personal Library Manager)',
};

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

/** Convert between 978-prefixed ISBN-13 and ISBN-10 when an equivalent exists. */
export function getAlternateIsbn(isbn: string): string | null {
  if (/^978[0-9]{10}$/.test(isbn)) {
    const core = isbn.slice(3, 12);
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      sum += Number(core[i]) * (10 - i);
    }
    const rem = (11 - (sum % 11)) % 11;
    const check = rem === 10 ? 'X' : String(rem);
    return `${core}${check}`;
  }

  if (/^[0-9]{9}[0-9X]$/.test(isbn)) {
    const base12 = `978${isbn.slice(0, 9)}`;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += Number(base12[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (sum % 10)) % 10;
    return `${base12}${check}`;
  }

  return null;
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

function parsePositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  return null;
}

function parsePaginationPages(pagination?: string): number | null {
  if (!pagination) return null;
  const match = pagination.match(/(\d{1,5})\s*(?:p\.|pp\.|pages?)\b/i);
  if (!match) return null;
  const pages = Number(match[1]);
  return Number.isInteger(pages) && pages > 0 ? pages : null;
}

function hasCompleteBookData(data: PartialBookData | null): boolean {
  return Boolean(data && data.title && data.author && data.totalPages && data.coverImageUrl);
}

function mergePartialData(
  primary: PartialBookData | null,
  secondary: PartialBookData | null
): PartialBookData | null {
  if (!primary) return secondary;
  if (!secondary) return primary;
  return {
    title: primary.title || secondary.title,
    author: primary.author || secondary.author,
    totalPages: primary.totalPages ?? secondary.totalPages,
    coverImageUrl: primary.coverImageUrl || secondary.coverImageUrl,
  };
}

interface GoogleVolumeItem {
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    pageCount?: number;
    industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
    imageLinks?: {
      extraLarge?: string;
      large?: string;
      medium?: string;
      small?: string;
      thumbnail?: string;
      smallThumbnail?: string;
    };
  };
}

function pickGoogleCover(
  imageLinks?: NonNullable<GoogleVolumeItem['volumeInfo']>['imageLinks']
): string {
  if (!imageLinks) return '';
  return upgradeHttps(
    imageLinks.extraLarge ??
      imageLinks.large ??
      imageLinks.medium ??
      imageLinks.small ??
      imageLinks.thumbnail ??
      imageLinks.smallThumbnail
  );
}

async function fetchFromGoogleBooks(
  isbn: string,
  altIsbn: string | null
): Promise<{ data: PartialBookData | null; failed: boolean }> {
  try {
    const params = new URLSearchParams({ q: `isbn:${isbn}` });
    if (env.googleBooksApiKey) {
      params.set('key', env.googleBooksApiKey);
    }
    const res = await fetch(`https://www.googleapis.com/books/v1/volumes?${params.toString()}`, {
      headers: EXTERNAL_HEADERS,
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });

    if (!res.ok) {
      return { data: null, failed: true };
    }

    const body = (await res.json()) as { items?: GoogleVolumeItem[] };
    const items = (body.items ?? []).filter((item) => Boolean(item.volumeInfo?.title));
    if (items.length === 0) {
      return { data: null, failed: false };
    }

    // Prioritize items explicitly matching either ISBN-13 or ISBN-10
    const targetSet = new Set([isbn, ...(altIsbn ? [altIsbn] : [])]);
    const sortedItems = [...items].sort((a, b) => {
      const aMatch = (a.volumeInfo?.industryIdentifiers ?? []).some((id) =>
        targetSet.has(normalizeIsbn(id.identifier ?? ''))
      );
      const bMatch = (b.volumeInfo?.industryIdentifiers ?? []).some((id) =>
        targetSet.has(normalizeIsbn(id.identifier ?? ''))
      );
      return Number(bMatch) - Number(aMatch);
    });

    let merged: PartialBookData | null = null;
    for (const item of sortedItems) {
      const info = item.volumeInfo;
      if (!info?.title) continue;
      merged = mergePartialData(merged, {
        title: formatTitle(info.title, info.subtitle),
        author: (info.authors ?? []).filter(Boolean).join(', ').slice(0, 200),
        totalPages: parsePositiveInt(info.pageCount),
        coverImageUrl: pickGoogleCover(info.imageLinks),
      });
      if (hasCompleteBookData(merged)) break;
    }

    return {
      data: merged,
      failed: false,
    };
  } catch {
    return { data: null, failed: true };
  }
}

interface OpenLibraryBookEntry {
  title?: string;
  subtitle?: string;
  authors?: Array<{ name?: string }>;
  number_of_pages?: number;
  pagination?: string;
  cover?: { large?: string; medium?: string; small?: string };
}

async function fetchFromOpenLibraryBooksApi(
  isbn: string,
  altIsbn: string | null
): Promise<{ data: PartialBookData | null; failed: boolean }> {
  try {
    const bibkeys = altIsbn ? `ISBN:${isbn},ISBN:${altIsbn}` : `ISBN:${isbn}`;
    const params = new URLSearchParams({
      bibkeys,
      jscmd: 'data',
      format: 'json',
    });
    const res = await fetch(`https://openlibrary.org/api/books?${params.toString()}`, {
      headers: EXTERNAL_HEADERS,
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });

    if (!res.ok) {
      return { data: null, failed: true };
    }

    const body = (await res.json()) as Record<string, OpenLibraryBookEntry>;
    const entries = [body[`ISBN:${isbn}`], altIsbn ? body[`ISBN:${altIsbn}`] : undefined].filter(
      (entry): entry is OpenLibraryBookEntry => Boolean(entry && entry.title)
    );

    if (entries.length === 0) {
      return { data: null, failed: false };
    }

    let merged: PartialBookData | null = null;
    for (const entry of entries) {
      merged = mergePartialData(merged, {
        title: formatTitle(entry.title, entry.subtitle),
        author: (entry.authors ?? [])
          .map((a) => (a.name ?? '').trim())
          .filter(Boolean)
          .join(', ')
          .slice(0, 200),
        totalPages: parsePositiveInt(entry.number_of_pages) ?? parsePaginationPages(entry.pagination),
        coverImageUrl: upgradeHttps(
          entry.cover?.large ?? entry.cover?.medium ?? entry.cover?.small
        ),
      });
    }

    return {
      data: merged,
      failed: false,
    };
  } catch {
    return { data: null, failed: true };
  }
}

async function fetchFromOpenLibrarySearchApi(
  isbn: string
): Promise<{ data: PartialBookData | null; failed: boolean }> {
  try {
    const params = new URLSearchParams({
      isbn,
      fields: 'title,subtitle,author_name,number_of_pages_median,cover_i',
      limit: '3',
    });
    const res = await fetch(`https://openlibrary.org/search.json?${params.toString()}`, {
      headers: EXTERNAL_HEADERS,
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });

    if (!res.ok) {
      return { data: null, failed: true };
    }

    const body = (await res.json()) as {
      docs?: Array<{
        title?: string;
        subtitle?: string;
        author_name?: string[];
        number_of_pages_median?: number;
        cover_i?: number;
      }>;
    };

    const docs = (body.docs ?? []).filter((doc) => Boolean(doc.title));
    if (docs.length === 0) {
      return { data: null, failed: false };
    }

    let merged: PartialBookData | null = null;
    for (const doc of docs) {
      const coverId = parsePositiveInt(doc.cover_i);
      merged = mergePartialData(merged, {
        title: formatTitle(doc.title, doc.subtitle),
        author: (doc.author_name ?? []).filter(Boolean).join(', ').slice(0, 200),
        totalPages: parsePositiveInt(doc.number_of_pages_median),
        coverImageUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : '',
      });
      if (hasCompleteBookData(merged)) break;
    }

    return { data: merged, failed: false };
  } catch {
    return { data: null, failed: true };
  }
}

async function checkOpenLibraryCoverUrl(isbn: string): Promise<string> {
  try {
    const res = await fetch(`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`, {
      method: 'HEAD',
      headers: { 'User-Agent': EXTERNAL_HEADERS['User-Agent'] },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg` : '';
  } catch {
    return '';
  }
}

export async function lookupBookMetadataByIsbn(rawIsbn: string): Promise<IsbnLookupResult> {
  const isbn = normalizeIsbn(rawIsbn);
  const altIsbn = getAlternateIsbn(isbn);

  const google = await fetchFromGoogleBooks(isbn, altIsbn);
  if (hasCompleteBookData(google.data) && google.data) {
    return {
      isbn,
      ...google.data,
      source: 'google_books',
    };
  }
  console.log(google)

  const olBooks = await fetchFromOpenLibraryBooksApi(isbn, altIsbn);
  let openLibraryData = olBooks.data;
  let openLibraryFailed = olBooks.failed;
  console.log(olBooks)

  const afterBooks = mergePartialData(google.data, openLibraryData);
  if (!hasCompleteBookData(afterBooks)) {
    const olSearch = await fetchFromOpenLibrarySearchApi(isbn);
    openLibraryData = mergePartialData(openLibraryData, olSearch.data);
    openLibraryFailed = openLibraryFailed && olSearch.failed;

    const afterSearch = mergePartialData(google.data, openLibraryData);
    if (afterSearch && !afterSearch.coverImageUrl) {
      const verifiedCover = await checkOpenLibraryCoverUrl(isbn);
      if (verifiedCover) {
        openLibraryData = mergePartialData(openLibraryData, {
          title: '',
          author: '',
          totalPages: null,
          coverImageUrl: verifiedCover,
        });
      }
    }
  }

  if (!google.data && !openLibraryData) {
    if (google.failed && openLibraryFailed) {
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

  if (google.data && !openLibraryData) {
    return {
      isbn,
      ...google.data,
      source: 'google_books',
    };
  }

  if (!google.data && openLibraryData) {
    return {
      isbn,
      ...openLibraryData,
      source: 'open_library',
    };
  }

  const g = google.data!;
  const o = openLibraryData!;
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

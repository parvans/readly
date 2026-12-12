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

const TITLE_STOPWORDS = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'to', 'for', 'on', 'with']);

function tokenizeTitle(title: string): string[] {
  const words = title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const meaningful = words.filter((w) => !TITLE_STOPWORDS.has(w));
  return meaningful.length > 0 ? meaningful : words;
}

/** Check whether two titles likely refer to the same book (handles subtitles/edition suffixes). */
export function titlesAreCompatible(titleA: string, titleB: string): boolean {
  if (!titleA.trim() || !titleB.trim()) return true;
  const tokensA = tokenizeTitle(titleA);
  const tokensB = tokenizeTitle(titleB);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  const setB = new Set(tokensB);
  const shared = tokensA.filter((t) => setB.has(t)).length;
  const minLen = Math.min(tokensA.length, tokensB.length);
  return shared / minLen >= 0.5;
}

/** Check whether two non-empty author strings overlap meaningfully. */
export function authorsAreCompatible(authorA: string, authorB: string): boolean {
  if (!authorA.trim() || !authorB.trim()) return true;
  const tokensA = tokenizeTitle(authorA).filter((t) => t.length >= 2);
  const tokensB = tokenizeTitle(authorB).filter((t) => t.length >= 2);
  if (tokensA.length === 0 || tokensB.length === 0) return true;

  const setB = new Set(tokensB);
  if (tokensA.some((t) => setB.has(t))) return true;

  const compactA = tokensA.join('');
  const compactB = tokensB.join('');
  return compactA.includes(compactB) || compactB.includes(compactA);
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

    const targetSet = new Set([isbn, ...(altIsbn ? [altIsbn] : [])]);
    const itemMatchesIsbn = (item: GoogleVolumeItem) =>
      (item.volumeInfo?.industryIdentifiers ?? []).some((id) =>
        targetSet.has(normalizeIsbn(id.identifier ?? ''))
      );

    const exactMatches = items.filter(itemMatchesIsbn);
    const candidates = exactMatches.length > 0 ? exactMatches : items;

    let merged: PartialBookData | null = null;
    for (const item of candidates) {
      const info = item.volumeInfo;
      if (!info?.title) continue;
      const itemTitle = formatTitle(info.title, info.subtitle);
      if (merged && !itemMatchesIsbn(item) && !titlesAreCompatible(merged.title, itemTitle)) {
        continue;
      }
      merged = mergePartialData(merged, {
        title: itemTitle,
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
  altIsbn: string | null,
  expectedTitle?: string,
  expectedAuthor?: string
): Promise<{ data: PartialBookData | null; failed: boolean; mismatched: boolean }> {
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
      return { data: null, failed: true, mismatched: false };
    }

    const body = (await res.json()) as Record<string, OpenLibraryBookEntry>;
    const entries = [body[`ISBN:${isbn}`], altIsbn ? body[`ISBN:${altIsbn}`] : undefined].filter(
      (entry): entry is OpenLibraryBookEntry => Boolean(entry && entry.title)
    );

    if (entries.length === 0) {
      return { data: null, failed: false, mismatched: false };
    }

    let merged: PartialBookData | null = null;
    let mismatched = false;
    for (const entry of entries) {
      const entryTitle = formatTitle(entry.title, entry.subtitle);
      const entryAuthor = (entry.authors ?? [])
        .map((a) => (a.name ?? '').trim())
        .filter(Boolean)
        .join(', ')
        .slice(0, 200);
      if (
        (expectedTitle && !titlesAreCompatible(expectedTitle, entryTitle)) ||
        (expectedAuthor && entryAuthor && !authorsAreCompatible(expectedAuthor, entryAuthor))
      ) {
        mismatched = true;
        continue;
      }
      merged = mergePartialData(merged, {
        title: entryTitle,
        author: entryAuthor,
        totalPages: parsePositiveInt(entry.number_of_pages) ?? parsePaginationPages(entry.pagination),
        coverImageUrl: upgradeHttps(
          entry.cover?.large ?? entry.cover?.medium ?? entry.cover?.small
        ),
      });
    }

    return {
      data: merged,
      failed: false,
      mismatched: Boolean(mismatched && !merged),
    };
  } catch {
    return { data: null, failed: true, mismatched: false };
  }
}

async function fetchFromOpenLibraryEditionApi(
  isbn: string,
  expectedTitle?: string
): Promise<{ data: PartialBookData | null; failed: boolean; mismatched: boolean }> {
  try {
    const res = await fetch(`https://openlibrary.org/isbn/${isbn}.json`, {
      headers: EXTERNAL_HEADERS,
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });

    if (res.status === 404) {
      return { data: null, failed: false, mismatched: false };
    }
    if (!res.ok) {
      return { data: null, failed: true, mismatched: false };
    }

    const edition = (await res.json()) as {
      title?: string;
      subtitle?: string;
      number_of_pages?: number;
      pagination?: string;
      covers?: number[];
    };

    const editionTitle = formatTitle(edition.title, edition.subtitle);
    if (!editionTitle) {
      return { data: null, failed: false, mismatched: false };
    }
    if (expectedTitle && !titlesAreCompatible(expectedTitle, editionTitle)) {
      return { data: null, failed: false, mismatched: true };
    }

    const coverId = (edition.covers ?? []).find((id) => Number.isInteger(id) && id > 0);
    return {
      data: {
        title: editionTitle,
        author: '',
        totalPages:
          parsePositiveInt(edition.number_of_pages) ?? parsePaginationPages(edition.pagination),
        coverImageUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : '',
      },
      failed: false,
      mismatched: false,
    };
  } catch {
    return { data: null, failed: true, mismatched: false };
  }
}

async function fetchFromOpenLibrarySearchApi(
  isbn: string,
  altIsbn: string | null,
  expectedTitle?: string,
  expectedAuthor?: string
): Promise<{ data: PartialBookData | null; failed: boolean }> {
  try {
    const params = new URLSearchParams({
      isbn,
      fields: 'title,subtitle,author_name,number_of_pages_median,isbn',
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
        isbn?: string[];
      }>;
    };

    const targetIsbns = new Set([isbn, ...(altIsbn ? [altIsbn] : [])]);
    const docs = (body.docs ?? []).filter((doc) => {
      if (!doc.title) return false;
      const docIsbns = (doc.isbn ?? []).map(normalizeIsbn);
      if (!docIsbns.some((code) => targetIsbns.has(code))) {
        return false;
      }
      const docTitle = formatTitle(doc.title, doc.subtitle);
      if (expectedTitle && !titlesAreCompatible(expectedTitle, docTitle)) {
        return false;
      }
      const docAuthor = (doc.author_name ?? []).filter(Boolean).join(', ').slice(0, 200);
      if (expectedAuthor && docAuthor && !authorsAreCompatible(expectedAuthor, docAuthor)) {
        return false;
      }
      return true;
    });

    if (docs.length === 0) {
      return { data: null, failed: false };
    }

    let merged: PartialBookData | null = null;
    for (const doc of docs) {
      merged = mergePartialData(merged, {
        title: formatTitle(doc.title, doc.subtitle),
        author: (doc.author_name ?? []).filter(Boolean).join(', ').slice(0, 200),
        totalPages: parsePositiveInt(doc.number_of_pages_median),
        // Do not take work-level cover_i from search.json because it can belong to a different edition/book
        coverImageUrl: '',
      });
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

  const expectedTitle = google.data?.title || undefined;
  const expectedAuthor = google.data?.author || undefined;

  const olBooks = await fetchFromOpenLibraryBooksApi(isbn, altIsbn, expectedTitle, expectedAuthor);
  let openLibraryData = olBooks.data;
  let openLibraryFailed = olBooks.failed;
  let openLibraryMismatched = olBooks.mismatched;

  const afterBooks = mergePartialData(google.data, openLibraryData);
  if (!hasCompleteBookData(afterBooks)) {
    const knownTitle = afterBooks?.title || expectedTitle;
    const knownAuthor = afterBooks?.author || expectedAuthor;

    const olEdition = await fetchFromOpenLibraryEditionApi(isbn, knownTitle);
    openLibraryData = mergePartialData(openLibraryData, olEdition.data);
    openLibraryFailed = openLibraryFailed && olEdition.failed;
    openLibraryMismatched = openLibraryMismatched || olEdition.mismatched;

    const afterEdition = mergePartialData(google.data, openLibraryData);
    if (!hasCompleteBookData(afterEdition)) {
      const olSearch = await fetchFromOpenLibrarySearchApi(
        isbn,
        altIsbn,
        afterEdition?.title || knownTitle,
        afterEdition?.author || knownAuthor
      );
      openLibraryData = mergePartialData(openLibraryData, olSearch.data);
      openLibraryFailed = openLibraryFailed && olSearch.failed;

      const afterSearch = mergePartialData(google.data, openLibraryData);
      if (!openLibraryMismatched && afterSearch && !afterSearch.coverImageUrl) {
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

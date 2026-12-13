import { env } from '../config/env.js';
import { geminiBookSchema } from '../schemas/books.schema.js';
import { AppError } from './errors.js';

export interface IsbnLookupResult {
  isbn: string;
  title: string;
  author: string;
  totalPages: number | null;
  coverImageUrl: string;
  source: 'google_books' | 'llm' | 'merged';
}

interface PartialBookData {
  title: string;
  author: string;
  totalPages: number | null;
  coverImageUrl: string;
}

const EXTERNAL_TIMEOUT_MS = 8000;
const LLM_TIMEOUT_MS = 15000;
const COVER_CHECK_TIMEOUT_MS = 4000;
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

/** Helper to parse a positive integer from a number or string, with reasonable bounds. */
function parsePositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 50000) {
    return value;
  }
  if (typeof value === 'string' && /^\d{1,5}$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isInteger(parsed) && parsed > 0 && parsed <= 50000 ? parsed : null;
  }
  return null;
}


const TITLE_STOPWORDS = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'to', 'for', 'on', 'with']);

/** 
 * Tokenize a title into significant words (lowercase, no punctuation, stop words removed). 
 * For example, "The Hitchhiker's Guide to the Galaxy" becomes ["hitchhiker", "guide", "galaxy"].
 * */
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


function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local')
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4Match) return false;
  const [, a, b] = ipv4Match.map(Number);
  return (
    a === 127 ||
    a === 10 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 169 && b === 254)
  );
}

/** Verify an LLM-suggested cover URL resolves to an actual HTTPS image before returning it. */
export async function verifyCoverImageUrl(rawUrl: string): Promise<string> {
  const httpsUrl = upgradeHttps(rawUrl);
  if (!httpsUrl) return '';

  try {
    const parsed = new URL(httpsUrl);
    if (parsed.protocol !== 'https:' || isPrivateOrLocalHostname(parsed.hostname)) {
      return '';
    }
  } catch {
    return '';
  }

  const headers = { 'User-Agent': EXTERNAL_HEADERS['User-Agent'] };
  const isImageResponse = (res: Response): boolean => {
    if (!res.ok) return false;
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    return contentType.startsWith('image/');
  };

  try {
    let res = await fetch(httpsUrl, {
      method: 'HEAD',
      headers,
      signal: AbortSignal.timeout(COVER_CHECK_TIMEOUT_MS),
    });

    if (res.status === 405 || res.status === 403) {
      res = await fetch(httpsUrl, {
        method: 'GET',
        headers: { ...headers, Range: 'bytes=0-0' },
        signal: AbortSignal.timeout(COVER_CHECK_TIMEOUT_MS),
      });
      res.body?.cancel().catch(() => {});
    }

    return isImageResponse(res) ? httpsUrl : '';
  } catch {
    return '';
  }
}

function extractJsonObject(rawText: string): string | null {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) {
    return null;
  }
  return stripped.slice(start, end + 1);
}

function buildGeminiIsbnPrompt(
  isbn: string,
  altIsbn: string | null,
  expectedTitle?: string,
  expectedAuthor?: string
): string {
  const lines = [
    `Look up the exact book edition for ISBN ${isbn}${altIsbn ? ` (equivalent ISBN: ${altIsbn})` : ''} using Google Search.`,
  ];
  if (expectedTitle || expectedAuthor) {
    lines.push(
      `Known partial details to match against: title="${expectedTitle ?? ''}", author="${expectedAuthor ?? ''}".`
    );
  }
  lines.push(
    'Return ONLY a raw JSON object (no markdown fences, no explanation) with this exact shape:',
    '{"found": boolean, "title": string, "author": string, "totalPages": number | null, "coverImageUrl": string}',
    'Rules:',
    '- Set "found" to false and leave strings empty / totalPages null if no matching book exists for this ISBN.',
    '- Do NOT guess or invent totalPages or coverImageUrl; use null for unknown totalPages and "" for unknown coverImageUrl.',
    '- "coverImageUrl" must be a direct HTTPS image file URL (not an HTML store or product page).'
  );
  return lines.join('\n');
}

async function fetchFromGeminiLlm(
  isbn: string,
  altIsbn: string | null,
  expectedTitle: string | undefined,
  expectedAuthor: string | undefined,
  options: { needCover: boolean }
): Promise<{ data: PartialBookData | null; failed: boolean }> {
  if (!env.geminiApiKey) {
    return { data: null, failed: false };
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.geminiModel
    )}:generateContent`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-goog-api-key': env.geminiApiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: buildGeminiIsbnPrompt(isbn, altIsbn, expectedTitle, expectedAuthor) }],
          },
        ],
        tools: [{ google_search: {} }],
        generationConfig: {
          temperature: 0.1,
        },
      }),
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    });

    if (!res.ok) {
      return { data: null, failed: true };
    }

    const body = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const rawText = (body.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? '')
      .join('\n')
      .trim();

    const jsonText = extractJsonObject(rawText);
    if (!jsonText) {
      return { data: null, failed: true };
    }

    const parsedJson = geminiBookSchema.safeParse(JSON.parse(jsonText));
    if (!parsedJson.success) {
      return { data: null, failed: true };
    }

    const book = parsedJson.data;
    if (!book.found) {
      return { data: null, failed: false };
    }

    const title = (book.title ?? '').trim().slice(0, 200);
    const author = (book.author ?? '').trim().slice(0, 200);
    const totalPages = parsePositiveInt(book.totalPages);
    const rawCover = (book.coverImageUrl ?? '').trim();

    if (!title && !author && !totalPages && !rawCover) {
      return { data: null, failed: false };
    }

    if (
      (expectedTitle && title && !titlesAreCompatible(expectedTitle, title)) ||
      (expectedAuthor && author && !authorsAreCompatible(expectedAuthor, author))
    ) {
      return { data: null, failed: false };
    }

    const coverImageUrl = options.needCover && rawCover ? await verifyCoverImageUrl(rawCover) : '';

    return {
      data: {
        title,
        author,
        totalPages,
        coverImageUrl,
      },
      failed: false,
    };
  } catch {
    return { data: null, failed: true };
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

  const llm = await fetchFromGeminiLlm(isbn, altIsbn, expectedTitle, expectedAuthor, {
    needCover: !google.data?.coverImageUrl,
  });

  if (!google.data && !llm.data) {
    if (google.failed && (!env.geminiApiKey || llm.failed)) {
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

  if (google.data && !llm.data) {
    return {
      isbn,
      ...google.data,
      source: 'google_books',
    };
  }

  if (!google.data && llm.data) {
    return {
      isbn,
      ...llm.data,
      source: 'llm',
    };
  }

  const g = google.data!;
  const l = llm.data!;
  const usedLlm =
    (!g.title && Boolean(l.title)) ||
    (!g.author && Boolean(l.author)) ||
    (!g.totalPages && Boolean(l.totalPages)) ||
    (!g.coverImageUrl && Boolean(l.coverImageUrl));

  return {
    isbn,
    title: g.title || l.title,
    author: g.author || l.author,
    totalPages: g.totalPages ?? l.totalPages,
    coverImageUrl: g.coverImageUrl || l.coverImageUrl,
    source: usedLlm ? 'merged' : 'google_books',
  };
}

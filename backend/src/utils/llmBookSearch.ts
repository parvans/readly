import { createGoogleGenerativeAI, google } from '@ai-sdk/google';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from './errors.js';
import { isValidIsbn, normalizeIsbn } from './isbnLookup.js';

export interface LlmBookCandidate {
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  publicationYear: number | null;
  coverImageUrl: string;
  summary: string;
}

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 100;
const llmSearchCache = new Map<string, { expiresAt: number; results: LlmBookCandidate[] }>();

export function clearLlmBookSearchCache(): void {
  llmSearchCache.clear();
}

const llmBookSearchOutputSchema = z.object({
  books: z
    .array(
      z.object({
        title: z.string().describe('Full published book title'),
        author: z.string().describe('Primary author name(s)'),
        isbn: z
          .string()
          .describe('13-digit or 10-digit ISBN if known with high confidence, otherwise empty string'),
        totalPages: z
          .number()
          .int()
          .describe('Typical print edition page count (positive integer, e.g. 320)'),
        publicationYear: z
          .number()
          .int()
          .nullable()
          .describe('Original or notable edition publication year, or null if uncertain'),
        coverImageUrl: z
          .string()
          .describe(
            'Direct public https:// URL for the official book cover image (for example https://covers.openlibrary.org/b/isbn/<ISBN>-L.jpg when a verified ISBN is known, or another direct cover image URL), or empty string "" if unavailable'
          ),
        summary: z
          .string()
          .describe('Concise 1-sentence description (under 180 chars) of what the book is about'),
      })
    )
    .max(4),
});

function sanitizeCoverImageUrl(rawUrl?: string): string {
  const candidate = (rawUrl ?? '').trim();
  if (!candidate || candidate.length > 1000) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'example.com' || host.endsWith('.example.com')) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function hasGoogleAiAuth(): boolean {
  return Boolean(
    env.googleGenerativeAiApiKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
  );
}

function resolveModelId(): string {
  const stripped = (env.wishlistLlmModel || 'gemini-3-flash-preview')
    .trim()
    .replace(/^google\//i, '');
  return stripped || 'gemini-3-flash-preview';
}

function resolveWishlistModel() {
  const modelId:string = resolveModelId();
  const rawEnvKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY ?? '';
  if (env.googleGenerativeAiApiKey && env.googleGenerativeAiApiKey !== rawEnvKey) {
    const provider = createGoogleGenerativeAI({ apiKey: env.googleGenerativeAiApiKey });
    return provider(modelId);
  }
  return google(modelId);
}

interface RawLlmErrorLike {
  name?: string;
  message?: string;
  statusCode?: number;
  responseBody?: unknown;
  lastError?: unknown;
  cause?: unknown;
}

function sanitizeProviderDetail(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, 'AIza[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

function extractResponseSummary(responseBody: unknown): string {
  if (!responseBody) return '';
  if (typeof responseBody === 'string') {
    try {
      const parsed = JSON.parse(responseBody) as {
        error?: { status?: unknown; message?: unknown };
        message?: unknown;
      };
      const parts = [parsed.error?.status, parsed.error?.message, parsed.message].filter(
        (v): v is string => typeof v === 'string' && v.trim().length > 0
      );
      if (parts.length > 0) return sanitizeProviderDetail(parts.join(': '));
    } catch {
      return sanitizeProviderDetail(responseBody);
    }
  }
  return '';
}

function mapLlmError(err: unknown): AppError {
  const top = (err ?? {}) as RawLlmErrorLike;
  const inner = (top.lastError ?? top) as RawLlmErrorLike;
  const cause = (inner.cause ?? top.cause) as RawLlmErrorLike | undefined;

  const name = inner.name ?? top.name ?? 'Error';
  const statusCode = inner.statusCode ?? top.statusCode ?? cause?.statusCode;
  const responseSummary =
    extractResponseSummary(inner.responseBody) || extractResponseSummary(top.responseBody);
  const baseMsg = inner.message || top.message || '';
  const causeMsg = typeof cause?.message === 'string' ? cause.message : '';
  const combinedMsg = [baseMsg, causeMsg, responseSummary].filter(Boolean).join(' | ');
  const modelId = resolveModelId();

  console.error('Wishlist LLM search failed:', {
    name,
    statusCode,
    message: sanitizeProviderDetail(baseMsg),
    causeMessage: causeMsg ? sanitizeProviderDetail(causeMsg) : undefined,
    responseSummary: responseSummary || undefined,
    model: modelId,
    hasGoogleApiKey: hasGoogleAiAuth(),
  });

  if (
    name === 'LoadAPIKeyError' ||
    name === 'AI_LoadAPIKeyError' ||
    statusCode === 401 ||
    /API_KEY_INVALID|API key not valid|API key is missing|invalid api key|unauthenticated/i.test(
      combinedMsg
    )
  ) {
    return new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'GOOGLE_GENERATIVE_AI_API_KEY is missing or rejected by Google Generative AI. Verify the key in your backend environment variables.'
    );
  }

  if (
    statusCode === 404 ||
    /models\/.+ is not found|model not found|not supported for generateContent/i.test(combinedMsg)
  ) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Configured Google Gemini model "${modelId}" was not found or is unsupported. Try gemini-3-flash or gemini-2.5-flash.`
    );
  }

  if (statusCode === 403 || /PERMISSION_DENIED|forbidden|billing/i.test(combinedMsg)) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Google Generative AI denied access (403): ${sanitizeProviderDetail(responseSummary || baseMsg || 'permission denied')}`
    );
  }

  if (statusCode === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(combinedMsg)) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      'Google Generative AI rate limit or quota exceeded (429). Please retry shortly.'
    );
  }

  if (statusCode === 400 || /INVALID_ARGUMENT/i.test(combinedMsg)) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Google Generative AI rejected the request (400): ${sanitizeProviderDetail(responseSummary || baseMsg || 'invalid argument')}`
    );
  }

  if (/NoObjectGeneratedError/i.test(name)) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Model "${modelId}" returned a response that did not match the expected book schema.`
    );
  }

  const fallbackDetail = sanitizeProviderDetail(responseSummary || baseMsg || causeMsg);
  const statusTag = statusCode ? ` (${statusCode})` : '';
  return new AppError(
    502,
    'LLM_SEARCH_FAILED',
    fallbackDetail
      ? `AI book search failed [${name}${statusTag}]: ${fallbackDetail}`
      : 'AI book search could not complete right now. Check backend logs for details.'
  );
}

function buildGoogleProviderOptions(modelId: string) {
  const lower = modelId.toLowerCase();
  if (lower.startsWith('gemini-3')) {
    return {
      google: {
        thinkingConfig: {
          thinkingLevel: 'minimal' as const,
        },
      },
    };
  }
  if (lower.startsWith('gemini-2.5')) {
    return {
      google: {
        thinkingConfig: {
          thinkingBudget: 0,
        },
      },
    };
  }
  return undefined;
}

function getCachedSearchResults(cacheKey: string): LlmBookCandidate[] | null {
  const cached = llmSearchCache.get(cacheKey);
  if (!cached) return null;
  if (Date.now() > cached.expiresAt) {
    llmSearchCache.delete(cacheKey);
    return null;
  }
  // Refresh LRU insertion order
  llmSearchCache.delete(cacheKey);
  llmSearchCache.set(cacheKey, cached);
  return cached.results;
}

function setCachedSearchResults(cacheKey: string, results: LlmBookCandidate[]): void {
  if (llmSearchCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
    const oldestKey = llmSearchCache.keys().next().value;
    if (oldestKey) llmSearchCache.delete(oldestKey);
  }
  llmSearchCache.set(cacheKey, {
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
    results,
  });
}

/**
 * Search for published books and retrieve book metadata strictly using Google Gemini via AI SDK.
 */
export async function searchBooksWithLlm(
  rawQuery: string,
  abortSignal?: AbortSignal
): Promise<LlmBookCandidate[]> {
  const query = rawQuery.trim();
  if (!hasGoogleAiAuth()) {
    throw new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'AI book search is not configured. Set GOOGLE_GENERATIVE_AI_API_KEY on the backend project.'
    );
  }

  const modelId = resolveModelId();
  const cacheKey = `${modelId}::${query.toLowerCase()}`;
  const cached = getCachedSearchResults(cacheKey);
  if (cached) {
    return cached;
  }

  const providerOptions = buildGoogleProviderOptions(modelId);

  try {
    const { output } = await generateText({
      model: resolveWishlistModel(),
      output: Output.object({
        schema: llmBookSearchOutputSchema,
      }),
      maxOutputTokens: 900,
      temperature: 0.2,
      maxRetries: 1,
      ...(abortSignal ? { abortSignal } : {}),
      ...(providerOptions ? { providerOptions } : {}),
      system: [
        'You are a fast literary catalog assistant helping a reader find real published physical books to buy.',
        'Return up to 4 real, well-matched books (exact title/author/ISBN matches first, or top relevant titles for a topic).',
        'Do not invent books. Include ISBN only if confident, else "".',
        'Include a direct public https:// coverImageUrl (e.g. https://covers.openlibrary.org/b/isbn/<ISBN>-L.jpg when ISBN is known) or "".',
        'Provide a realistic integer page count and 1 crisp sentence summary.',
      ].join(' '),
      prompt: `Find books matching: "${query}"`,
    });

    const seen = new Set<string>();
    const results: LlmBookCandidate[] = [];

    for (const item of output?.books ?? []) {
      const title = item.title.trim().slice(0, 200);
      const author = item.author.trim().slice(0, 200);
      if (!title || !author) continue;

      const dedupeKey = `${title.toLowerCase()}::${author.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const normalizedIsbn = item.isbn ? normalizeIsbn(item.isbn) : '';
      const validIsbn = normalizedIsbn && isValidIsbn(normalizedIsbn) ? normalizedIsbn : '';
      const totalPages =
        Number.isInteger(item.totalPages) && item.totalPages >= 1 && item.totalPages <= 50000
          ? item.totalPages
          : 250;
      const publicationYear =
        item.publicationYear &&
        Number.isInteger(item.publicationYear) &&
        item.publicationYear >= 1000 &&
        item.publicationYear <= 2100
          ? item.publicationYear
          : null;

      results.push({
        title,
        author,
        isbn: validIsbn,
        totalPages,
        publicationYear,
        coverImageUrl: sanitizeCoverImageUrl(item.coverImageUrl),
        summary: item.summary.trim().slice(0, 500),
      });
    }

    setCachedSearchResults(cacheKey, results);
    return results;
  } catch (err) {
    if (abortSignal?.aborted || (err as { name?: string })?.name === 'AbortError') {
      throw err;
    }
    if (err instanceof AppError) throw err;
    throw mapLlmError(err);
  }
}

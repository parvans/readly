import { createGateway, generateText, Output } from 'ai';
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
  summary: string;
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
        summary: z
          .string()
          .describe('Concise 1-2 sentence description explaining what the book is about'),
      })
    )
    .max(6),
});

function hasGatewayAuth(): boolean {
  return Boolean(
    env.aiGatewayApiKey || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL === '1'
  );
}

function resolveWishlistModel() {
  const modelId = env.wishlistLlmModel.trim();
  if (!modelId.includes('/')) {
    throw new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Configured WISHLIST_LLM_MODEL "${modelId}" must use the provider/model format (for example, google/gemini-3-flash).`
    );
  }

  if (env.aiGatewayApiKey) {
    const gatewayProvider = createGateway({ apiKey: env.aiGatewayApiKey });
    return gatewayProvider(modelId);
  }
  return modelId;
}

interface RawLlmErrorLike {
  name?: string;
  message?: string;
  statusCode?: number;
  type?: string;
  generationId?: string;
  response?: unknown;
  responseBody?: unknown;
  lastError?: unknown;
  cause?: unknown;
}

function sanitizeGatewayDetail(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

function extractResponseSummary(response: unknown): string {
  if (!response) return '';
  if (typeof response === 'string') return sanitizeGatewayDetail(response);
  if (typeof response === 'object') {
    const rec = response as { error?: { message?: unknown; type?: unknown }; message?: unknown };
    const parts = [rec.error?.type, rec.error?.message, rec.message].filter(
      (v): v is string => typeof v === 'string' && v.trim().length > 0
    );
    if (parts.length > 0) return sanitizeGatewayDetail(parts.join(': '));
  }
  return '';
}

function extractLlmErrorDetails(err: unknown) {
  const top = (err ?? {}) as RawLlmErrorLike;
  // AI_RetryError wraps the underlying GatewayError in lastError
  const inner = (top.lastError ?? top) as RawLlmErrorLike;
  const cause = (inner.cause ?? top.cause) as RawLlmErrorLike | undefined;

  const name = inner.name ?? top.name ?? 'Error';
  const type = inner.type ?? top.type;
  const statusCode = inner.statusCode ?? top.statusCode ?? cause?.statusCode;
  const generationId = inner.generationId ?? top.generationId;
  const responseSummary =
    extractResponseSummary(inner.response ?? inner.responseBody) ||
    extractResponseSummary(top.response ?? top.responseBody);
  const baseMsg = inner.message || top.message || '';
  const causeMsg = typeof cause?.message === 'string' ? cause.message : '';
  const combinedMsg = [baseMsg, causeMsg, responseSummary].filter(Boolean).join(' | ');

  return {
    name,
    type,
    statusCode,
    generationId,
    baseMsg,
    causeMsg,
    responseSummary,
    combinedMsg,
  };
}

function mapLlmError(err: unknown): AppError {
  const detail = extractLlmErrorDetails(err);
  const { name, type, statusCode, generationId, baseMsg, causeMsg, responseSummary, combinedMsg } =
    detail;

  console.error('Wishlist LLM search failed:', {
    name,
    type,
    statusCode,
    generationId,
    message: baseMsg,
    causeMessage: causeMsg || undefined,
    responseSummary: responseSummary || undefined,
    model: env.wishlistLlmModel,
    hasApiKey: Boolean(env.aiGatewayApiKey),
    apiKeyLooksLikeGoogleKey: env.aiGatewayApiKey.startsWith('AIza') || undefined,
    apiKeyContainsEqualsOrSpace: /[\s=]/.test(env.aiGatewayApiKey) || undefined,
    hasVercelOidcEnv: Boolean(process.env.VERCEL_OIDC_TOKEN),
  });

  // In NODE_ENV=production, ai SDK's wrapGatewayError collapses GatewayAuthenticationError
  // into name='GatewayError' with an unauthenticated message and strips statusCode/details.
  if (
    name === 'GatewayError' ||
    /unauthenticated-ai-gateway|\bUnauthenticated\b/i.test(combinedMsg)
  ) {
    if (env.aiGatewayApiKey.startsWith('AIza')) {
      return new AppError(
        503,
        'LLM_NOT_CONFIGURED',
        'AI_GATEWAY_API_KEY looks like a Google Gemini API key (starts with AIza), not a Vercel AI Gateway key. Create a key in Vercel Dashboard -> AI Gateway -> API Keys and redeploy.'
      );
    }

    if (env.aiGatewayApiKey) {
      return new AppError(
        503,
        'LLM_NOT_CONFIGURED',
        'AI_GATEWAY_API_KEY is set on the backend, but Vercel AI Gateway rejected it as unauthenticated. Verify the key in Vercel Dashboard -> AI Gateway -> API Keys (make sure it is active, has no AI_GATEWAY_API_KEY= prefix, and is a Vercel AI Gateway key rather than a provider key) and redeploy.'
      );
    }

    return new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'Vercel AI Gateway rejected the request as unauthenticated. Set a valid AI_GATEWAY_API_KEY or enable Vercel OIDC on your backend project and redeploy.'
    );
  }

  if (/Invalid API key or token/i.test(combinedMsg)) {
    return new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'AI_GATEWAY_API_KEY was rejected by Vercel AI Gateway. Ensure you set a Vercel AI Gateway key on your backend project (not a raw Gemini/OpenAI key).'
    );
  }

  if (/Invalid OIDC token/i.test(combinedMsg)) {
    return new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'Vercel AI Gateway OIDC token was rejected. Verify OIDC is enabled or set a valid AI_GATEWAY_API_KEY on your backend project.'
    );
  }

  if (/No authentication provided|LoadAPIKeyError/i.test(combinedMsg) || statusCode === 401) {
    return new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'No AI Gateway credentials reached the backend. Set AI_GATEWAY_API_KEY in your backend Vercel project environment variables and redeploy.'
    );
  }

  if (
    type === 'customer_verification_required' ||
    /customer_verification_required|verification required|valid credit card|payment method/i.test(
      combinedMsg
    )
  ) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Vercel AI Gateway requires team verification (a valid payment method on your Vercel team to unlock credits): ${sanitizeGatewayDetail(responseSummary || baseMsg || 'customer verification required')}`
    );
  }

  if (
    statusCode === 402 ||
    type === 'insufficient_funds' ||
    type === 'quota_for_entity_exceeded' ||
    /credit|insufficient|balance|payment|quota_for_entity_exceeded/i.test(combinedMsg)
  ) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Vercel AI Gateway account has insufficient credits or hit a spend budget: ${sanitizeGatewayDetail(responseSummary || baseMsg || 'billing limit reached')}`
    );
  }

  if (
    name === 'GatewayModelNotFoundError' ||
    statusCode === 404 ||
    /model not found/i.test(combinedMsg)
  ) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Configured AI model "${env.wishlistLlmModel}" was not found on Vercel AI Gateway.`
    );
  }

  if (
    name === 'GatewayForbiddenError' ||
    name === 'GatewayAccessPolicyDeniedError' ||
    statusCode === 403
  ) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Vercel AI Gateway denied access (403): ${sanitizeGatewayDetail(responseSummary || baseMsg || 'forbidden')}`
    );
  }

  if (name === 'GatewayRateLimitError' || statusCode === 429) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      'Vercel AI Gateway rate limit exceeded (429). Please retry shortly.'
    );
  }

  if (name === 'GatewayInvalidRequestError' || statusCode === 400) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Vercel AI Gateway rejected the request for model "${env.wishlistLlmModel}" (400): ${sanitizeGatewayDetail(responseSummary || baseMsg || 'invalid request')}`
    );
  }

  if (name === 'GatewayTimeoutError' || statusCode === 408) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      'Vercel AI Gateway timed out while waiting for a response. Please retry.'
    );
  }

  if (/NoObjectGeneratedError/i.test(name)) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Model "${env.wishlistLlmModel}" returned a response that did not match the expected book schema.`
    );
  }

  const fallbackDetail = sanitizeGatewayDetail(responseSummary || baseMsg || causeMsg);
  const statusTag = statusCode ? ` (${statusCode})` : '';
  return new AppError(
    502,
    'LLM_SEARCH_FAILED',
    fallbackDetail
      ? `AI book search failed [${name}${statusTag}]: ${fallbackDetail}`
      : 'AI book search could not complete right now. Check backend logs for details.'
  );
}

/**
 * Search for published books and retrieve book metadata strictly using an LLM via AI SDK.
 */
export async function searchBooksWithLlm(rawQuery: string): Promise<LlmBookCandidate[]> {
  const query = rawQuery.trim();
  if (!hasGatewayAuth()) {
    throw new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'AI book search is not configured. Set AI_GATEWAY_API_KEY on the backend project (or enable Vercel OIDC).'
    );
  }

  try {
    const { output } = await generateText({
      model: resolveWishlistModel(),
      output: Output.object({
        schema: llmBookSearchOutputSchema,
      }),
      system: [
        'You are a knowledgeable literary catalog assistant helping a reader find real published physical books to buy and read.',
        'Return up to 5 real, well-matched books for the query (exact title/author/ISBN matches first, or top relevant titles if the query is a topic or mood).',
        'Do not invent non-existent books. Only include an ISBN if you are confident it belongs to that book; otherwise return an empty string "".',
        'Provide a realistic positive integer page count for a standard print edition and a concise 1-2 sentence summary.',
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
        summary: item.summary.trim().slice(0, 500),
      });
    }

    return results;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw mapLlmError(err);
  }
}

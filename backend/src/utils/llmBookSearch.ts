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
  if (env.aiGatewayApiKey) {
    const gatewayProvider = createGateway({ apiKey: env.aiGatewayApiKey });
    return gatewayProvider(env.wishlistLlmModel);
  }
  return env.wishlistLlmModel;
}

function mapLlmError(err: unknown): AppError {
  const errObj = err as { name?: string; message?: string; statusCode?: number; type?: string };
  const name = errObj?.name ?? 'Error';
  const msg = errObj?.message ?? '';

  console.error('Wishlist LLM search failed:', {
    name,
    type: errObj?.type,
    statusCode: errObj?.statusCode,
    message: msg,
    model: env.wishlistLlmModel,
    hasApiKey: Boolean(env.aiGatewayApiKey),
    hasVercelOidcEnv: Boolean(process.env.VERCEL_OIDC_TOKEN),
  });

  if (/Invalid API key or token/i.test(msg)) {
    return new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'AI_GATEWAY_API_KEY was rejected by Vercel AI Gateway. Ensure you set a Vercel AI Gateway key on your backend project (not a raw Gemini/OpenAI key).'
    );
  }

  if (/Invalid OIDC token/i.test(msg)) {
    return new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'Vercel AI Gateway OIDC token was rejected. Verify OIDC is enabled or set a valid AI_GATEWAY_API_KEY on your backend project.'
    );
  }

  if (/No authentication provided|LoadAPIKeyError/i.test(msg)) {
    return new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'No AI Gateway credentials reached the backend. Set AI_GATEWAY_API_KEY in your backend Vercel project environment variables and redeploy.'
    );
  }

  if (errObj?.name === 'GatewayModelNotFoundError' || /model not found/i.test(msg)) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      `Configured AI model "${env.wishlistLlmModel}" was not found on Vercel AI Gateway.`
    );
  }

  if (errObj?.statusCode === 402 || /credit|insufficient|balance|payment/i.test(msg)) {
    return new AppError(
      502,
      'LLM_SEARCH_FAILED',
      'Vercel AI Gateway account has insufficient credits or billing is required.'
    );
  }

  return new AppError(
    502,
    'LLM_SEARCH_FAILED',
    'AI book search could not complete right now. Check backend logs for details.'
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

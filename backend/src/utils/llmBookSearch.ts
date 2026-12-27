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

/**
 * Search for published books and retrieve book metadata strictly using an LLM via AI SDK.
 */
export async function searchBooksWithLlm(rawQuery: string): Promise<LlmBookCandidate[]> {
  const query = rawQuery.trim();
  if (!hasGatewayAuth()) {
    throw new AppError(
      503,
      'LLM_NOT_CONFIGURED',
      'AI book search is not configured. Set AI_GATEWAY_API_KEY (or deploy on Vercel with OIDC enabled).'
    );
  }

  try {
    const { output } = await generateText({
      model: env.wishlistLlmModel,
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
    const msg = err instanceof Error ? err.message : '';
    if (/AI_GATEWAY_API_KEY|VERCEL_OIDC_TOKEN|unauthenticated|api key/i.test(msg)) {
      throw new AppError(
        503,
        'LLM_NOT_CONFIGURED',
        'AI book search authentication failed. Verify AI_GATEWAY_API_KEY or Vercel AI Gateway OIDC.'
      );
    }
    throw new AppError(
      502,
      'LLM_SEARCH_FAILED',
      'AI book search could not complete right now. Please try again.'
    );
  }
}

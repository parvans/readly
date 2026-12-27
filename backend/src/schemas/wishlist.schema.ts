import { z } from 'zod';
import { createBookSchema, optionalUrlSchema } from './books.schema.js';

export const searchWishlistSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters to search')
    .max(200, 'Search query is too long'),
});

export const createWishlistSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  author: z.string().trim().min(1, 'Author is required').max(200),
  isbn: z.string().trim().max(32).optional().default(''),
  totalPages: z.coerce
    .number()
    .int()
    .min(1, 'Total pages must be at least 1')
    .max(50000)
    .optional()
    .default(250),
  coverImageUrl: optionalUrlSchema.optional().default(''),
  summary: z.string().trim().max(500).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  publicationYear: z.number().int().min(1000).max(2100).nullable().optional().default(null),
});

export const updateWishlistSchema = z.object({
  notes: z.string().trim().max(500),
});

export const moveWishlistToLibrarySchema = createBookSchema;

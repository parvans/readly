import { z } from 'zod';
import { isValidIsbn, normalizeIsbn } from '../utils/isbnLookup.js';

export const optionalUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Cover Image URL must be a valid http(s) URL' }
  );

export const createBookSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  author: z.string().trim().min(1, 'Author is required').max(200),
  isbn: z.string().trim().max(32).optional().default(''),
  totalPages: z.coerce.number().int().min(1, 'Total pages must be at least 1').max(50000),
  currentPage: z.coerce.number().int().min(0, 'Current page cannot be negative').optional().default(0),
  coverImageUrl: optionalUrlSchema.optional().default(''),
  categoryId: z.string().min(1, 'Category is required'),
  shelfId: z.string().min(1, 'Physical shelf is required'),
});

export const updateBookSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200).optional(),
  author: z.string().trim().min(1, 'Author is required').max(200).optional(),
  isbn: z.string().trim().max(32).optional(),
  totalPages: z.coerce.number().int().min(1, 'Total pages must be at least 1').max(50000).optional(),
  currentPage: z.coerce.number().int().min(0, 'Current page cannot be negative').optional(),
  coverImageUrl: optionalUrlSchema.optional(),
  categoryId: z.string().min(1).optional(),
  shelfId: z.string().min(1).optional(),
});

export const updateProgressSchema = z.object({
  currentPage: z.coerce.number().int().min(0, 'Current page cannot be negative'),
});

export const isbnParamSchema = z.object({
  isbn: z
    .string()
    .trim()
    .transform((val) => normalizeIsbn(val))
    .refine((val) => isValidIsbn(val), {
      message: 'Invalid ISBN. Please scan or enter a valid 10- or 13-digit ISBN.',
    }),
});

export const geminiBookSchema = z.object({
  found: z.boolean().optional().default(true),
  title: z.string().nullable().optional(),
  author: z.string().nullable().optional(),
  totalPages: z.union([z.number(), z.string(), z.null()]).optional(),
  coverImageUrl: z.string().nullable().optional(),
});

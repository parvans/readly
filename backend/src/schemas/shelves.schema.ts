import { z } from 'zod';

export const shelfInputSchema = z.object({
  label: z.string().trim().max(140).optional().default(''),
  room: z.string().trim().max(60).optional().default(''),
  bookcase: z.string().trim().max(60).optional().default(''),
  shelfName: z.string().trim().max(60).optional().default(''),
});

export type ShelfInput = z.infer<typeof shelfInputSchema>;

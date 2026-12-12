import { z } from 'zod';

export const createLoanSchema = z.object({
  bookId: z.string().min(1, 'Book is required'),
  borrowerName: z.string().trim().min(1, 'Borrower name is required').max(120),
  lentDate: z
    .string()
    .datetime({ offset: true })
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .optional(),
  dueDate: z
    .union([
      z.string().datetime({ offset: true }),
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      z.literal(''),
      z.null(),
    ])
    .optional(),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const returnLoanSchema = z.object({
  returnedDate: z
    .union([z.string().datetime({ offset: true }), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
    .optional(),
});

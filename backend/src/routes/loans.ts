import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, requireAuth } from '../middleware/auth.js';
import { Book } from '../models/Book.js';
import { Loan } from '../models/Loan.js';
import { AppError } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

const createLoanSchema = z.object({
  bookId: z.string().min(1, 'Book is required'),
  borrowerName: z.string().trim().min(1, 'Borrower name is required').max(120),
  lentDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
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

const returnLoanSchema = z.object({
  returnedDate: z
    .union([z.string().datetime({ offset: true }), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
    .optional(),
});

function parseDateInput(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(400, 'INVALID_DATE', 'Invalid date format');
  }
  return parsed;
}

function isLoanOverdue(dueDate: Date | null): boolean {
  if (!dueDate) return false;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const dueCopy = new Date(dueDate);
  dueCopy.setHours(0, 0, 0, 0);
  return dueCopy.getTime() < todayStart.getTime();
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const loans = await Loan.find({ userId: req.user!.id })
      .populate('bookId', 'title author coverImageUrl status')
      .sort({ lentDate: -1, createdAt: -1 })
      .lean();

    const formatLoan = (loan: (typeof loans)[number]) => {
      const book = loan.bookId as unknown as
        | { _id?: { toString(): string }; title?: string; author?: string; coverImageUrl?: string }
        | null;
      return {
        id: loan._id.toString(),
        bookId: book?._id ? book._id.toString() : loan.bookId.toString(),
        bookTitle: book?.title ?? 'Unknown Book',
        bookAuthor: book?.author ?? '',
        bookCoverImageUrl: book?.coverImageUrl ?? '',
        borrowerName: loan.borrowerName,
        lentDate: loan.lentDate.toISOString(),
        dueDate: loan.dueDate ? loan.dueDate.toISOString() : null,
        returnedDate: loan.returnedDate ? loan.returnedDate.toISOString() : null,
        notes: loan.notes,
        isOverdue: loan.returnedDate === null && isLoanOverdue(loan.dueDate),
        createdAt: loan.createdAt.toISOString(),
      };
    };

    const formatted = loans.map(formatLoan);
    const activeLoans = formatted
      .filter((l) => l.returnedDate === null)
      .sort((a, b) => {
        if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return b.lentDate.localeCompare(a.lentDate);
      });

    const pastLoans = formatted
      .filter((l) => l.returnedDate !== null)
      .sort((a, b) => (b.returnedDate ?? '').localeCompare(a.returnedDate ?? ''));

    res.status(200).json({ activeLoans, pastLoans });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createLoanSchema.parse(req.body);
    if (!mongoose.isValidObjectId(parsed.bookId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid book identifier');
    }

    const lentDate = parseDateInput(parsed.lentDate) ?? new Date();
    const dueDate = parseDateInput(parsed.dueDate ?? null);
    if (dueDate && dueDate.getTime() < lentDate.getTime() - 24 * 60 * 60 * 1000) {
      throw new AppError(400, 'INVALID_DATE', 'Due date cannot be earlier than the lent date');
    }

    const updatedBook = await Book.findOneAndUpdate(
      { _id: parsed.bookId, userId: req.user!.id, status: 'AVAILABLE' },
      { $set: { status: 'LENT_OUT' } },
      { new: true }
    );

    if (!updatedBook) {
      const existingBook = await Book.findOne({
        _id: parsed.bookId,
        userId: req.user!.id,
      }).lean();
      if (!existingBook) {
        throw new AppError(404, 'BOOK_NOT_FOUND', 'Book not found');
      }
      throw new AppError(409, 'BOOK_ALREADY_LENT', 'This book is already marked as lent out');
    }

    try {
      const loan = await Loan.create({
        userId: req.user!.id,
        bookId: updatedBook._id,
        borrowerName: parsed.borrowerName,
        lentDate,
        dueDate,
        returnedDate: null,
        notes: parsed.notes,
      });

      res.status(201).json({
        loan: {
          id: loan._id.toString(),
          bookId: updatedBook._id.toString(),
          bookTitle: updatedBook.title,
          bookAuthor: updatedBook.author,
          bookCoverImageUrl: updatedBook.coverImageUrl,
          borrowerName: loan.borrowerName,
          lentDate: loan.lentDate.toISOString(),
          dueDate: loan.dueDate ? loan.dueDate.toISOString() : null,
          returnedDate: null,
          notes: loan.notes,
          isOverdue: isLoanOverdue(loan.dueDate),
          createdAt: loan.createdAt.toISOString(),
        },
      });
    } catch (error) {
      await Book.updateOne(
        { _id: updatedBook._id, userId: req.user!.id },
        { $set: { status: 'AVAILABLE' } }
      );
      throw error;
    }
  })
);

router.post(
  '/:id/return',
  asyncHandler(async (req, res) => {
    const parsed = returnLoanSchema.parse(req.body ?? {});
    const returnedDate = parseDateInput(parsed.returnedDate) ?? new Date();

    const loan = await Loan.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.id, returnedDate: null },
      { $set: { returnedDate } },
      { new: true }
    );

    if (!loan) {
      const existingLoan = await Loan.findOne({
        _id: req.params.id,
        userId: req.user!.id,
      }).lean();
      if (!existingLoan) {
        throw new AppError(404, 'LOAN_NOT_FOUND', 'Loan record not found');
      }
      throw new AppError(409, 'LOAN_ALREADY_RETURNED', 'This loan has already been marked returned');
    }

    await Book.updateOne(
      { _id: loan.bookId, userId: req.user!.id },
      { $set: { status: 'AVAILABLE' } }
    );

    res.status(200).json({
      loan: {
        id: loan._id.toString(),
        bookId: loan.bookId.toString(),
        borrowerName: loan.borrowerName,
        lentDate: loan.lentDate.toISOString(),
        dueDate: loan.dueDate ? loan.dueDate.toISOString() : null,
        returnedDate: loan.returnedDate ? loan.returnedDate.toISOString() : null,
        notes: loan.notes,
      },
    });
  })
);

export default router;

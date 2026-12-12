import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Book } from '../models/Book.js';
import { Category } from '../models/Category.js';
import { Loan } from '../models/Loan.js';
import { Shelf } from '../models/Shelf.js';
import { serializeBook, deriveBookProgress } from '../utils/bookProgress.js';
import { AppError } from '../utils/errors.js';

const optionalUrlSchema = z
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

const createBookSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  author: z.string().trim().min(1, 'Author is required').max(200),
  isbn: z.string().trim().max(32).optional().default(''),
  totalPages: z.coerce.number().int().min(1, 'Total pages must be at least 1').max(50000),
  currentPage: z.coerce.number().int().min(0, 'Current page cannot be negative').optional().default(0),
  coverImageUrl: optionalUrlSchema.optional().default(''),
  categoryId: z.string().min(1, 'Category is required'),
  shelfId: z.string().min(1, 'Physical shelf is required'),
});

const updateBookSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200).optional(),
  author: z.string().trim().min(1, 'Author is required').max(200).optional(),
  isbn: z.string().trim().max(32).optional(),
  totalPages: z.coerce.number().int().min(1, 'Total pages must be at least 1').max(50000).optional(),
  currentPage: z.coerce.number().int().min(0, 'Current page cannot be negative').optional(),
  coverImageUrl: optionalUrlSchema.optional(),
  categoryId: z.string().min(1).optional(),
  shelfId: z.string().min(1).optional(),
});

const updateProgressSchema = z.object({
  currentPage: z.coerce.number().int().min(0, 'Current page cannot be negative'),
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function verifyCategoryAndShelf(
  userId: string,
  categoryId?: string,
  shelfId?: string
): Promise<{ categoryName?: string; shelfLabel?: string }> {
  const results: { categoryName?: string; shelfLabel?: string } = {};

  if (categoryId) {
    if (!mongoose.isValidObjectId(categoryId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid category identifier');
    }
    const cat = await Category.findOne({ _id: categoryId, userId }).lean();
    if (!cat) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Selected category was not found');
    }
    results.categoryName = cat.name;
  }

  if (shelfId) {
    if (!mongoose.isValidObjectId(shelfId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid shelf identifier');
    }
    const shelf = await Shelf.findOne({ _id: shelfId, userId }).lean();
    if (!shelf) {
      throw new AppError(404, 'SHELF_NOT_FOUND', 'Selected physical shelf was not found');
    }
    results.shelfLabel = shelf.label;
  }

  return results;
}

const DEFAULT_PAGE_LIMIT = 10;
const MAX_PAGE_LIMIT = 50;
//This function is used to parse the page and limit parameters from the request query. 
// It handles non-string and non-number inputs, as well as negative or zero values.
function parsePositiveInt(raw: unknown, fallback: number): number {
  if (typeof raw !== 'string' && typeof raw !== 'number') return fallback; 
  const parsed = Number.parseInt(String(raw), 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

export async function listBooks(req: Request, res: Response): Promise<void> {
  const userObjectId = new mongoose.Types.ObjectId(req.user!.id);
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : '';
  const shelfId = typeof req.query.shelfId === 'string' ? req.query.shelfId.trim() : '';
  const readingState =
    typeof req.query.readingState === 'string' ? req.query.readingState.trim() : '';
  const availability =
    typeof req.query.availability === 'string' ? req.query.availability.trim() : '';
  const requestedPage = parsePositiveInt(req.query.page, 1);
  const limit = Math.min(MAX_PAGE_LIMIT, parsePositiveInt(req.query.limit, DEFAULT_PAGE_LIMIT));

  const filter: Record<string, unknown> = { userId: userObjectId };
  const andConditions: Record<string, unknown>[] = [];

  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    andConditions.push({
      $or: [{ title: regex }, { author: regex }, { isbn: regex }],
    });
  }

  if (categoryId) {
    if (!mongoose.isValidObjectId(categoryId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid categoryId filter');
    }
    filter.categoryId = new mongoose.Types.ObjectId(categoryId);
  }

  if (shelfId) {
    if (!mongoose.isValidObjectId(shelfId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid shelfId filter');
    }
    filter.shelfId = new mongoose.Types.ObjectId(shelfId);
  }

  if (availability === 'AVAILABLE' || availability === 'READING' || availability === 'LENT_OUT') {
    filter.status = availability;
  }

  if (readingState === 'NOT_STARTED') {
    filter.currentPage = 0;
  } else if (readingState === 'IN_PROGRESS') {
    andConditions.push({
      $expr: {
        $and: [{ $gt: ['$currentPage', 0] }, { $lt: ['$currentPage', '$totalPages'] }],
      },
    });
  } else if (readingState === 'COMPLETED') {
    andConditions.push({
      $expr: { $gte: ['$currentPage', '$totalPages'] },
    });
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  const [totalCount, kpiStats] = await Promise.all([
    Book.countDocuments(filter),
    Book.aggregate<{ totalBooks: number; currentlyReading: number; lentOut: number }>([
      { $match: { userId: userObjectId } },
      {
        $group: {
          _id: null,
          totalBooks: { $sum: 1 },
          currentlyReading: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gt: ['$currentPage', 0] },
                    { $lt: ['$currentPage', '$totalPages'] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          lentOut: {
            $sum: {
              $cond: [{ $eq: ['$status', 'LENT_OUT'] }, 1, 0],
            },
          },
        },
      },
    ]),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const currentPage = Math.min(requestedPage, totalPages);
  const skip = (currentPage - 1) * limit;

  const books =
    totalCount > 0
      ? await Book.find(filter)
          .populate('categoryId', 'name')
          .populate('shelfId', 'label')
          .sort({ updatedAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .lean()
      : [];

  const kpis = kpiStats[0] ?? { totalBooks: 0, currentlyReading: 0, lentOut: 0 };

  res.status(200).json({
    books: books.map((b) => serializeBook(b)),
    kpis: {
      totalBooks: kpis.totalBooks,
      currentlyReading: kpis.currentlyReading,
      lentOut: kpis.lentOut,
    },
    pagination: {
      page: currentPage,
      limit,
      totalCount,
      totalPages,
      hasNextPage: currentPage < totalPages,
      hasPrevPage: currentPage > 1,
    },
  });
}

export async function createBook(req: Request, res: Response): Promise<void> {
  const parsed = createBookSchema.parse(req.body);
  if (parsed.currentPage > parsed.totalPages) {
    throw new AppError(
      400,
      'INVALID_PROGRESS',
      `Current page (${parsed.currentPage}) cannot exceed total pages (${parsed.totalPages})`
    );
  }

  const { categoryName, shelfLabel } = await verifyCategoryAndShelf(
    req.user!.id,
    parsed.categoryId,
    parsed.shelfId
  );

  const { readingState } = deriveBookProgress(parsed.currentPage, parsed.totalPages);
  const initialStatus = readingState === 'IN_PROGRESS' ? 'READING' : 'AVAILABLE';

  const book = await Book.create({
    userId: req.user!.id,
    title: parsed.title,
    author: parsed.author,
    isbn: parsed.isbn,
    totalPages: parsed.totalPages,
    currentPage: parsed.currentPage,
    coverImageUrl: parsed.coverImageUrl,
    categoryId: parsed.categoryId,
    shelfId: parsed.shelfId,
    status: initialStatus,
  });

  res.status(201).json({
    book: serializeBook(book, categoryName, shelfLabel),
  });
}

export async function getBook(req: Request, res: Response): Promise<void> {
  const book = await Book.findOne({ _id: req.params.id, userId: req.user!.id })
    .populate('categoryId', 'name')
    .populate('shelfId', 'label')
    .lean();

  if (!book) {
    throw new AppError(404, 'BOOK_NOT_FOUND', 'Book not found');
  }

  const loans = await Loan.find({ userId: req.user!.id, bookId: book._id })
    .sort({ lentDate: -1, createdAt: -1 })
    .lean();

  const serializedLoans = loans.map((loan) => ({
    id: loan._id.toString(),
    bookId: loan.bookId.toString(),
    borrowerName: loan.borrowerName,
    lentDate: loan.lentDate.toISOString(),
    dueDate: loan.dueDate ? loan.dueDate.toISOString() : null,
    returnedDate: loan.returnedDate ? loan.returnedDate.toISOString() : null,
    notes: loan.notes,
    createdAt: loan.createdAt.toISOString(),
  }));

  const activeLoan = serializedLoans.find((l) => l.returnedDate === null) ?? null;
  const loanHistory = serializedLoans.filter((l) => l.returnedDate !== null);

  res.status(200).json({
    book: serializeBook(book),
    activeLoan,
    loanHistory,
  });
}

export async function updateBook(req: Request, res: Response): Promise<void> {
  const parsed = updateBookSchema.parse(req.body);
  const book = await Book.findOne({ _id: req.params.id, userId: req.user!.id });
  if (!book) {
    throw new AppError(404, 'BOOK_NOT_FOUND', 'Book not found');
  }

  const nextTotalPages = parsed.totalPages ?? book.totalPages;
  const nextCurrentPage = parsed.currentPage ?? book.currentPage;
  if (nextCurrentPage > nextTotalPages) {
    throw new AppError(
      400,
      'INVALID_PROGRESS',
      `Current page (${nextCurrentPage}) cannot exceed total pages (${nextTotalPages})`
    );
  }

  if (
    book.status === 'LENT_OUT' &&
    (parsed.currentPage !== undefined || parsed.totalPages !== undefined) &&
    (nextCurrentPage !== book.currentPage || nextTotalPages !== book.totalPages)
  ) {
    throw new AppError(
      409,
      'BOOK_LENT_OUT',
      'Cannot update reading progress while this book is lent out. Mark it returned first.'
    );
  }

  await verifyCategoryAndShelf(req.user!.id, parsed.categoryId, parsed.shelfId);

  if (parsed.title !== undefined) book.title = parsed.title;
  if (parsed.author !== undefined) book.author = parsed.author;
  if (parsed.isbn !== undefined) book.isbn = parsed.isbn;
  if (parsed.totalPages !== undefined) book.totalPages = parsed.totalPages;
  if (parsed.currentPage !== undefined) book.currentPage = parsed.currentPage;
  if (parsed.coverImageUrl !== undefined) book.coverImageUrl = parsed.coverImageUrl;
  if (parsed.categoryId !== undefined) {
    book.categoryId = new mongoose.Types.ObjectId(parsed.categoryId);
  }
  if (parsed.shelfId !== undefined) {
    book.shelfId = new mongoose.Types.ObjectId(parsed.shelfId);
  }

  if (book.status !== 'LENT_OUT') {
    const { readingState } = deriveBookProgress(book.currentPage, book.totalPages);
    book.status = readingState === 'IN_PROGRESS' ? 'READING' : 'AVAILABLE';
  }

  await book.save();
  await book.populate([
    { path: 'categoryId', select: 'name' },
    { path: 'shelfId', select: 'label' },
  ]);

  res.status(200).json({ book: serializeBook(book) });
}

export async function updateBookProgress(req: Request, res: Response): Promise<void> {
  const { currentPage } = updateProgressSchema.parse(req.body);
  const book = await Book.findOne({ _id: req.params.id, userId: req.user!.id });
  if (!book) {
    throw new AppError(404, 'BOOK_NOT_FOUND', 'Book not found');
  }

  if (book.status === 'LENT_OUT') {
    throw new AppError(
      409,
      'BOOK_LENT_OUT',
      'Cannot update reading progress while this book is lent out. Mark it returned first.'
    );
  }

  if (currentPage > book.totalPages) {
    throw new AppError(
      400,
      'INVALID_PROGRESS',
      `Current page (${currentPage}) cannot exceed total pages (${book.totalPages})`
    );
  }

  book.currentPage = currentPage;
  const { readingState } = deriveBookProgress(book.currentPage, book.totalPages);
  book.status = readingState === 'IN_PROGRESS' ? 'READING' : 'AVAILABLE';
  await book.save();
  await book.populate([
    { path: 'categoryId', select: 'name' },
    { path: 'shelfId', select: 'label' },
  ]);

  res.status(200).json({ book: serializeBook(book) });
}

export async function deleteBook(req: Request, res: Response): Promise<void> {
  const book = await Book.findOne({ _id: req.params.id, userId: req.user!.id });
  if (!book) {
    throw new AppError(404, 'BOOK_NOT_FOUND', 'Book not found');
  }

  if (book.status === 'LENT_OUT') {
    throw new AppError(
      409,
      'BOOK_LENT_OUT',
      'Cannot delete a book while it is lent out. Mark it returned first.'
    );
  }

  await Loan.deleteMany({ userId: req.user!.id, bookId: book._id });
  await book.deleteOne();

  res.status(200).json({ ok: true });
}

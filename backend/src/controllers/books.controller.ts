import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Category } from '../models/Category.js';
import { Loan } from '../models/Loan.js';
import { Shelf } from '../models/Shelf.js';
import {
  createBookSchema,
  isbnParamSchema,
  updateBookSchema,
  updateProgressSchema,
} from '../schemas/books.schema.js';
import { serializeBook, deriveBookProgress } from '../utils/bookProgress.js';
import { AppError } from '../utils/errors.js';
import { lookupBookMetadataByIsbn, normalizeIsbn } from '../utils/isbnLookup.js';

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function verifyCategoryAndShelf(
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
    // Creates a regular expression to match the search query.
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

export interface CreatePersonalBookInput {
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  currentPage: number;
  coverImageUrl: string;
  categoryId: string;
  shelfId: string;
}

/** Validate progress bounds & category/shelf ownership, then create a personal Book document. */
export async function createPersonalBookRecord(userId: string, parsed: CreatePersonalBookInput) {
  if (parsed.currentPage > parsed.totalPages) {
    throw new AppError(
      400,
      'INVALID_PROGRESS',
      `Current page (${parsed.currentPage}) cannot exceed total pages (${parsed.totalPages})`
    );
  }

  const { categoryName, shelfLabel } = await verifyCategoryAndShelf(
    userId,
    parsed.categoryId,
    parsed.shelfId
  );

  const { readingState } = deriveBookProgress(parsed.currentPage, parsed.totalPages);
  const initialStatus = readingState === 'IN_PROGRESS' ? 'READING' : 'AVAILABLE';

  const book = await Book.create({
    userId,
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

  return serializeBook(book, categoryName, shelfLabel);
}

export async function createBook(req: Request, res: Response): Promise<void> {
  const parsed = createBookSchema.parse(req.body);
  const book = await createPersonalBookRecord(req.user!.id, parsed);
  res.status(201).json({ book });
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

export async function lookupBookByIsbn(req: Request, res: Response): Promise<void> {
  const { isbn } = isbnParamSchema.parse(req.params);

  const [metadata, userBooksWithIsbn] = await Promise.all([
    lookupBookMetadataByIsbn(isbn),
    Book.find({ userId: req.user!.id, isbn: { $ne: '' } })
      .select('title isbn')
      .lean(),
  ]);

  const matched = userBooksWithIsbn.find((b) => normalizeIsbn(b.isbn) === isbn);

  res.status(200).json({
    book: metadata,
    existingBook: matched ? { id: matched._id.toString(), title: matched.title } : null,
  });
}

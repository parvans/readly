import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { WishlistItem, type IWishlistItem } from '../models/WishlistItem.js';
import {
  createWishlistSchema,
  moveWishlistToLibrarySchema,
  searchWishlistSchema,
  updateWishlistSchema,
} from '../schemas/wishlist.schema.js';
import { AppError } from '../utils/errors.js';
import { normalizeIsbn } from '../utils/isbnLookup.js';
import { searchBooksWithLlm } from '../utils/llmBookSearch.js';
import { createPersonalBookRecord, escapeRegex } from './books.controller.js';

function serializeWishlistItem(item: IWishlistItem) {
  return {
    id: item._id.toString(),
    title: item.title,
    author: item.author,
    isbn: item.isbn,
    totalPages: item.totalPages,
    coverImageUrl: item.coverImageUrl,
    summary: item.summary,
    notes: item.notes,
    publicationYear: item.publicationYear,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function buildMatchKey(title: string, author: string): string {
  return `${title.trim().toLowerCase()}::${author.trim().toLowerCase()}`;
}

export async function searchWishlistBooks(req: Request, res: Response): Promise<void> {
  const { query } = searchWishlistSchema.parse(req.body);
  const abortController = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const [candidates, libraryBooks, wishlistItems] = await Promise.all([
      searchBooksWithLlm(query, abortController.signal),
      Book.find({ userId: req.user!.id }).select('title author isbn').lean(),
      WishlistItem.find({ userId: req.user!.id }).select('title author isbn').lean(),
    ]);

    if (abortController.signal.aborted || res.writableEnded) {
      return;
    }

    const libraryKeys = new Set(libraryBooks.map((b) => buildMatchKey(b.title, b.author)));
    const libraryIsbns = new Set(
      libraryBooks.map((b) => normalizeIsbn(b.isbn)).filter(Boolean)
    );
    const wishlistKeys = new Set(wishlistItems.map((w) => buildMatchKey(w.title, w.author)));
    const wishlistIsbns = new Set(
      wishlistItems.map((w) => normalizeIsbn(w.isbn)).filter(Boolean)
    );

    const results = candidates.map((candidate) => {
      const normIsbn = candidate.isbn ? normalizeIsbn(candidate.isbn) : '';
      const key = buildMatchKey(candidate.title, candidate.author);
      return {
        ...candidate,
        alreadyInLibrary: libraryKeys.has(key) || (Boolean(normIsbn) && libraryIsbns.has(normIsbn)),
        alreadyInWishlist:
          wishlistKeys.has(key) || (Boolean(normIsbn) && wishlistIsbns.has(normIsbn)),
      };
    });

    res.status(200).json({ results });
  } catch (err) {
    if (abortController.signal.aborted || (err as { name?: string })?.name === 'AbortError') {
      return;
    }
    throw err;
  } finally {
    res.off('close', handleClose);
  }
}

export async function listWishlist(req: Request, res: Response): Promise<void> {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const filter: Record<string, unknown> = { userId: req.user!.id };

  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: regex }, { author: regex }, { isbn: regex }];
  }

  const items = await WishlistItem.find(filter).sort({ createdAt: -1 });
  res.status(200).json({ items: items.map(serializeWishlistItem) });
}

export async function addToWishlist(req: Request, res: Response): Promise<void> {
  const parsed = createWishlistSchema.parse(req.body);
  const normalizedIsbn = parsed.isbn ? normalizeIsbn(parsed.isbn) : '';

  const existingItems = await WishlistItem.find({ userId: req.user!.id })
    .select('title author isbn')
    .lean();
  const targetKey = buildMatchKey(parsed.title, parsed.author);

  const duplicate = existingItems.find((item) => {
    if (normalizedIsbn && item.isbn && normalizeIsbn(item.isbn) === normalizedIsbn) {
      return true;
    }
    return buildMatchKey(item.title, item.author) === targetKey;
  });

  if (duplicate) {
    throw new AppError(409, 'WISHLIST_DUPLICATE', 'This book is already in your wishlist.');
  }

  const item = await WishlistItem.create({
    userId: req.user!.id,
    title: parsed.title,
    author: parsed.author,
    isbn: normalizedIsbn,
    totalPages: parsed.totalPages,
    coverImageUrl: parsed.coverImageUrl,
    summary: parsed.summary,
    notes: parsed.notes,
    publicationYear: parsed.publicationYear,
  });

  res.status(201).json({ item: serializeWishlistItem(item) });
}

export async function updateWishlistItem(req: Request, res: Response): Promise<void> {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid wishlist item identifier');
  }

  const { notes } = updateWishlistSchema.parse(req.body);
  const item = await WishlistItem.findOne({ _id: req.params.id, userId: req.user!.id });
  if (!item) {
    throw new AppError(404, 'WISHLIST_ITEM_NOT_FOUND', 'Wishlist item not found');
  }

  item.notes = notes;
  await item.save();

  res.status(200).json({ item: serializeWishlistItem(item) });
}

export async function deleteWishlistItem(req: Request, res: Response): Promise<void> {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid wishlist item identifier');
  }

  const deleted = await WishlistItem.findOneAndDelete({
    _id: req.params.id,
    userId: req.user!.id,
  });
  if (!deleted) {
    throw new AppError(404, 'WISHLIST_ITEM_NOT_FOUND', 'Wishlist item not found');
  }

  res.status(200).json({ ok: true });
}

export async function moveWishlistToLibrary(req: Request, res: Response): Promise<void> {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid wishlist item identifier');
  }

  const wishlistItem = await WishlistItem.findOne({
    _id: req.params.id,
    userId: req.user!.id,
  });
  if (!wishlistItem) {
    throw new AppError(404, 'WISHLIST_ITEM_NOT_FOUND', 'Wishlist item not found');
  }

  const parsed = moveWishlistToLibrarySchema.parse(req.body);
  const book = await createPersonalBookRecord(req.user!.id, parsed);

  await WishlistItem.deleteOne({ _id: wishlistItem._id, userId: req.user!.id });

  res.status(201).json({
    book,
    removedWishlistId: wishlistItem._id.toString(),
  });
}

import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, requireAuth } from '../middleware/auth.js';
import { Book } from '../models/Book.js';
import { Shelf } from '../models/Shelf.js';
import { serializeBook } from '../utils/bookProgress.js';
import { AppError } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

const shelfInputSchema = z.object({
  label: z.string().trim().max(140).optional().default(''),
  room: z.string().trim().max(60).optional().default(''),
  bookcase: z.string().trim().max(60).optional().default(''),
  shelfName: z.string().trim().max(60).optional().default(''),
});

function resolveShelfFields(input: z.infer<typeof shelfInputSchema>) {
  const parts = [input.room, input.bookcase, input.shelfName].filter((part) => part.length > 0);
  const label = input.label || parts.join(' / ');
  if (!label) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Provide a shelf label or at least one location field (Room, Bookcase, or Shelf)'
    );
  }
  return {
    label,
    labelLower: label.toLowerCase(),
    room: input.room,
    bookcase: input.bookcase,
    shelfName: input.shelfName,
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userObjectId = new mongoose.Types.ObjectId(req.user!.id);

    const [shelves, counts] = await Promise.all([
      Shelf.find({ userId: userObjectId }).sort({ labelLower: 1 }).lean(),
      Book.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { userId: userObjectId } },
        { $group: { _id: '$shelfId', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

    res.status(200).json({
      shelves: shelves.map((shelf) => ({
        id: shelf._id.toString(),
        label: shelf.label,
        room: shelf.room,
        bookcase: shelf.bookcase,
        shelfName: shelf.shelfName,
        bookCount: countMap.get(shelf._id.toString()) ?? 0,
        createdAt: shelf.createdAt,
        updatedAt: shelf.updatedAt,
      })),
    });
  })
);

router.get(
  '/:id/books',
  asyncHandler(async (req, res) => {
    const shelf = await Shelf.findOne({ _id: req.params.id, userId: req.user!.id }).lean();
    if (!shelf) {
      throw new AppError(404, 'SHELF_NOT_FOUND', 'Shelf not found');
    }

    const books = await Book.find({ userId: req.user!.id, shelfId: shelf._id })
      .populate('categoryId', 'name')
      .populate('shelfId', 'label')
      .sort({ title: 1 })
      .lean();

    res.status(200).json({
      shelf: {
        id: shelf._id.toString(),
        label: shelf.label,
        room: shelf.room,
        bookcase: shelf.bookcase,
        shelfName: shelf.shelfName,
        bookCount: books.length,
      },
      books: books.map((book) => serializeBook(book)),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = shelfInputSchema.parse(req.body);
    const fields = resolveShelfFields(parsed);

    const existing = await Shelf.findOne({
      userId: req.user!.id,
      labelLower: fields.labelLower,
    });
    if (existing) {
      throw new AppError(409, 'SHELF_EXISTS', `Shelf "${fields.label}" already exists`);
    }

    const shelf = await Shelf.create({
      userId: req.user!.id,
      ...fields,
    });

    res.status(201).json({
      shelf: {
        id: shelf._id.toString(),
        label: shelf.label,
        room: shelf.room,
        bookcase: shelf.bookcase,
        shelfName: shelf.shelfName,
        bookCount: 0,
        createdAt: shelf.createdAt,
        updatedAt: shelf.updatedAt,
      },
    });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const parsed = shelfInputSchema.parse(req.body);
    const fields = resolveShelfFields(parsed);

    const shelf = await Shelf.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!shelf) {
      throw new AppError(404, 'SHELF_NOT_FOUND', 'Shelf not found');
    }

    const duplicate = await Shelf.findOne({
      userId: req.user!.id,
      labelLower: fields.labelLower,
      _id: { $ne: shelf._id },
    });
    if (duplicate) {
      throw new AppError(409, 'SHELF_EXISTS', `Shelf "${fields.label}" already exists`);
    }

    shelf.label = fields.label;
    shelf.labelLower = fields.labelLower;
    shelf.room = fields.room;
    shelf.bookcase = fields.bookcase;
    shelf.shelfName = fields.shelfName;
    await shelf.save();

    const bookCount = await Book.countDocuments({
      userId: req.user!.id,
      shelfId: shelf._id,
    });

    res.status(200).json({
      shelf: {
        id: shelf._id.toString(),
        label: shelf.label,
        room: shelf.room,
        bookcase: shelf.bookcase,
        shelfName: shelf.shelfName,
        bookCount,
        createdAt: shelf.createdAt,
        updatedAt: shelf.updatedAt,
      },
    });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const shelf = await Shelf.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!shelf) {
      throw new AppError(404, 'SHELF_NOT_FOUND', 'Shelf not found');
    }

    const assignedCount = await Book.countDocuments({
      userId: req.user!.id,
      shelfId: shelf._id,
    });

    if (assignedCount > 0) {
      throw new AppError(
        409,
        'SHELF_IN_USE',
        `Cannot delete "${shelf.label}" because ${assignedCount} book${assignedCount === 1 ? ' is' : 's are'} stored on it. Move or remove those books first.`,
        { bookCount: assignedCount }
      );
    }

    await shelf.deleteOne();
    res.status(200).json({ ok: true });
  })
);

export default router;

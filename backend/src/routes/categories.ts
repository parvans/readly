import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, requireAuth } from '../middleware/auth.js';
import { Book } from '../models/Book.js';
import { Category } from '../models/Category.js';
import { AppError } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required')
    .max(80, 'Category name must be 80 characters or fewer'),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userObjectId = new mongoose.Types.ObjectId(req.user!.id);

    const [categories, counts] = await Promise.all([
      Category.find({ userId: userObjectId }).sort({ nameLower: 1 }).lean(),
      Book.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { userId: userObjectId } },
        { $group: { _id: '$categoryId', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

    res.status(200).json({
      categories: categories.map((cat) => ({
        id: cat._id.toString(),
        name: cat.name,
        bookCount: countMap.get(cat._id.toString()) ?? 0,
        createdAt: cat.createdAt,
        updatedAt: cat.updatedAt,
      })),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name } = categorySchema.parse(req.body);
    const nameLower = name.toLowerCase();

    const existing = await Category.findOne({ userId: req.user!.id, nameLower });
    if (existing) {
      throw new AppError(409, 'CATEGORY_EXISTS', `Category "${name}" already exists`);
    }

    const category = await Category.create({
      userId: req.user!.id,
      name,
      nameLower,
    });

    res.status(201).json({
      category: {
        id: category._id.toString(),
        name: category.name,
        bookCount: 0,
        createdAt: category.createdAt,
        updatedAt: category.updatedAt,
      },
    });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const { name } = categorySchema.parse(req.body);
    const nameLower = name.toLowerCase();

    const category = await Category.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }

    const duplicate = await Category.findOne({
      userId: req.user!.id,
      nameLower,
      _id: { $ne: category._id },
    });
    if (duplicate) {
      throw new AppError(409, 'CATEGORY_EXISTS', `Category "${name}" already exists`);
    }

    category.name = name;
    category.nameLower = nameLower;
    await category.save();

    const bookCount = await Book.countDocuments({
      userId: req.user!.id,
      categoryId: category._id,
    });

    res.status(200).json({
      category: {
        id: category._id.toString(),
        name: category.name,
        bookCount,
        createdAt: category.createdAt,
        updatedAt: category.updatedAt,
      },
    });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const category = await Category.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }

    const assignedCount = await Book.countDocuments({
      userId: req.user!.id,
      categoryId: category._id,
    });

    if (assignedCount > 0) {
      throw new AppError(
        409,
        'CATEGORY_IN_USE',
        `Cannot delete "${category.name}" because ${assignedCount} book${assignedCount === 1 ? ' is' : 's are'} assigned to it. Reassign or remove those books first.`,
        { bookCount: assignedCount }
      );
    }

    await category.deleteOne();
    res.status(200).json({ ok: true });
  })
);

export default router;

import { Router } from 'express';
import {
  createBook,
  deleteBook,
  getBook,
  listBooks,
  updateBook,
  updateBookProgress,
} from '../controllers/books.controller.js';
import { asyncHandler, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(listBooks));
router.post('/', asyncHandler(createBook));
router.get('/:id', asyncHandler(getBook));
router.patch('/:id', asyncHandler(updateBook));
router.patch('/:id/progress', asyncHandler(updateBookProgress));
router.delete('/:id', asyncHandler(deleteBook));

export default router;

import { Router } from 'express';
import {
  createShelf,
  deleteShelf,
  getShelfBooks,
  listShelves,
  updateShelf,
} from '../controllers/shelves.controller.js';
import { asyncHandler, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(listShelves));
router.get('/:id/books', asyncHandler(getShelfBooks));
router.post('/', asyncHandler(createShelf));
router.patch('/:id', asyncHandler(updateShelf));
router.delete('/:id', asyncHandler(deleteShelf));

export default router;

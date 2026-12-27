import { Router } from 'express';
import {
  addToWishlist,
  deleteWishlistItem,
  listWishlist,
  moveWishlistToLibrary,
  searchWishlistBooks,
  updateWishlistItem,
} from '../controllers/wishlist.controller.js';
import { asyncHandler, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.post('/search', asyncHandler(searchWishlistBooks));
router.get('/', asyncHandler(listWishlist));
router.post('/', asyncHandler(addToWishlist));
router.patch('/:id', asyncHandler(updateWishlistItem));
router.delete('/:id', asyncHandler(deleteWishlistItem));
router.post('/:id/move-to-library', asyncHandler(moveWishlistToLibrary));

export default router;

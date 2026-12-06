import { Router } from 'express';
import { createLoan, listLoans, returnLoan } from '../controllers/loans.controller.js';
import { asyncHandler, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(listLoans));
router.post('/', asyncHandler(createLoan));
router.post('/:id/return', asyncHandler(returnLoan));

export default router;

import { Router } from 'express';
import {
  forgotPassword,
  getProviders,
  googleOAuthCallback,
  login,
  logout,
  me,
  register,
  resetPassword,
  startGoogleOAuth,
} from '../controllers/auth.controller.js';
import { asyncHandler, requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/providers', getProviders);
router.get('/google', startGoogleOAuth);
router.get('/google/callback', asyncHandler(googleOAuthCallback));
router.post('/register', asyncHandler(register));
router.post('/login', asyncHandler(login));
router.post('/logout', logout);
router.get('/me', requireAuth, asyncHandler(me));
router.post('/forgot-password', asyncHandler(forgotPassword));
router.post('/reset-password', asyncHandler(resetPassword));

export default router;

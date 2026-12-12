import { z } from 'zod';

export const authSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(254),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, 'Invalid password reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

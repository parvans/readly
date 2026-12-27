import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env.local') });

const rawFrontendUrls = (process.env.FRONTEND_URL ?? 'http://localhost:3000')
  .split(',')
  .map((url) => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const primaryFrontendUrl = rawFrontendUrls[0] ?? 'http://localhost:3000';

function cleanSecretEnv(raw?: string): string {
  return (raw ?? '').trim().replace(/^['"]+|['"]+$/g, '').trim();
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  mongodbUri: cleanSecretEnv(process.env.MONGODB_URI),
  jwtSecret: cleanSecretEnv(
    process.env.JWT_SECRET ??
      (process.env.NODE_ENV === 'test' ? 'test-jwt-secret-key-at-least-32-chars' : '')
  ),
  frontendUrl: primaryFrontendUrl,
  allowedOrigins: rawFrontendUrls.length > 0 ? rawFrontendUrls : [primaryFrontendUrl],
  smtpHost: (process.env.SMTP_HOST ?? '').trim(),
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: (process.env.SMTP_USER ?? '').trim(),
  smtpPass: process.env.SMTP_PASS ?? '',
  smtpFrom: (process.env.SMTP_FROM ?? 'Readly <no-reply@readly.local>').trim(),
  googleClientId: cleanSecretEnv(process.env.GOOGLE_CLIENT_ID),
  googleClientSecret: cleanSecretEnv(process.env.GOOGLE_CLIENT_SECRET),
  googleRedirectUri: cleanSecretEnv(process.env.GOOGLE_REDIRECT_URI).replace(/\/+$/, ''),
  googleBooksApiKey: cleanSecretEnv(process.env.GOOGLE_BOOKS_API_KEY),
  googleGenerativeAiApiKey: cleanSecretEnv(process.env.GOOGLE_GENERATIVE_AI_API_KEY),
  wishlistLlmModel: cleanSecretEnv(process.env.WISHLIST_LLM_MODEL) || 'gemini-3-flash-preview',
};

export function assertServerEnv(): void {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is required');
  }
  if (!env.jwtSecret || env.jwtSecret.length < 16) {
    throw new Error('JWT_SECRET (at least 16 characters) is required');
  }
}

import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { assertServerEnv, env } from './config/env.js';

const app = createApp();

/**
 * Vercel Serverless handler for the Readly Express API.
 * Ensures environment validation and cached MongoDB connectivity before dispatching.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const isHealthCheck = req.url === '/api/health' || req.url?.startsWith('/api/health?');

  if (!isHealthCheck) {
    try {
      assertServerEnv();
      await connectDB(env.mongodbUri);
    } catch (err) {
      console.error('Serverless initialization failed:', err);
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: {
            code: 'SERVICE_UNAVAILABLE',
            message: 'Backend service is unavailable or database connection failed.',
          },
        })
      );
      return;
    }
  }

  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}

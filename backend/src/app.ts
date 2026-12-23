import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import * as helmetModule from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.route.js';
import bookRoutes from './routes/books.route.js';
import categoryRoutes from './routes/categories.route.js';
import loanRoutes from './routes/loans.route.js';
import shelfRoutes from './routes/shelves.route.js';

const helmet =
  typeof helmetModule === 'function'
    ? (helmetModule as unknown as () => express.RequestHandler)
    : helmetModule.default;

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'readly-backend' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/shelves', shelfRoutes);
  app.use('/api/books', bookRoutes);
  app.use('/api/loans', loanRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  app.use(errorHandler);

  return app;
}

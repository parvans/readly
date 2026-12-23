import http from 'node:http';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as db from '../src/config/db.js';
import { env } from '../src/config/env.js';
import handler from '../src/serverless.js';

function createServerlessServer() {
  return http.createServer((req, res) => {
    void handler(
      req as unknown as Parameters<typeof handler>[0],
      res as unknown as Parameters<typeof handler>[1]
    );
  });
}

describe('Vercel serverless handler', () => {
  const originalUri = env.mongodbUri;
  const originalJwt = env.jwtSecret;

  afterEach(() => {
    env.mongodbUri = originalUri;
    env.jwtSecret = originalJwt;
    vi.restoreAllMocks();
  });

  it('serves /api/health without requiring a database connection', async () => {
    const connectSpy = vi.spyOn(db, 'connectDB');
    const server = createServerlessServer();

    const res = await request(server).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', service: 'readly-backend' });
    expect(connectSpy).not.toHaveBeenCalled();
  });

  it('connects to MongoDB on API routes and returns 503 if initialization fails', async () => {
    env.mongodbUri = 'mongodb://localhost:27017/readly-test';
    env.jwtSecret = 'test-jwt-secret-key-at-least-32-chars';

    const connectSpy = vi.spyOn(db, 'connectDB').mockRejectedValueOnce(new Error('Atlas blocked'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const server = createServerlessServer();

    const failRes = await request(server).get('/api/auth/providers');
    expect(connectSpy).toHaveBeenCalledWith('mongodb://localhost:27017/readly-test');
    expect(failRes.status).toBe(503);
    expect(failRes.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(errorSpy).toHaveBeenCalled();

    connectSpy.mockResolvedValueOnce(undefined as never);
    const okRes = await request(server).get('/api/auth/providers');
    expect(okRes.status).toBe(200);
    expect(okRes.body).toHaveProperty('google');
  });
});

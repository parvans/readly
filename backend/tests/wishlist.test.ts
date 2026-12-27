import fs from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Book } from '../src/models/Book.js';
import { Category } from '../src/models/Category.js';
import { Shelf } from '../src/models/Shelf.js';
import { User } from '../src/models/User.js';
import { WishlistItem } from '../src/models/WishlistItem.js';

const { generateTextMock } = vi.hoisted(() => ({
  generateTextMock: vi.fn(),
}));

vi.mock('ai', async () => {
  const actual = await vi.importActual<typeof import('ai')>('ai');
  return {
    ...actual,
    generateText: generateTextMock,
  };
});

let mongoServer: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  const systemBinary = fs.existsSync('/opt/homebrew/bin/mongod')
    ? '/opt/homebrew/bin/mongod'
    : undefined;

  mongoServer = await MongoMemoryServer.create({
    binary: systemBinary ? { systemBinary } : undefined,
  });
  await connectDB(mongoServer.getUri());
});

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Shelf.deleteMany({}),
    Book.deleteMany({}),
    WishlistItem.deleteMany({}),
  ]);
  generateTextMock.mockReset();
  env.aiGatewayApiKey = 'test-gateway-key';
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function registerAgent(email = 'wishlist@example.com') {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ email, password: 'password123' }).expect(201);
  return agent;
}

describe('Book Wishlist API & LLM Search', () => {
  it('enforces authentication on wishlist endpoints', async () => {
    await request(app).get('/api/wishlist').expect(401);
    await request(app).post('/api/wishlist/search').send({ query: 'Dune' }).expect(401);
  });

  it('returns 503 when AI Gateway credentials are not configured', async () => {
    env.aiGatewayApiKey = '';
    const origOidc = process.env.VERCEL_OIDC_TOKEN;
    delete process.env.VERCEL_OIDC_TOKEN;

    const agent = await registerAgent();
    const res = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('LLM_NOT_CONFIGURED');

    if (origOidc !== undefined) process.env.VERCEL_OIDC_TOKEN = origOidc;
  });

  it('distinguishes invalid API key, missing credentials, and model errors with diagnostics', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const agent = await registerAgent();

    generateTextMock.mockRejectedValueOnce(
      new Error('AI Gateway authentication failed: Invalid API key or token.')
    );
    const invalidKeyRes = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(invalidKeyRes.status).toBe(503);
    expect(invalidKeyRes.body.error.code).toBe('LLM_NOT_CONFIGURED');
    expect(invalidKeyRes.body.error.message).toMatch(/rejected by Vercel AI Gateway/i);

    generateTextMock.mockRejectedValueOnce(
      new Error('AI Gateway authentication failed: No authentication provided.')
    );
    const noAuthRes = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(noAuthRes.status).toBe(503);
    expect(noAuthRes.body.error.message).toMatch(/No AI Gateway credentials reached the backend/i);

    const modelErr = Object.assign(new Error('Model not found'), { name: 'GatewayModelNotFoundError' });
    generateTextMock.mockRejectedValueOnce(modelErr);
    const modelRes = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(modelRes.status).toBe(502);
    expect(modelRes.body.error.code).toBe('LLM_SEARCH_FAILED');
    expect(errorSpy).toHaveBeenCalledTimes(3);
  });

  it('maps production GatewayError unauthenticated wrapper and other Gateway errors accurately', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const agent = await registerAgent('wishlist-diag@example.com');

    const origModel = env.wishlistLlmModel;
    try {
      env.wishlistLlmModel = 'gemini-3-flash';
      const missingPrefixRes = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
      expect(missingPrefixRes.status).toBe(502);
      expect(missingPrefixRes.body.error.message).toMatch(/provider\/model/i);
    } finally {
      env.wishlistLlmModel = origModel;
    }

    const prodWrappedAuthErr = Object.assign(
      new Error(
        'Unauthenticated. Configure AI_GATEWAY_API_KEY or use a provider module. Learn more: https://ai-sdk.dev/unauthenticated-ai-gateway'
      ),
      { name: 'GatewayError' }
    );
    generateTextMock.mockRejectedValueOnce(prodWrappedAuthErr);
    const prodAuthRes = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(prodAuthRes.status).toBe(503);
    expect(prodAuthRes.body.error.code).toBe('LLM_NOT_CONFIGURED');
    expect(prodAuthRes.body.error.message).toMatch(/AI_GATEWAY_API_KEY is set on the backend/i);

    env.aiGatewayApiKey = 'AIzaSyFakeGoogleKeyExample12345';
    generateTextMock.mockRejectedValueOnce(prodWrappedAuthErr);
    const googleKeyRes = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(googleKeyRes.status).toBe(503);
    expect(googleKeyRes.body.error.code).toBe('LLM_NOT_CONFIGURED');
    expect(googleKeyRes.body.error.message).toMatch(/Google Gemini API key/i);
    env.aiGatewayApiKey = 'test-gateway-key';

    const verificationErr = Object.assign(
      new Error('AI Gateway requires a valid payment method to unlock free credits'),
      { name: 'GatewayInternalServerError', statusCode: 403, type: 'customer_verification_required' }
    );
    generateTextMock.mockRejectedValueOnce(verificationErr);
    const verifyRes = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(verifyRes.status).toBe(502);
    expect(verifyRes.body.error.code).toBe('LLM_SEARCH_FAILED');
    expect(verifyRes.body.error.message).toMatch(/team verification/i);

    const retryWrappedRateLimit = Object.assign(new Error('Failed after 3 attempts.'), {
      name: 'AI_RetryError',
      lastError: Object.assign(new Error('Rate limit exceeded'), {
        name: 'GatewayRateLimitError',
        statusCode: 429,
      }),
    });
    generateTextMock.mockRejectedValueOnce(retryWrappedRateLimit);
    const rateRes = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(rateRes.status).toBe(502);
    expect(rateRes.body.error.message).toMatch(/429/);

    const unknownProviderErr = Object.assign(new Error('Provider rejected JSON schema mode'), {
      name: 'GatewayInvalidRequestError',
      statusCode: 400,
    });
    generateTextMock.mockRejectedValueOnce(unknownProviderErr);
    const badReqRes = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(badReqRes.status).toBe(502);
    expect(badReqRes.body.error.message).toMatch(/Provider rejected JSON schema mode/);
  });

  it('searches books strictly via LLM, keeps wishlist isolated from collection, moves cleanly, and supports deletes', async () => {
    const agent = await registerAgent();

    const catRes = await agent.post('/api/categories').send({ name: 'Sci-Fi' }).expect(201);
    const shelfRes = await agent.post('/api/shelves').send({ label: 'Living Room - Top' }).expect(201);
    const categoryId = catRes.body.category.id as string;
    const shelfId = shelfRes.body.shelf.id as string;

    generateTextMock.mockResolvedValue({
      output: {
        books: [
          {
            title: 'Piranesi',
            author: 'Susanna Clarke',
            isbn: '978-1-63557-563-7',
            totalPages: 272,
            publicationYear: 2020,
            summary: 'A mysterious labyrinthine house filled with statues and tides.',
          },
          {
            title: 'The Left Hand of Darkness',
            author: 'Ursula K. Le Guin',
            isbn: 'invalid-isbn-999',
            totalPages: 304,
            publicationYear: 1969,
            summary: 'An envoy visits the winter world of Gethen.',
          },
        ],
      },
    });

    // 1. LLM search
    const searchRes = await agent.post('/api/wishlist/search').send({ query: 'labyrinth fantasy' });
    expect(searchRes.status).toBe(200);
    expect(generateTextMock).toHaveBeenCalledTimes(1);
    expect(searchRes.body.results).toEqual([
      {
        title: 'Piranesi',
        author: 'Susanna Clarke',
        isbn: '9781635575637',
        totalPages: 272,
        publicationYear: 2020,
        summary: 'A mysterious labyrinthine house filled with statues and tides.',
        alreadyInLibrary: false,
        alreadyInWishlist: false,
      },
      {
        title: 'The Left Hand of Darkness',
        author: 'Ursula K. Le Guin',
        isbn: '',
        totalPages: 304,
        publicationYear: 1969,
        summary: 'An envoy visits the winter world of Gethen.',
        alreadyInLibrary: false,
        alreadyInWishlist: false,
      },
    ]);

    // 2. Add Piranesi to wishlist
    const addRes = await agent.post('/api/wishlist').send(searchRes.body.results[0]).expect(201);
    const wishlistId = addRes.body.item.id as string;
    expect(addRes.body.item.title).toBe('Piranesi');

    // Duplicate wishlist save blocked
    await agent.post('/api/wishlist').send(searchRes.body.results[0]).expect(409);

    // 3. Wishlisted book MUST NOT appear in personal Book collection
    const libraryBeforeMove = await agent.get('/api/books').expect(200);
    expect(libraryBeforeMove.body.books).toHaveLength(0);
    expect(libraryBeforeMove.body.kpis.totalBooks).toBe(0);

    // Search reflects alreadyInWishlist = true
    const searchAfterAdd = await agent
      .post('/api/wishlist/search')
      .send({ query: 'labyrinth fantasy' })
      .expect(200);
    expect(searchAfterAdd.body.results[0].alreadyInWishlist).toBe(true);
    expect(searchAfterAdd.body.results[0].alreadyInLibrary).toBe(false);

    // Update note on wishlist item
    const patchRes = await agent
      .patch(`/api/wishlist/${wishlistId}`)
      .send({ notes: 'Hardcover edition' })
      .expect(200);
    expect(patchRes.body.item.notes).toBe('Hardcover edition');

    // 4. Move from wishlist to personal library -> removes from wishlist and adds to Book collection
    const moveRes = await agent
      .post(`/api/wishlist/${wishlistId}/move-to-library`)
      .send({
        title: 'Piranesi',
        author: 'Susanna Clarke',
        isbn: '9781635575637',
        totalPages: 272,
        currentPage: 0,
        coverImageUrl: '',
        categoryId,
        shelfId,
      })
      .expect(201);

    expect(moveRes.body.removedWishlistId).toBe(wishlistId);
    expect(moveRes.body.book.title).toBe('Piranesi');
    const createdBookId = moveRes.body.book.id as string;

    const wishlistAfterMove = await agent.get('/api/wishlist').expect(200);
    expect(wishlistAfterMove.body.items).toHaveLength(0);

    const libraryAfterMove = await agent.get('/api/books').expect(200);
    expect(libraryAfterMove.body.books).toHaveLength(1);
    expect(libraryAfterMove.body.kpis.totalBooks).toBe(1);

    // Search now reflects alreadyInLibrary = true and alreadyInWishlist = false
    const searchAfterMove = await agent
      .post('/api/wishlist/search')
      .send({ query: 'labyrinth fantasy' })
      .expect(200);
    expect(searchAfterMove.body.results[0].alreadyInLibrary).toBe(true);
    expect(searchAfterMove.body.results[0].alreadyInWishlist).toBe(false);

    // 5. Delete book from personal collection
    await agent.delete(`/api/books/${createdBookId}`).expect(200);
    const libraryAfterDelete = await agent.get('/api/books').expect(200);
    expect(libraryAfterDelete.body.books).toHaveLength(0);
    expect(libraryAfterDelete.body.kpis.totalBooks).toBe(0);

    // Also verify deleting directly from wishlist
    const secondAdd = await agent.post('/api/wishlist').send(searchRes.body.results[1]).expect(201);
    await agent.delete(`/api/wishlist/${secondAdd.body.item.id}`).expect(200);
    const finalWishlist = await agent.get('/api/wishlist').expect(200);
    expect(finalWishlist.body.items).toHaveLength(0);
  });
});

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
import { clearLlmBookSearchCache } from '../src/utils/llmBookSearch.js';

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
  clearLlmBookSearchCache();
  env.googleGenerativeAiApiKey = 'test-google-ai-key';
  env.wishlistLlmModel = 'gemini-3-flash';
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

  it('returns 503 when GOOGLE_GENERATIVE_AI_API_KEY is not configured', async () => {
    env.googleGenerativeAiApiKey = '';
    const origKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;

    const agent = await registerAgent();
    const res = await agent.post('/api/wishlist/search').send({ query: 'Dune' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('LLM_NOT_CONFIGURED');
    expect(res.body.error.message).toMatch(/GOOGLE_GENERATIVE_AI_API_KEY/i);

    if (origKey !== undefined) process.env.GOOGLE_GENERATIVE_AI_API_KEY = origKey;
  });

  it('strips leftover google/ model prefix and distinguishes auth, model, quota, and retry-wrapped errors', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const agent = await registerAgent();

    env.wishlistLlmModel = 'google/gemini-3-flash';
    generateTextMock.mockResolvedValueOnce({ output: { books: [] } });
    await agent.post('/api/wishlist/search').send({ query: 'Dune prefix' }).expect(200);
    const passedModel = generateTextMock.mock.calls[0]?.[0]?.model as { modelId?: string };
    expect(passedModel?.modelId).toBe('gemini-3-flash');
    env.wishlistLlmModel = 'gemini-3-flash';

    generateTextMock.mockRejectedValueOnce(
      Object.assign(new Error('API key not valid. Please pass a valid API key.'), {
        name: 'AI_APICallError',
        statusCode: 400,
      })
    );
    const invalidKeyRes = await agent.post('/api/wishlist/search').send({ query: 'Dune invalid key' });
    expect(invalidKeyRes.status).toBe(503);
    expect(invalidKeyRes.body.error.code).toBe('LLM_NOT_CONFIGURED');
    expect(invalidKeyRes.body.error.message).toMatch(/GOOGLE_GENERATIVE_AI_API_KEY/i);

    generateTextMock.mockRejectedValueOnce(
      Object.assign(new Error('models/gemini-3-flash is not found for API version v1beta'), {
        name: 'AI_APICallError',
        statusCode: 404,
      })
    );
    const modelRes = await agent.post('/api/wishlist/search').send({ query: 'Dune missing model' });
    expect(modelRes.status).toBe(502);
    expect(modelRes.body.error.code).toBe('LLM_SEARCH_FAILED');
    expect(modelRes.body.error.message).toMatch(/gemini-3-flash/i);

    const retryWrappedQuota = Object.assign(new Error('Failed after 3 attempts.'), {
      name: 'AI_RetryError',
      lastError: Object.assign(new Error('Quota exceeded for quota metric'), {
        name: 'AI_APICallError',
        statusCode: 429,
      }),
    });
    generateTextMock.mockRejectedValueOnce(retryWrappedQuota);
    const quotaRes = await agent.post('/api/wishlist/search').send({ query: 'Dune quota' });
    expect(quotaRes.status).toBe(502);
    expect(quotaRes.body.error.message).toMatch(/rate limit|quota/i);

    expect(errorSpy).toHaveBeenCalledTimes(3);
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
            coverImageUrl: 'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg',
            summary: 'A mysterious labyrinthine house filled with statues and tides.',
          },
          {
            title: 'The Left Hand of Darkness',
            author: 'Ursula K. Le Guin',
            isbn: 'invalid-isbn-999',
            totalPages: 304,
            publicationYear: 1969,
            coverImageUrl: 'ftp://invalid.example.com/cover.jpg',
            summary: 'An envoy visits the winter world of Gethen.',
          },
        ],
      },
    });

    // 1. LLM search (passes latency settings, thinkingConfig, abortSignal, and caches repeat calls)
    const searchRes = await agent.post('/api/wishlist/search').send({ query: 'labyrinth fantasy' });
    expect(searchRes.status).toBe(200);
    expect(generateTextMock).toHaveBeenCalledTimes(1);
    const firstCallArgs = generateTextMock.mock.calls[0]?.[0] as {
      maxOutputTokens?: number;
      temperature?: number;
      maxRetries?: number;
      abortSignal?: AbortSignal;
      providerOptions?: { google?: { thinkingConfig?: { thinkingLevel?: string } } };
    };
    expect(firstCallArgs.maxOutputTokens).toBe(900);
    expect(firstCallArgs.temperature).toBe(0.2);
    expect(firstCallArgs.maxRetries).toBe(1);
    expect(firstCallArgs.abortSignal).toBeInstanceOf(AbortSignal);
    expect(firstCallArgs.providerOptions?.google?.thinkingConfig?.thinkingLevel).toBe('minimal');
    expect(searchRes.body.results).toEqual([
      {
        title: 'Piranesi',
        author: 'Susanna Clarke',
        isbn: '9781635575637',
        totalPages: 272,
        publicationYear: 2020,
        coverImageUrl: 'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg',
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
        coverImageUrl: '',
        summary: 'An envoy visits the winter world of Gethen.',
        alreadyInLibrary: false,
        alreadyInWishlist: false,
      },
    ]);

    // 2. Add Piranesi to wishlist
    const addRes = await agent.post('/api/wishlist').send(searchRes.body.results[0]).expect(201);
    const wishlistId = addRes.body.item.id as string;
    expect(addRes.body.item.title).toBe('Piranesi');
    expect(addRes.body.item.coverImageUrl).toBe(
      'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg'
    );

    // Duplicate wishlist save blocked
    await agent.post('/api/wishlist').send(searchRes.body.results[0]).expect(409);

    // 3. Wishlisted book MUST NOT appear in personal Book collection
    const libraryBeforeMove = await agent.get('/api/books').expect(200);
    expect(libraryBeforeMove.body.books).toHaveLength(0);
    expect(libraryBeforeMove.body.kpis.totalBooks).toBe(0);

    // Search reflects alreadyInWishlist = true via fresh DB check without calling LLM again (cached)
    const searchAfterAdd = await agent
      .post('/api/wishlist/search')
      .send({ query: 'labyrinth fantasy' })
      .expect(200);
    expect(generateTextMock).toHaveBeenCalledTimes(1);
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
        coverImageUrl: searchRes.body.results[0].coverImageUrl,
        categoryId,
        shelfId,
      })
      .expect(201);

    expect(moveRes.body.removedWishlistId).toBe(wishlistId);
    expect(moveRes.body.book.title).toBe('Piranesi');
    expect(moveRes.body.book.coverImageUrl).toBe(
      'https://covers.openlibrary.org/b/isbn/9781635575637-L.jpg'
    );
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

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
import {
  getAlternateIsbn,
  isValidIsbn,
  lookupBookMetadataByIsbn,
  normalizeIsbn,
} from '../src/utils/isbnLookup.js';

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

const originalGeminiApiKey = env.geminiApiKey;
const originalGeminiModel = env.geminiModel;

beforeEach(async () => {
  env.geminiApiKey = 'test-gemini-api-key';
  env.geminiModel = 'gemini-2.5-flash';
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Shelf.deleteMany({}),
    Book.deleteMany({}),
  ]);
});

afterEach(() => {
  env.geminiApiKey = originalGeminiApiKey;
  env.geminiModel = originalGeminiModel;
  vi.restoreAllMocks();
});

describe('ISBN normalization & validation', () => {
  it('normalizes hyphens/spaces and validates ISBN-10 and ISBN-13 check digits', () => {
    expect(normalizeIsbn('978-1-4493-7332-0')).toBe('9781449373320');
    expect(normalizeIsbn('0-306-40615-x')).toBe('030640615X');

    expect(isValidIsbn('9781449373320')).toBe(true);
    expect(isValidIsbn('0306406152')).toBe(true);
    expect(isValidIsbn('043942089X')).toBe(true);

    expect(isValidIsbn('9781449373321')).toBe(false);
    expect(isValidIsbn('0306406153')).toBe(false);
    expect(isValidIsbn('not-an-isbn')).toBe(false);
  });
});

function makeGeminiResponse(payload: unknown): Response {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text }],
          },
        },
      ],
    }),
    { status: 200 }
  );
}

describe('lookupBookMetadataByIsbn', () => {
  it('returns normalized Google Books data when complete and upgrades http cover URLs', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            {
              volumeInfo: {
                title: 'Designing Data-Intensive Applications',
                authors: ['Martin Kleppmann'],
                pageCount: 616,
                imageLinks: {
                  thumbnail: 'http://books.google.com/books/content?id=123',
                },
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const result = await lookupBookMetadataByIsbn('978-1-4493-7332-0');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      isbn: '9781449373320',
      title: 'Designing Data-Intensive Applications',
      author: 'Martin Kleppmann',
      totalPages: 616,
      coverImageUrl: 'https://books.google.com/books/content?id=123',
      source: 'google_books',
    });
  });

  it('merges partial fields across multiple Google Books items without calling Gemini when complete', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            { volumeInfo: { title: 'Atomic Habits', authors: ['James Clear'] } },
            {
              volumeInfo: {
                title: 'Atomic Habits',
                pageCount: 320,
                imageLinks: { large: 'https://books.google.com/books/content?id=atomic' },
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const result = await lookupBookMetadataByIsbn('9780735211292');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      isbn: '9780735211292',
      title: 'Atomic Habits',
      author: 'James Clear',
      totalPages: 320,
      coverImageUrl: 'https://books.google.com/books/content?id=atomic',
      source: 'google_books',
    });
  });

  it('merges missing pageCount and verified cover from Gemini LLM when Google Books is partial', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                volumeInfo: {
                  title: 'Dune',
                  authors: ['Frank Herbert'],
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        makeGeminiResponse(
          '```json\n' +
            JSON.stringify({
              found: true,
              title: 'Dune',
              author: 'Frank Herbert',
              totalPages: 412,
              coverImageUrl: 'http://covers.example.com/dune.jpg',
            }) +
            '\n```'
        )
      )
      .mockResolvedValueOnce(
        new Response(null, { status: 200, headers: { 'content-type': 'image/jpeg' } })
      );

    const result = await lookupBookMetadataByIsbn('9780441172719');
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    const [geminiUrl, geminiInit] = fetchSpy.mock.calls[1]!;
    expect(String(geminiUrl)).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'
    );
    expect((geminiInit?.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'test-gemini-api-key'
    );
    expect(JSON.parse(String(geminiInit?.body))).toMatchObject({
      tools: [{ google_search: {} }],
    });

    expect(fetchSpy.mock.calls[2]?.[0]).toBe('https://covers.example.com/dune.jpg');
    expect(fetchSpy.mock.calls[2]?.[1]).toMatchObject({ method: 'HEAD' });

    expect(result).toEqual({
      isbn: '9780441172719',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 412,
      coverImageUrl: 'https://covers.example.com/dune.jpg',
      source: 'merged',
    });
  });

  it('falls back to Gemini LLM when Google Books returns no items and supports GET fallback on 405 HEAD', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalItems: 0 }), { status: 200 }))
      .mockResolvedValueOnce(
        makeGeminiResponse({
          found: true,
          title: '1984',
          author: 'George Orwell',
          totalPages: 328,
          coverImageUrl: 'https://covers.example.com/1984.png',
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(
        new Response(null, { status: 200, headers: { 'content-type': 'image/png' } })
      );

    const result = await lookupBookMetadataByIsbn('9780141036144');
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    expect(fetchSpy.mock.calls[3]?.[1]).toMatchObject({ method: 'GET' });
    expect(result).toEqual({
      isbn: '9780141036144',
      title: '1984',
      author: 'George Orwell',
      totalPages: 328,
      coverImageUrl: 'https://covers.example.com/1984.png',
      source: 'llm',
    });
  });

  it('discards unverified, non-image, or private LLM cover URLs while keeping valid totalPages', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ volumeInfo: { title: 'Deep Work', authors: ['Cal Newport'] } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        makeGeminiResponse({
          found: true,
          title: 'Deep Work',
          author: 'Cal Newport',
          totalPages: 304,
          coverImageUrl: 'https://store.example.com/book-page',
        })
      )
      .mockResolvedValueOnce(
        new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } })
      );

    const result = await lookupBookMetadataByIsbn('9781455586691');
    expect(result).toEqual({
      isbn: '9781455586691',
      title: 'Deep Work',
      author: 'Cal Newport',
      totalPages: 304,
      coverImageUrl: '',
      source: 'merged',
    });

    // Private/localhost URLs must not even be fetched
    const localFetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ volumeInfo: { title: 'Deep Work', authors: ['Cal Newport'] } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        makeGeminiResponse({
          found: true,
          title: 'Deep Work',
          author: 'Cal Newport',
          totalPages: 304,
          coverImageUrl: 'http://localhost:8080/secret.png',
        })
      );

    const localResult = await lookupBookMetadataByIsbn('9781455586691');
    expect(localFetchSpy).toHaveBeenCalledTimes(2);
    expect(localResult.coverImageUrl).toBe('');
  });

  it('ignores mismatched Gemini LLM book suggestions when Google Books already gave title/author', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                volumeInfo: {
                  title: 'Deep Work',
                  authors: ['Cal Newport'],
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        makeGeminiResponse({
          found: true,
          title: 'Completely Different Book',
          author: 'Wrong Author',
          totalPages: 999,
          coverImageUrl: 'https://covers.example.com/wrong.jpg',
        })
      );

    const result = await lookupBookMetadataByIsbn('9781455586691');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      isbn: '9781455586691',
      title: 'Deep Work',
      author: 'Cal Newport',
      totalPages: null,
      coverImageUrl: '',
      source: 'google_books',
    });
  });

  it('skips Gemini LLM gracefully when GEMINI_API_KEY is not configured', async () => {
    env.geminiApiKey = '';

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ volumeInfo: { title: 'Atomic Habits', authors: ['James Clear'] } }],
          }),
          { status: 200 }
        )
      );

    const partialResult = await lookupBookMetadataByIsbn('9780735211292');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(partialResult).toEqual({
      isbn: '9780735211292',
      title: 'Atomic Habits',
      author: 'James Clear',
      totalPages: null,
      coverImageUrl: '',
      source: 'google_books',
    });

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('network down'));
    await expect(lookupBookMetadataByIsbn('9780735211292')).rejects.toMatchObject({
      statusCode: 502,
      code: 'LOOKUP_FAILED',
    });
  });

  it('throws 404 when neither Google Books nor Gemini finds a match and 502 when all services fail', async () => {
    expect(getAlternateIsbn('9780141036144')).toBe('0141036141');
    expect(getAlternateIsbn('0141036141')).toBe('9780141036144');

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalItems: 0 }), { status: 200 }))
      .mockResolvedValueOnce(
        makeGeminiResponse({
          found: false,
          title: '',
          author: '',
          totalPages: null,
          coverImageUrl: '',
        })
      );

    await expect(lookupBookMetadataByIsbn('9780141036144')).rejects.toMatchObject({
      statusCode: 404,
      code: 'ISBN_NOT_FOUND',
    });

    vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(new Response('Server Error', { status: 500 }));

    await expect(lookupBookMetadataByIsbn('9780141036144')).rejects.toMatchObject({
      statusCode: 502,
      code: 'LOOKUP_FAILED',
    });
  });

  it('keeps non-Latin Unicode tokens intact and skips LLM cover check when Google Books already has cover or LLM mismatches', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                volumeInfo: {
                  title: 'ജ്വലിക്കുന്ന മനസ്സുകള്‍‍',
                  authors: ['Abdulkalam A P J'],
                  pageCount: 112,
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        makeGeminiResponse({
          found: true,
          title: 'Jwalikkunna Manassukal',
          author: 'A P J Abdul Kalam',
          totalPages: 112,
          coverImageUrl: 'https://covers.example.com/wrong-script.jpg',
        })
      );

    const result = await lookupBookMetadataByIsbn('9788126405121');
    // Must not fetch cover URL when cross-script title is incompatible with Google Books
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      isbn: '9788126405121',
      title: 'ജ്വലിക്കുന്ന മനസ്സുകള്‍‍',
      author: 'Abdulkalam A P J',
      totalPages: 112,
      coverImageUrl: '',
      source: 'google_books',
    });
  });
});

describe('GET /api/books/lookup/:isbn', () => {
  it('enforces auth, validates ISBN, returns metadata, and detects existing duplicate ISBNs', async () => {
    await request(app).get('/api/books/lookup/9781449373320').expect(401);

    const agent = request.agent(app);
    await agent
      .post('/api/auth/register')
      .send({ email: 'scanner@example.com', password: 'password123' })
      .expect(201);

    const invalidRes = await agent.get('/api/books/lookup/12345');
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');

    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            items: [
              {
                volumeInfo: {
                  title: 'Designing Data-Intensive Applications',
                  authors: ['Martin Kleppmann'],
                  pageCount: 616,
                  imageLinks: { thumbnail: 'https://example.com/ddia.jpg' },
                },
              },
            ],
          }),
          { status: 200 }
        )
    );

    const firstLookup = await agent.get('/api/books/lookup/978-1-4493-7332-0');
    expect(firstLookup.status).toBe(200);
    expect(firstLookup.body).toEqual({
      book: {
        isbn: '9781449373320',
        title: 'Designing Data-Intensive Applications',
        author: 'Martin Kleppmann',
        totalPages: 616,
        coverImageUrl: 'https://example.com/ddia.jpg',
        source: 'google_books',
      },
      existingBook: null,
    });

    const cat = (await agent.post('/api/categories').send({ name: 'Tech' })).body.category;
    const shelf = (await agent.post('/api/shelves').send({ label: 'Desk' })).body.shelf;
    const created = (
      await agent.post('/api/books').send({
        title: 'Designing Data-Intensive Applications',
        author: 'Martin Kleppmann',
        isbn: '978-1-4493-7332-0',
        totalPages: 616,
        categoryId: cat.id,
        shelfId: shelf.id,
      })
    ).body.book;

    const secondLookup = await agent.get('/api/books/lookup/9781449373320');
    expect(secondLookup.status).toBe(200);
    expect(secondLookup.body.existingBook).toEqual({
      id: created.id,
      title: 'Designing Data-Intensive Applications',
    });
  });
});

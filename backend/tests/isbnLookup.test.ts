import fs from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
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

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Shelf.deleteMany({}),
    Book.deleteMany({}),
  ]);
});

afterEach(() => {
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

  it('merges missing pageCount and cover from Open Library when Google Books is partial', async () => {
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
        new Response(
          JSON.stringify({
            'ISBN:9780441172719': {
              title: 'Dune',
              authors: [{ name: 'Frank Herbert' }],
              number_of_pages: 412,
              cover: { large: 'https://covers.openlibrary.org/b/id/1-L.jpg' },
            },
          }),
          { status: 200 }
        )
      );

    const result = await lookupBookMetadataByIsbn('9780441172719');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      isbn: '9780441172719',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 412,
      coverImageUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
      source: 'merged',
    });
  });

  it('falls back to Open Library when Google Books returns no items', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalItems: 0 }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            'ISBN:9780141036144': {
              title: '1984',
              authors: [{ name: 'George Orwell' }],
              number_of_pages: 328,
              cover: { medium: 'https://covers.openlibrary.org/b/id/2-M.jpg' },
            },
          }),
          { status: 200 }
        )
      );

    const result = await lookupBookMetadataByIsbn('9780141036144');
    expect(result).toEqual({
      isbn: '9780141036144',
      title: '1984',
      author: 'George Orwell',
      totalPages: 328,
      coverImageUrl: 'https://covers.openlibrary.org/b/id/2-M.jpg',
      source: 'open_library',
    });
  });

  it('throws 404 when neither API finds a match and 502 when all APIs fail', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalItems: 0 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }))
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ docs: [] }), { status: 200 }));

    await expect(lookupBookMetadataByIsbn('9780141036144')).rejects.toMatchObject({
      statusCode: 404,
      code: 'ISBN_NOT_FOUND',
    });

    vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(new Response('Server Error', { status: 500 }))
      .mockResolvedValueOnce(new Response('Server Error', { status: 502 }))
      .mockResolvedValueOnce(new Response('Server Error', { status: 503 }));

    await expect(lookupBookMetadataByIsbn('9780141036144')).rejects.toMatchObject({
      statusCode: 502,
      code: 'LOOKUP_FAILED',
    });
  });

  it('merges partial fields across multiple Google Books items and falls back to Open Library Edition, Search & Covers', async () => {
    expect(getAlternateIsbn('9780141036144')).toBe('0141036141');
    expect(getAlternateIsbn('0141036141')).toBe('9780141036144');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // 1. Google Books returns item[0] with title/author only, item[1] with pageCount
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { volumeInfo: { title: 'Atomic Habits', authors: ['James Clear'] } },
              { volumeInfo: { title: 'Atomic Habits', pageCount: 320 } },
            ],
          }),
          { status: 200 }
        )
      )
      // 2. Open Library /api/books returns ISBN-10 stub with no pages or cover
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            'ISBN:0735211299': {
              title: 'Atomic Habits',
              authors: [{ name: 'James Clear' }],
            },
          }),
          { status: 200 }
        )
      )
      // 3. Open Library /isbn/:isbn.json returns 404
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      // 4. Open Library /search.json returns matching isbn + number_of_pages_median
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            docs: [
              {
                title: 'Atomic Habits',
                isbn: ['9780735211292'],
                number_of_pages_median: 320,
              },
            ],
          }),
          { status: 200 }
        )
      )
      // 5. Open Library Covers HEAD returns 200 OK
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await lookupBookMetadataByIsbn('9780735211292');
    expect(fetchSpy).toHaveBeenCalledTimes(5);
    expect(String(fetchSpy.mock.calls[1]?.[0])).toContain('ISBN%3A9780735211292%2CISBN%3A0735211299');
    expect(result).toEqual({
      isbn: '9780735211292',
      title: 'Atomic Habits',
      author: 'James Clear',
      totalPages: 320,
      coverImageUrl: 'https://covers.openlibrary.org/b/isbn/9780735211292-L.jpg',
      source: 'merged',
    });
  });

  it('fills missing pages and edition cover from /isbn/:isbn.json and ignores work-level /search.json covers or mismatched books', async () => {
    vi.spyOn(globalThis, 'fetch')
      // 1. Google Books returns title & author only
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ volumeInfo: { title: 'Deep Work', authors: ['Cal Newport'] } }],
          }),
          { status: 200 }
        )
      )
      // 2. Open Library /api/books returns unrelated mismatched book title -> ignored
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            'ISBN:9781455586691': {
              title: 'Completely Different Book',
              authors: [{ name: 'Wrong Author' }],
              number_of_pages: 999,
              cover: { large: 'https://covers.openlibrary.org/b/id/999999-L.jpg' },
            },
          }),
          { status: 200 }
        )
      )
      // 3. Open Library /isbn/:isbn.json returns matching edition with cover id 8231990
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            title: 'Deep Work',
            number_of_pages: 304,
            covers: [8231990],
          }),
          { status: 200 }
        )
      );

    const result = await lookupBookMetadataByIsbn('9781455586691');
    expect(result).toEqual({
      isbn: '9781455586691',
      title: 'Deep Work',
      author: 'Cal Newport',
      totalPages: 304,
      coverImageUrl: 'https://covers.openlibrary.org/b/id/8231990-L.jpg',
      source: 'merged',
    });
  });

  it('never trusts search.json work-level cover_i or unmatched ISBN records', async () => {
    vi.spyOn(globalThis, 'fetch')
      // 1. Google Books returns title & author only
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ volumeInfo: { title: 'Deep Work', authors: ['Cal Newport'] } }],
          }),
          { status: 200 }
        )
      )
      // 2. /api/books empty
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }))
      // 3. /isbn/:isbn.json not found
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      // 4. /search.json returns a work with cover_i and mismatched/unlisted ISBN
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            docs: [
              {
                title: 'Unrelated Anthology',
                isbn: ['9780000000002'],
                number_of_pages_median: 999,
                cover_i: 1111111,
              },
              {
                title: 'Deep Work: Rules for Focused Success',
                isbn: ['9781455586691'],
                number_of_pages_median: 304,
                cover_i: 2222222,
              },
            ],
          }),
          { status: 200 }
        )
      )
      // 5. Exact ISBN cover HEAD returns 404
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    const result = await lookupBookMetadataByIsbn('9781455586691');
    expect(result).toEqual({
      isbn: '9781455586691',
      title: 'Deep Work',
      author: 'Cal Newport',
      totalPages: 304,
      coverImageUrl: '',
      source: 'merged',
    });
  });

  it('keeps non-Latin Unicode tokens intact and blocks unverifiable cross-script Open Library covers', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // 1. Google Books returns Malayalam title, author, totalPages, no cover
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
      // 2. Open Library /api/books returns cross-script transliterated stub with no author/pages and wrong cover
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            'ISBN:9788126405121': {
              title: 'Jwalikkunna Manassukal',
              cover: { large: 'https://covers.openlibrary.org/b/id/10479618-L.jpg' },
            },
          }),
          { status: 200 }
        )
      )
      // 3. /isbn/:isbn.json returns same unverifiable stub
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            title: 'Jwalikkunna Manassukal',
            covers: [10479618],
          }),
          { status: 200 }
        )
      )
      // 4. /search.json returns empty
      .mockResolvedValueOnce(new Response(JSON.stringify({ docs: [] }), { status: 200 }));

    const result = await lookupBookMetadataByIsbn('9788126405121');
    // Must not call covers.openlibrary.org HEAD when Open Library edition already mismatched
    expect(fetchSpy).toHaveBeenCalledTimes(4);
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

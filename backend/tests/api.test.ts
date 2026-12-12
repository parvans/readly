import fs from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Book } from '../src/models/Book.js';
import { Category } from '../src/models/Category.js';
import { Loan } from '../src/models/Loan.js';
import { Shelf } from '../src/models/Shelf.js';
import { User } from '../src/models/User.js';

const { sendMailMock } = vi.hoisted(() => ({
  sendMailMock: vi.fn().mockResolvedValue({ messageId: 'test-message-id' }),
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail: sendMailMock,
    })),
  },
}));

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
    Loan.deleteMany({}),
  ]);
  sendMailMock.mockClear();
  env.smtpHost = '';
  env.smtpUser = '';
  env.smtpPass = '';
});

async function registerAgent(email = 'reader@example.com', password = 'password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ email, password });
  expect(res.status).toBe(201);
  return agent;
}

describe('Readly API integration', () => {
  it('handles registration, login, session check, logout, and SMTP password reset', async () => {
    const agent = request.agent(app);

    const unauth = await agent.get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const reg = await agent
      .post('/api/auth/register')
      .send({ email: 'Alice@Example.com', password: 'password123' });
    expect(reg.status).toBe(201);
    expect(reg.body.user.email).toBe('alice@example.com');

    const dup = await agent
      .post('/api/auth/register')
      .send({ email: 'alice@example.com', password: 'password123' });
    expect(dup.status).toBe(409);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('alice@example.com');

    // Forgot password without SMTP configured -> 503
    const noSmtp = await agent
      .post('/api/auth/forgot-password')
      .send({ email: 'alice@example.com' });
    expect(noSmtp.status).toBe(503);

    // Enable SMTP config & test forgot + reset flow
    env.smtpHost = 'smtp.test.local';
    env.smtpUser = 'user';
    env.smtpPass = 'pass';

    const forgot = await agent
      .post('/api/auth/forgot-password')
      .send({ email: 'alice@example.com' });
    expect(forgot.status).toBe(200);
    expect(sendMailMock).toHaveBeenCalledTimes(1);

    const mailText: string = sendMailMock.mock.calls[0][0].text;
    const tokenMatch = mailText.match(/token=([a-f0-9]+)/i);
    expect(tokenMatch).not.toBeNull();
    const rawToken = decodeURIComponent(tokenMatch![1]);

    const reset = await agent
      .post('/api/auth/reset-password')
      .send({ token: rawToken, password: 'newpassword456' });
    expect(reset.status).toBe(200);

    await agent.post('/api/auth/logout').expect(200);
    await agent.get('/api/auth/me').expect(401);

    const badLogin = await agent
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'password123' });
    expect(badLogin.status).toBe(401);

    const goodLogin = await agent
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'newpassword456' });
    expect(goodLogin.status).toBe(200);
  });

  it('enforces strict safe deletion for categories and shelves and supports shelf book listing', async () => {
    const agent = await registerAgent();

    const catRes = await agent.post('/api/categories').send({ name: 'System Design' });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.category.id;

    const shelfRes = await agent.post('/api/shelves').send({
      room: 'Study',
      bookcase: 'Oak Shelf',
      shelfName: 'Top',
    });
    expect(shelfRes.status).toBe(201);
    expect(shelfRes.body.shelf.label).toBe('Study / Oak Shelf / Top');
    const shelfId = shelfRes.body.shelf.id;

    const customShelf = await agent
      .post('/api/shelves')
      .send({ label: 'Bedroom Desk - Top' });
    expect(customShelf.status).toBe(201);

    const bookRes = await agent.post('/api/books').send({
      title: 'Designing Data-Intensive Applications',
      author: 'Martin Kleppmann',
      isbn: '9781449373320',
      totalPages: 616,
      currentPage: 120,
      categoryId,
      shelfId,
    });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.book.status).toBe('READING');
    const bookId = bookRes.body.book.id;

    // Cannot delete category or shelf with assigned book
    const delCatBlocked = await agent.delete(`/api/categories/${categoryId}`);
    expect(delCatBlocked.status).toBe(409);
    expect(delCatBlocked.body.error.code).toBe('CATEGORY_IN_USE');

    const delShelfBlocked = await agent.delete(`/api/shelves/${shelfId}`);
    expect(delShelfBlocked.status).toBe(409);
    expect(delShelfBlocked.body.error.code).toBe('SHELF_IN_USE');

    // Currently reading book is NOT in the Shelf
    const shelfBooksWhileReading = await agent.get(`/api/shelves/${shelfId}/books`);
    expect(shelfBooksWhileReading.status).toBe(200);
    expect(shelfBooksWhileReading.body.books).toHaveLength(0);

    // Once completed, the book returns to AVAILABLE and appears on the Shelf
    await agent
      .patch(`/api/books/${bookId}/progress`)
      .send({ currentPage: 616 })
      .expect(200);

    const shelfBooksAfterComplete = await agent.get(`/api/shelves/${shelfId}/books`);
    expect(shelfBooksAfterComplete.status).toBe(200);
    expect(shelfBooksAfterComplete.body.books).toHaveLength(1);
    expect(shelfBooksAfterComplete.body.books[0].title).toBe('Designing Data-Intensive Applications');

    // Delete book, then delete category and shelf
    await agent.delete(`/api/books/${bookId}`).expect(200);
    await agent.delete(`/api/categories/${categoryId}`).expect(200);
    await agent.delete(`/api/shelves/${shelfId}`).expect(200);
  });

  it('supports search, multi-filters, progress tracking, lending lifecycle, and user isolation', async () => {
    const alice = await registerAgent('alice@example.com');
    const bob = await registerAgent('bob@example.com');

    const cat1 = (await alice.post('/api/categories').send({ name: 'Fiction' })).body.category;
    const cat2 = (await alice.post('/api/categories').send({ name: 'Biography' })).body.category;
    const shelf1 = (await alice.post('/api/shelves').send({ label: 'Living Room - A1' })).body.shelf;
    const shelf2 = (await alice.post('/api/shelves').send({ label: 'Bedroom - B2' })).body.shelf;

    const b1 = (
      await alice.post('/api/books').send({
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: '9780441172719',
        totalPages: 412,
        currentPage: 0,
        categoryId: cat1.id,
        shelfId: shelf1.id,
      })
    ).body.book;

    const b2 = (
      await alice.post('/api/books').send({
        title: 'Steve Jobs',
        author: 'Walter Isaacson',
        isbn: '9781451648539',
        totalPages: 656,
        currentPage: 656,
        categoryId: cat2.id,
        shelfId: shelf2.id,
      })
    ).body.book;

    // Invalid progress > totalPages
    const badProgress = await alice
      .patch(`/api/books/${b1.id}/progress`)
      .send({ currentPage: 500 });
    expect(badProgress.status).toBe(400);

    // Quick progress update -> IN_PROGRESS sets status to READING
    const updatedB1 = await alice
      .patch(`/api/books/${b1.id}/progress`)
      .send({ currentPage: 103 });
    expect(updatedB1.status).toBe(200);
    expect(updatedB1.body.book.readingState).toBe('IN_PROGRESS');
    expect(updatedB1.body.book.percentComplete).toBe(25);
    expect(updatedB1.body.book.status).toBe('READING');

    // Currently reading book cannot be lent out
    const readingLoanAttempt = await alice.post('/api/loans').send({
      bookId: b1.id,
      borrowerName: 'Sam',
    });
    expect(readingLoanAttempt.status).toBe(409);
    expect(readingLoanAttempt.body.error.code).toBe('BOOK_CURRENTLY_READING');

    // Multi-filter search by availability: READING
    const readingFiltered = await alice.get('/api/books').query({
      q: '9780441172719',
      categoryId: cat1.id,
      shelfId: shelf1.id,
      readingState: 'IN_PROGRESS',
      availability: 'READING',
    });
    expect(readingFiltered.status).toBe(200);
    expect(readingFiltered.body.books).toHaveLength(1);
    expect(readingFiltered.body.books[0].id).toBe(b1.id);

    // Complete b1 so it returns to AVAILABLE and can be lent out
    const completedB1 = await alice
      .patch(`/api/books/${b1.id}/progress`)
      .send({ currentPage: 412 });
    expect(completedB1.status).toBe(200);
    expect(completedB1.body.book.status).toBe('AVAILABLE');

    // Lend b1 with past dueDate to verify overdue detection
    const loanRes = await alice.post('/api/loans').send({
      bookId: b1.id,
      borrowerName: 'Sam',
      lentDate: '2026-01-01',
      dueDate: '2026-01-15',
      notes: 'Hardcover copy',
    });
    expect(loanRes.status).toBe(201);
    const loanId = loanRes.body.loan.id;

    // Cannot update reading progress while lent out
    await alice
      .patch(`/api/books/${b1.id}/progress`)
      .send({ currentPage: 10 })
      .expect(409);

    // Double-lending blocked
    await alice
      .post('/api/loans')
      .send({ bookId: b1.id, borrowerName: 'Chris' })
      .expect(409);

    // Cannot delete lent-out book
    await alice.delete(`/api/books/${b1.id}`).expect(409);

    // Multi-filter search by ISBN + category + readingState + availability
    const filtered = await alice.get('/api/books').query({
      q: '9780441172719',
      categoryId: cat1.id,
      shelfId: shelf1.id,
      readingState: 'COMPLETED',
      availability: 'LENT_OUT',
    });
    expect(filtered.status).toBe(200);
    expect(filtered.body.books).toHaveLength(1);
    expect(filtered.body.books[0].id).toBe(b1.id);
    expect(filtered.body.kpis).toEqual({
      totalBooks: 2,
      currentlyReading: 0,
      lentOut: 1,
    });

    // Loans list shows active overdue loan
    const loansList = await alice.get('/api/loans');
    expect(loansList.status).toBe(200);
    expect(loansList.body.activeLoans).toHaveLength(1);
    expect(loansList.body.activeLoans[0].isOverdue).toBe(true);
    expect(loansList.body.pastLoans).toHaveLength(0);

    // Mark returned
    await alice
      .post(`/api/loans/${loanId}/return`)
      .send({ returnedDate: '2026-02-01' })
      .expect(200);

    const loansAfter = await alice.get('/api/loans');
    expect(loansAfter.body.activeLoans).toHaveLength(0);
    expect(loansAfter.body.pastLoans).toHaveLength(1);
    expect(loansAfter.body.pastLoans[0].borrowerName).toBe('Sam');

    const bookAfter = await alice.get(`/api/books/${b1.id}`);
    expect(bookAfter.body.book.status).toBe('AVAILABLE');
    expect(bookAfter.body.activeLoan).toBeNull();
    expect(bookAfter.body.loanHistory).toHaveLength(1);

    // User isolation: Bob cannot see Alice's books
    const bobBooks = await bob.get('/api/books');
    expect(bobBooks.body.books).toHaveLength(0);
    await bob.get(`/api/books/${b2.id}`).expect(404);
  });

  it('paginates books at 10 per page by default with deterministic ordering and clamping', async () => {
    const agent = await registerAgent('pager@example.com');
    const cat = (await agent.post('/api/categories').send({ name: 'Tech' })).body.category;
    const shelf = (await agent.post('/api/shelves').send({ label: 'Office' })).body.shelf;

    for (let i = 1; i <= 12; i++) {
      const label = String(i).padStart(2, '0');
      await agent
        .post('/api/books')
        .send({
          title: `Book ${label}`,
          author: `Author ${label}`,
          totalPages: 200,
          currentPage: 0,
          categoryId: cat.id,
          shelfId: shelf.id,
        })
        .expect(201);
    }

    const page1 = await agent.get('/api/books');
    expect(page1.status).toBe(200);
    expect(page1.body.books).toHaveLength(10);
    expect(page1.body.pagination).toEqual({
      page: 1,
      limit: 10,
      totalCount: 12,
      totalPages: 2,
      hasNextPage: true,
      hasPrevPage: false,
    });

    const page2 = await agent.get('/api/books').query({ page: 2 });
    expect(page2.status).toBe(200);
    expect(page2.body.books).toHaveLength(2);
    expect(page2.body.pagination).toEqual({
      page: 2,
      limit: 10,
      totalCount: 12,
      totalPages: 2,
      hasNextPage: false,
      hasPrevPage: true,
    });

    const page1Ids = new Set(page1.body.books.map((b: { id: string }) => b.id));
    for (const book of page2.body.books) {
      expect(page1Ids.has(book.id)).toBe(false);
    }

    // Out-of-range page clamps to last valid page
    const clamped = await agent.get('/api/books').query({ page: 99 });
    expect(clamped.status).toBe(200);
    expect(clamped.body.pagination.page).toBe(2);
    expect(clamped.body.books).toHaveLength(2);

    // Search filter narrows pagination totalCount while preserving library KPIs
    const filtered = await agent.get('/api/books').query({ q: 'Book 1' });
    expect(filtered.status).toBe(200);
    expect(filtered.body.pagination).toEqual({
      page: 1,
      limit: 10,
      totalCount: 3, // Book 10, Book 11, Book 12
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });
    expect(filtered.body.kpis.totalBooks).toBe(12);
  });
});

# Readly

A minimalist personal physical-book cataloging, shelf organization, page-progress tracking, lending tracker, and AI-assisted wishlist web application built with **Next.js 16**, **Tailwind CSS**, **Zustand**, **Node.js / Express**, **Vercel AI SDK (`@ai-sdk/google`)**, and **MongoDB**.

## Key Features

- **Personal Library & Physical Shelving**: Catalog books with cover art, ISBN, total pages, custom categories, and physical shelf locations (`Room / Bookcase / Shelf` or custom labels), with `10`-book pagination and debounced multi-filter search.
- **ISBN Quick Add & Barcode Scanner**: Scan book barcodes via device camera (`@zxing/browser`) or enter an ISBN (`GET /api/books/lookup/:isbn`) to auto-fill title, author, page count, and cover image from Google Books and Open Library.
- **Reading Progress & Shelf Status**: Track page-by-page progress (`NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`) with automatic `AVAILABLE` / `READING` / `LENT_OUT` status handling—currently reading books stay off physical shelf counts and cannot be lent until finished or paused.
- **Lending Tracker**: Check out available books to borrowers with optional due dates, overdue highlighting, one-click returns, and full past loan history.
- **Global Header AI Book Search (`/search`) & Wishlist (`/wishlist`)**:
  - Search for books to buy and read from the sticky top header (`/` shortcut, inline Clear `X` / `Escape` to cancel in-flight requests via `AbortController`).
  - View AI-discovered book suggestions (title, author, ISBN, pages, publication year, `coverImageUrl`, and summary) powered by `@ai-sdk/google` (`gemini-3-flash-preview` by default, minimal thinking latency, 5-minute repeat-query cache) on the dedicated `/search` page.
  - Save candidates to an isolated `/wishlist` collection with buying notes, move wishlisted books into your personal library (`POST /api/wishlist/:id/move-to-library`), or delete books from either the wishlist or your personal collection.
- **Authentication & Themes**: HTTP-only JWT cookie sessions, Google OAuth 2.0 (PKCE + CSRF state), Nodemailer SMTP password reset, and Light / Dark themes.

## Project Structure

- `backend/` — Express + TypeScript REST API (`PORT=4000`, Vercel Serverless entry at `api/index.ts` & `src/serverless.ts`):
  - `src/models/` — Mongoose models (`User`, `Category`, `Shelf`, `Book`, `Loan`, `WishlistItem`)
  - `src/routes/`, `src/controllers/`, `src/schemas/` — Modular Express routes, controller handlers, and Zod validation schemas
  - `src/utils/llmBookSearch.ts` — Google Gemini (`@ai-sdk/google`) structured book search with caching and abort propagation
  - `src/utils/isbnLookup.ts` — Google Books + Open Library ISBN metadata lookup
- `frontend/` — Next.js 16 App Router + Tailwind CSS + Zustand (`PORT=3000`) proxying `/api/*` to `BACKEND_URL`:
  - Pages: `/`, `/login`, `/dashboard`, `/books/[id]`, `/shelves`, `/loans`, `/search`, `/wishlist`
  - Shared Zustand stores (`useAuthStore`, `useUIStore`, `useBookSearchStore`)

## Setup

1. **Configure Backend Environment**

   Copy `backend/.env.example` to `backend/.env.local` and configure:
   - `MONGODB_URI`, `JWT_SECRET`, `FRONTEND_URL` (comma-separated origins supported for CORS)
   - Google OAuth 2.0 (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`) and optional `SMTP_*` credentials
   - Optional `GOOGLE_BOOKS_API_KEY` for higher ISBN lookup quota
   - `GOOGLE_GENERATIVE_AI_API_KEY` and optional `WISHLIST_LLM_MODEL` (defaults to `gemini-3-flash-preview`) for header/wishlist AI book search

   ```bash
   cp backend/.env.example backend/.env.local
   ```

2. **Configure Frontend Environment (optional)**

   By default, Next.js proxies `/api/*` to `http://localhost:4000`. Override with `frontend/.env.local` if your backend runs elsewhere:

   ```bash
   cp frontend/.env.example frontend/.env.local
   ```

3. **Run in Development**

   From the repository root:

   ```bash
   npm run dev
   ```

   - Frontend: `http://localhost:3000`
   - Backend API: `http://localhost:4000/api/health`

## Scripts

- `npm run dev` — Start both `backend` and `frontend` concurrently.
- `npm run dev:backend` — Start only the Express backend dev server.
- `npm run dev:frontend` — Start only the Next.js frontend dev server.
- `npm run build` — Build both `backend` (`tsc`) and `frontend` (`next build`).
- `npm run test:backend` — Run backend Vitest + Supertest integration tests.
- `npm --prefix frontend test` — Run frontend Vitest + Testing Library component tests.


## CI/CD (GitHub Actions + Vercel)

- **CI ([.github/workflows/ci.yml](.github/workflows/ci.yml))**: Runs on pushes to `dev` and pull requests targeting `main` / `dev` (and is reused by `deploy.yml`), running parallel `backend-ci` (`tsc --noEmit`, `npm run build`, `npm test` with `MongoMemoryServer` binary caching) and `frontend-ci` (`tsc --noEmit`, `npm test`, `npm run build`) jobs on Node `22`.
- **CD ([.github/workflows/deploy.yml](.github/workflows/deploy.yml))**: Runs on pushes to `main` (and manual `workflow_dispatch`), gates on `ci.yml`, builds and deploys the `backend` Vercel project first via `vercel build --prod` + `vercel deploy --prebuilt --prod`, optionally checks `BACKEND_HEALTH_URL`, and then builds and deploys the `frontend` Vercel project.
- **Required GitHub Repository Secrets** (**Settings → Secrets and variables → Actions**):
  - `VERCEL_TOKEN`
  - `VERCEL_ORG_ID`
  - `VERCEL_BACKEND_PROJECT_ID`
  - `VERCEL_FRONTEND_PROJECT_ID`
  - *(Optional variable)* `BACKEND_HEALTH_URL` (e.g. `https://readly-api-ivory.vercel.app/api/health`)
  - To avoid duplicate builds when GitHub Actions owns deployment, disable automatic Git push builds in Vercel Project Settings (**Git → Ignored Build Step** or disconnect auto-deploy).

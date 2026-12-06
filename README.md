# Readly

A minimalist personal physical-book cataloging, shelf organization, page-progress tracking, and lending tracker web application built with **Next.js 16**, **Tailwind CSS**, **Zustand**, **Node.js / Express**, and **MongoDB**.

## Project Structure

- `backend/` — Express + TypeScript REST API (`PORT=4000`), Mongoose models (`User`, `Category`, `Shelf`, `Book`, `Loan`), HTTP-only JWT cookie auth, Google OAuth 2.0 (PKCE + CSRF state), and Nodemailer SMTP password reset.
- `frontend/` — Next.js 16 App Router + Tailwind CSS + Zustand frontend (`PORT=3000`) proxying `/api/*` to the backend.

## Setup

1. **Configure Backend Environment**

   Copy `backend/.env.example` to `backend/.env.local` and fill in your MongoDB Atlas/custom URI, JWT secret, Google OAuth 2.0 credentials (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`), and SMTP credentials:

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
- `npm run build` — Build both `backend` (`tsc`) and `frontend` (`next build`).
- `npm run test:backend` — Run backend Vitest + Supertest integration tests.

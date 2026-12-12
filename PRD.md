# Product Requirements Document (PRD): Readly

## 1. Product Overview

**Readly** is a minimalist web application designed for personal book collection management. It allows social features and complex metadata in favor of a clean, utility-first interface for tracking phisical books, reading progress, and lending status. The application is meant to be a tool for book enthusiasts to keep track of their personal library and reading habits.

----

## 2. Target Audience
* The "Minimalist Reader" who wants a digital inventory without the clutter of social features and complex metadata.
* The "Busy Professional" who wants to keep track of their reading progress and lending status.
* The "Book Collector" who wants to keep track of their book collection and lending status.

----

## 2. Core Functional Requirements (In-Scope Only)

### Add & Manage Books
- Create, edit, and delete book records (`Title`, `Author`, `ISBN` [optional], `Total Pages`, `Cover Image URL` [optional]).
- Assign each book to one **Category** and one **Physical Shelf**.
- Maintain a status flag (**Available** vs. **Lent Out**).

### Categories
- Create, rename, and delete custom genres/topics (e.g., *System Design*, *Fiction*, *Biography*).
- Enforce safe deletion (prevent deleting a category with assigned books, or reassign books to `"Uncategorized"`).

### Personal Shelfing
- Model physical storage locations using a clean hierarchy or label system (e.g., `Room / Bookcase / Shelf` or custom shelf labels like `"Bedroom Desk - Top"`).
- View all books assigned to a specific physical shelf.

### Search & Multi-Filter
- Instant keyword search across **Title**, **Author**, and **ISBN**.
- Combinable multi-filters: filter simultaneously by **Category**, **Physical Shelf**, **Reading State** (`Not Started`, `In Progress`, `Completed`), and **Availability** (`On Shelf`, `Lent Out`).

### Reading Progress (Page Number Only)
- Store `currentPage` (integer, `0 <= currentPage <= totalPages`) and `totalPages`.
- Auto-derive reading state (`0` = Not Started, `1` to `totalPages - 1` = In Progress, `== totalPages` = Completed) and percentage complete.
- Quick-update input on the book card/detail view to log the latest page number.

### Lending Tracker
- Check out a book to a borrower (`Borrower Name`, `Lent Date`, optional `Due Date`, `Notes`).
- Automatically mark the book as **Lent Out** while active; preserve historical loan records once marked **Returned** with a `Returned Date`.

## 3. Explicit Non-Goals (Out of Scope)

- Barcode/OCR scanning
- Social feeds
- Reviews/ratings
- Reading timers
- Multi-user household roles

## 4.LOGIN SYSTEM
* **Login:** User can login with email and password or Google Account.
* **Logout:** User can logout from the application.
* **Register:** User can register with email and password or Google Account.
* **Forgot Password:** User can reset their password.

## 4. Pages & Route Structure (5 Pages Total)

Keep the UI compact—use modals/drawers for creation and quick edits rather than proliferating routes.

| Route | Page Name | Primary Purpose & Key UI Elements |
| :--- | :--- | :--- |
| `/` | Landing Page | Simple & clean landing page with a call to action to join the platform. |
| `/login` | Auth Page | Simple email/password login & registration so your library is private and persistent. |
| `/dashboard` | Library Dashboard | Main hub. Top KPI strip (Total Books, Currently Reading, Lent Out), search bar, multi-filter sidebar/bar (Category, Shelf, Status, Availability), book grid/list with inline page-progress bar, and quick **"+ Add Book"** button. |
| `/books/[id]` | Book Detail & Actions | Full metadata, direct `currentPage` updater input, active lending status with one-click **"Lend Book"** / **"Mark Returned"** modal, past lending history log, and Edit/Delete controls. |
| `/shelves` | Shelves & Categories | Two-tab or split-panel management view: manage physical Shelves (see book counts per shelf, click to view shelf contents) and manage Categories. |
| `/loans` | Lending Tracker | Dedicated view of all Currently Lent Books (highlighting overdue items) with a one-click **"Mark Returned"** button, plus a collapsible Past Loan History table.

### 4.1 Page Architecture
1. **Library Dashboard:** * Top: "Current Reading" section (Book with progress > 0% and < 100 %).
    * Middle: Search and Filter controls.    
    * Bottom: Grid/List view of all books.
2.  **Side-ever Drawer:** * Triggered by clicking a book.
    * Contains the "Edit Progress" and "Lending" controls to keep the UI uncluttered.

### 4.2 Aesthetics

* **Theme:** Light/Dark mode support.
* **Typography:** Clean, readable sans-serif (e.g Inter or Roboto).
* **Vibe:** Focus on whitespace and "digital paper" feel.

____

## 5. Technical Stack (Proposed)
* **Frontend:** Next.js 16, Tailwind CSS.
* **Backend:** Node js (MongoDB).
* **State Management:** Zustand (For local UI state).


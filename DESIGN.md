# Readly — Design System & Art Direction (`DESIGN.md`)

> *"A quiet room for the books you can actually hold."*

Readly is a personal physical book library manager. Its visual language skips social feeds, noisy SaaS dashboards, and generic orange-cream defaults in favor of the calm, tactile intimacy of a **well-loved home study**: uncoated flyleaf paper, cloth-bound buckram spines, fountain-pen ink, banker's-lamp green, and a touch of burnished brass.

---

## 1. Emotional Principles

1. **Physicality over chrome.** Books are the visual heroes. Covers carry subtle spine creases, contact shadows, and cloth-bound typographic fallbacks so every title in the catalog feels like an object resting on a shelf—not a database row.
2. **Calm literary hierarchy.** Optical serif (`Newsreader`) carries titles, headings, and editorial numbers—giving the app voice and memory. Humanist sans (`Source Sans 3`) stays quiet underneath for labels, inputs, and metadata.
3. **One disciplined accent.** Fountain-pen buckram navy (`#274059` / `#6E9EC9` dark) anchors interactive intent and active reading progress. Sage marks books safely on the shelf or completed. Burnished brass signals books out with friends—never garish neon, never competing gradients.
4. **Honest restraint.** Structural borders, rules, and elevation encode grouping and state—never decoration. We avoid all-caps tracked eyebrows above headings, repetitive identical KPI boxes, and gratuitous arrows on buttons.
5. **Responsive, intentional motion.** Ambient motion lives solely inside the landing page's interactive `BookshelfMatrixCanvas` (honoring `prefers-reduced-motion`). Everywhere else, motion directly answers a person's action: opening a drawer, switching a view, saving progress, lifting a book cover slightly under the pointer.

---

## 2. Color Tokens

### Light Theme — *Flyleaf Paper & Library Buckram*
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--paper-bg` | `#F6F2E9` | Uncoated flyleaf page background |
| `--paper-surface` | `#FCFBF7` | Elevated sheets, cards, drawers, modals |
| `--paper-muted` | `#ECE7DB` | Recessed tracks, secondary pills, active nav wash |
| `--paper-border` | `#DDD6C7` | Quiet archival hairlines and shelf ledges |
| `--ink-primary` | `#1D232A` | Deep iron-gall ink for headings & titles (>13:1 on bg) |
| `--ink-secondary` | `#4E5863` | Calm slate ink for authors & body copy (~6.2:1 on bg) |
| `--ink-muted` | `#69727D` | Subtle captions & metadata (~4.6:1 on surface) |
| `--accent` | `#274059` | Prussian library buckram navy — primary actions, active links |
| `--accent-soft` | `#E8EEF4` | Soft slate wash for reading badges & focus states |
| `--forest` | `#2B624E` | Banker's-lamp sage — On Shelf & Completed states |
| `--forest-soft` | `#E6F0EC` | Soft sage tint for completion notices & badges |
| `--brass` | `#A96E1E` | Burnished bookmark brass — Lent Out state & warm highlights |
| `--brass-soft` | `#F6EDE0` | Soft brass wash for active loan indicators |
| `--danger` | `#A63A3A` | Muted oxblood — overdue loans, errors, destructive actions |
| `--danger-soft` | `#F7EBEB` | Soft oxblood wash for alerts |

### Dark Theme — *Midnight Study*
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--paper-bg` | `#121519` | Quiet midnight study canvas |
| `--paper-surface` | `#191E24` | Elevated sheet / desk surface |
| `--paper-muted` | `#232A32` | Recessed wells and tracks |
| `--paper-border` | `#2E3742` | Crisp slate hairlines |
| `--ink-primary` | `#EAE4D7` | Warm reading-lamp parchment ink |
| `--ink-secondary` | `#AAB2BC` | Softened secondary prose |
| `--ink-muted` | `#7E8894` | Muted metadata |
| `--accent` | `#74A3CE` | Illuminated fountain-pen slate |
| `--accent-soft` | `#1C2A38` | Deep slate tint |
| `--forest` | `#66B89A` | Soft banker's-lamp sage |
| `--forest-soft` | `#182B25` | Deep sage tint |
| `--brass` | `#DBA44E` | Warm brass bookmark highlight |
| `--brass-soft` | `#2E2518` | Deep brass tint |
| `--danger` | `#E07A7A` | Legible oxblood alert |
| `--danger-soft` | `#311E1E` | Deep alert wash |

### Deterministic Cloth-Bound Cover Palette (`BookCover`)
Books without a cover URL receive a deterministic archival cloth binding hashed from their title, complete with a subtle vertical spine crease, top/bottom embossed hairline, and `Newsreader` serif typography:
- Library Buckram Navy (`#274059`)
- Oxblood Binding (`#5E2F36`)
- Archival Forest (`#2B5246`)
- Pewter Slate (`#3E4B57`)
- Warm Umber (`#5C4632`)
- Deep Petrol (`#264D59`)

---

## 3. Typography

Loaded via `next/font/google`:

- **Display & Literary Serif:** `Newsreader` (`--font-serif`, optical sizing enabled, weights 400–600, italic & roman)
  - Used for: Landing hero headline, page titles, modal titles, book titles (cards, rows, drawer, detail, covers), author accents on detail hero, editorial KPI numerals, empty-state headlines, and cloth-bound cover titles.
- **UI & Reading Sans:** `Source Sans 3` (`--font-sans`, weights 400–700)
  - Used for: Navigation, buttons, form controls, descriptions, shelf/category chips, loan dates, and body prose.

### Scale & Restraint
- Sentence case everywhere—avoid tracked-out `ALL CAPS` eyebrows and labels.
- Hero headline: `2.5rem` → `3.5rem` (`Newsreader`, tight `-0.025em` tracking, `1.08` leading).
- Page headings: `1.75rem` → `2rem` (`Newsreader`, `-0.02em` tracking).
- Section headings: `1.125rem` (`Newsreader`, medium weight).
- Body prose capped at `<= 65ch` for comfortable reading rhythm.
- Numeric counters (`totalBooks`, progress percentages, pagination) use `tabular-nums`.

---

## 4. Radii, Elevation & Depth

Graduated radii communicate material type rather than repeating one radius everywhere:
- **Book covers:** `3px` left (spine side), `6px` right (fore-edge), realistic subtle contact shadow + spine crease highlight.
- **Controls / inputs / chips / buttons:** `8px`–`10px`.
- **Book cards & shelf tiles:** `14px`.
- **Hero containers, drawers, modals:** `18px`–`20px`.

Shadows stay warm and whisper-soft (`--shadow-book`, `--shadow-card`, `--shadow-overlay`)—never harsh grey SaaS drop shadows.

---

## 5. Layout Architecture

- **Landing (`/`)**: Full-bleed atmospheric `BookshelfMatrixCanvas` backdrop, crisp flyleaf header, asymmetric 2-column hero (editorial serif pitch on the left + tactile *Living Bookplate* stack illustration on the right), followed by a quiet unboxed 4-column editorial feature ledger separated by top hairlines.
- **Auth (`/login`)**: Split-leaf *Ex Libris* layout on desktop (deep buckram cloth left panel with subtle bookmark motif & personal library message; uncoated flyleaf auth form on the right). Collapses gracefully to a single clean column on mobile.
- **Library Dashboard (`/dashboard`)**: Quiet unboxed summary strip with `Newsreader` numerals + primary `Scan ISBN` / `Add Book` actions; elevated *Currently reading* reading-shelf showcase; unified search & multi-filter catalog bar; responsive book grid / list with cloth-bound covers and silk-ribbon progress bars; refined pagination.
- **Book Detail (`/books/[id]`)**: Frontispiece-style hero sheet (large cover with contact shadow, serif title, italic author, hairline metadata ledger), side-by-side Reading Progress & Lending Status cards, and archival Loan History ledger.
- **Shelves & Categories (`/shelves`)**: Tactile shelf cards with subtle bottom ledge lines showing live book counts alongside an inspection panel featuring real mini `BookCover` previews; clean inline-editable Categories tab.
- **Lending Tracker (`/loans`)**: Calm summary header, active loan cards with mini `BookCover` previews and clear oxblood overdue indicators, plus a collapsible archival loan history table.

---

## 6. Accessibility & Motion Floor

- Visible `focus-visible` buckram outlines (`2px` solid `--accent`, `2px` offset) across interactive controls.
- Full keyboard support: `Escape` closes modals and drawers; `role="dialog"` / `aria-modal="true"` on overlays; descriptive `aria-label` on icon-only buttons.
- `prefers-reduced-motion: reduce` disables ambient canvas animation and clamps transitions to instantaneous feedback.
- Preserved high contrast (AA+ / AAA) in both Light and Dark themes.

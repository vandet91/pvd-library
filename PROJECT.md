# PVD Library — Project Documentation

Full-featured library management system built with Next.js + PostgreSQL.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router) + TypeScript |
| Styling | Tailwind CSS + lucide-react |
| ORM | Prisma 6 + PostgreSQL |
| Auth | NextAuth v5 (credentials, Google, magic link; JWT sessions) |
| i18n | next-intl v4 (English, Khmer, French) |
| Barcode | @zxing/browser (webcam scan) |
| Other | bcryptjs, zod, date-fns, xlsx, recharts |

> **Note:** Prisma 7 was evaluated but requires adapters — project stays on Prisma 6.

---

## Running the Project

```bash
npm install
npm run db:push        # sync schema to DB (no migration history needed)
npm run db:seed        # NEW DATABASE ONLY: erases library data, then adds admin + sample data
npm run dev            # start dev server on localhost:3000
```

**Admin login:** `admin@pvdlibrary.com` / `admin123`

---

## Project Structure

```
app/
  [locale]/
    admin/          # All admin pages
    auth/login/     # Staff login (split / glass / minimal styles)
    member/         # Member login + registration
    account/ loans/ fines/ requests/ shop/ ebooks/   # Member pages
    discover/       # Public catalogue
  api/              # All API routes

lib/                # Shared utilities
  auth.ts           # NextAuth config
  prisma.ts         # Prisma client
  rbac.ts           # Role-based access (ADMIN > LIBRARIAN > STAFF > MEMBER)
  locale-meta.ts    # Names + flags for supported languages
  loan-renewal.ts   # Renewal policy shared by staff and members
  circulation-rules.ts # Resolves the loan rule for a member / material / branch
  late-fines.ts     # The one late fine calculation
  sale-orders.ts    # Bookstore rules; unpaid-orders.ts cancels unpaid orders
  bot-texts.ts      # Telegram translations and each member's language
  themes.ts         # List of staff UI themes
  navigation.ts     # Locale-aware router (import from here, not next/navigation)

prisma/
  schema.prisma
  seed.ts

messages/
  en.json           # English translations
  km.json           # Khmer translations
  fr.json           # French translations
```

---

## Modules

### 1. OPAC — Discover (Member-facing)
- Public book catalog; every search word is matched across title, author, ISBN, category and more
- Shareable links: `?book=`, `?q=`, `?category=`; similar books; most-borrowed sort
- Reserve books, request new acquisitions
- Member portal: digital library card, reading stats, loans with calendar export, fines, reservations
- Online renewal when `MEMBER_SELF_RENEW` is `true` (off by default)
- E-Library PDF reader: four paper colours, page / two-page / scroll layouts, remembers the page
- Telegram bot in Khmer, French and English: reminders, order updates, `/myloans`, `/myorders`, `/status`, `/language`

### 2. Books
- Full CRUD with ISBN lookup / AI enrichment
- Barcode generation (prefix `PVD-`, configurable)
- Physical copies management — add copies, set condition, status
- Copy statuses: `STOCK → AVAILABLE | FOR_SALE | BORROWED | RESERVED | SOLD | LOST | DAMAGED | WITHDRAWN`
- E-Library attachments (PDF/ePub)

### 3. Members
- CRUD with Member ID (e.g. `MEM-2024-0001`; pattern set by `MEMBER_ID_FORMAT`)
- Types: STUDENT, TEACHER, STAFF, PUBLIC
- Membership expiry, incidents log, restrictions (in-library only / suspended / blocked / blacklisted)

### 4. Circulation
- Borrow / return via barcode scan or ID
- Loan types: HOME (take away) or IN_LIBRARY (reading room)
- Auto overdue detection
- **Circulation Rules** set loan days, limits, renewals and fine rate by member type, material and branch; Settings values are the fallback
- Renewals (desk and online) go through `lib/loan-renewal.ts`. Refused when overdue, in-library, lost, returned or at the limit; online also when restricted or someone is waiting
- **Calendar** opening hours and closed days affect fines and batch-loan due dates

### 5. Fines
- Worked out on return in `lib/late-fines.ts`: rate from the matching Circulation Rule (else `FINE_PER_DAY`) × open days late
- Nothing is charged when `FINES_ENABLED` is `false`, or on in-library loans
- Overdue reminders, the fine reset and the database cleanup use the same calculation
- Mark as paid, waive, batch operations

### 6. Reservations
- Member reserves a copy; hold shelf expires after `RESERVATION_EXPIRE_DAYS`

### 7. Stock Management
Full warehouse-style stock workflow:

| Action | What it does |
|--------|-------------|
| **Receive to Stock** | Move any copy → `STOCK`. Scan barcode or paste IDs. API resolves barcodes → UUIDs automatically. |
| **Deploy Stock** | Move `STOCK` copies → `AVAILABLE` (shelf) or `FOR_SALE` (bookstore). Select branch + optional price. |
| **In Stock panel** | Auto-loads on page open. Shows copies awaiting deployment, grouped by book. Includes info note: copies added directly to a book start as `AVAILABLE` and skip this panel — use Receive to bring them in. |
| **For Sale Inventory** | Price management for `FOR_SALE` copies. Set per-copy or bulk-set all copies of a book. |

Key routes: `POST /api/stock/receive`, `POST /api/stock/deploy`, `GET /api/stock/copies?status=STOCK|FOR_SALE`

### 8. Sale Orders (Bookstore mode)
- Enabled via `BOOK_SALE_ENABLED = true` in Settings
- Cart → Order → Payment flow for FOR_SALE copies
- Unpaid bank-transfer orders are cancelled after `BOOK_SALE_UNPAID_HOURS` (24; 0 = never), with one Telegram reminder
- Returns, refunds, counter sales; revenue and tax tracking

### 9. Reports
Three tabs:

#### Analytics
- Live stats: borrowed, returned, overdue, fines collected
- Charts: monthly trend, category distribution, copy status/condition, popular books, top members
- Collection snapshot: total titles, copies, active members
- Export: `GET /api/reports/export?format=xlsx|csv`

#### Custom Reports
- **30+ report types** in 6 groups: Circulation, Overdue & Fines, Collection, Members, Analytics, Sales
- **Searchable sidebar** — filter by name or description
- **Single click** = select report · **Double-click** = select + run immediately (scrolls to results)
- Results table: **sortable columns** (click header), **50-row pagination**, CSV + Excel export
- Shared date filter with **quick presets**: Today / Week / Month / Year / Clear
- Fetch: `GET /api/reports/custom?type=...&from=...&to=...&branchId=...`

#### SQL Query (Admin only)
- Dark SQL editor; `Ctrl+Enter` to run
- `SELECT` / `WITH` only — DML/DDL blocked
- Auto-caps results at 1,000 rows
- **Saved Templates** — save, edit, delete named queries (stored in `QueryTemplate` table)
- API: `POST /api/reports/query`, `GET|POST /api/reports/templates`, `PATCH|DELETE /api/reports/templates/[id]`

### 10. Settings
- All stored in `Settings` table as key-value pairs
- Loan policy, fines, library info, appearance (theme, auth style), languages, logo

| Key | Default | Notes |
|-----|---------|-------|
| `DEFAULT_LOAN_DAYS` | 14 | |
| `FINE_PER_DAY` | 0.50 | Fallback when no Circulation Rule matches |
| `FINES_ENABLED` | true | Turns all late fines on or off |
| `MAX_RENEWALS` | 2 | |
| `MAX_LOANS_PER_MEMBER` | 3 | |
| `RESERVATION_EXPIRE_DAYS` | 7 | |
| `LIBRARY_NAME` | PVD Library | |
| `BARCODE_PREFIX` | PVD | |
| `BARCODE_PADDING` | 6 | |
| `DEFAULT_STAFF_THEME` | ocean | ocean / slate / academic / emerald / parchment / rosewood / graphite / midnight / terminal |
| `DEFAULT_STAFF_AUTH_STYLE` | split | split / glass / minimal |
| `MEMBER_SELF_RENEW` | false | Members can renew online |
| `MEMBER_SELF_REGISTER` | false | Public sign-up |
| `ENABLED_LOCALES` | all | JSON array; "en" always forced in |
| `LIBRARY_LOGO` | "" | Via `/api/settings/logo` only |
| `BOOK_SALE_ENABLED` | false | Enables bookstore/FOR_SALE mode |
| `BOOK_SALE_UNPAID_HOURS` | 24 | Unpaid bank-transfer orders are cancelled after this; 0 = never |
| `STOCK_CURRENCY` | USD | Currency for stock & sale panels |

### 11. Other Admin Tools
- **AI Assistant** — book enrichment, duplicate detection, cover fetching
- **Barcodes** — print barcode labels (individual or batch)
- **Processing Queue** — workflow for cataloguing new arrivals
- **Book Baskets** — group books and run batch actions on them
- **Inventory** — physical shelf-check workflow
- **Weeding** — identify candidates for removal
- **Acquisitions** — vendors, purchase orders, receiving
- **Demand Intelligence** — high-demand titles and pending requests
- **Serials** — magazines, subscriptions, issue check-in
- **Task Board** — staff task management (AI-generated or manual)
- **Translations** — edit UI strings, AI translation
- **Tools** — ISBN repair, duplicate books / authors / members, member-ID regeneration
- **Migration** — import from PMB
- **Database** — health, cleanup, backup / restore, export
- **Quick search** — Ctrl+K / ⌘K opens a palette of admin pages, books and members
- **Users & Permissions** — role management (ADMIN / LIBRARIAN / STAFF / MEMBER)

---

## i18n Architecture

- Languages are the files in `messages/`; names and flags come from `lib/locale-meta.ts`.
- To add one: create it in Admin → Translations (or add `messages/{code}.json`), enable it in Settings → Languages, restart.
- `lib/locales.ts` — default locale and the built-in codes used by `i18n/routing.ts`.
- `i18n/request.ts` — loads `messages/{locale}.json`; falls back to `en.json` if the file is missing.
- Locale switching uses `window.location.href` (hard redirect).
- **Import `useRouter`/`usePathname` from `@/lib/navigation`**, not from `next/navigation`, in client components.

---

## Auth & Roles

| Role | Access |
|------|--------|
| ADMIN | Everything including SQL Query, User management |
| LIBRARIAN | STAFF access plus books, stock, acquisitions, reports, circulation rules |
| STAFF | Circulation, reservations, members, fines, processing, tasks, sale orders |
| MEMBER | OPAC, own loans, fines, requests and orders |

`can(role, requiredRole)` in `lib/rbac.ts` — hierarchical check.

---

## Key Conventions

- Admin navigation lives in `components/admin/nav-items.ts`; the sidebar and Ctrl+K palette both read it.
- New staff theme: add it to `lib/themes.ts` plus a `[data-theme="…"]` block in `app/globals.css`.
- Borrower data is staff-only. Never return loans or members from a public book endpoint.

- All pages under `app/[locale]/...` — routing is always locale-prefixed.
- `proxy.ts` (not `middleware.ts`) — Next.js 16 renamed this convention.
- After settings save that affects context (locales, library name, logo) → call `router.refresh()`.
- Logo managed exclusively via `/api/settings/logo` (not included in bulk PUT `/api/settings`).
- `DATABASE_URL` in `.env`.

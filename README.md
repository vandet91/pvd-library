# PVD Library

A full-featured library management system built for a Cambodian library. Covers the complete lifecycle of physical book circulation, e-book access, member management, fines, reservations, inventory, and reporting. The UI ships in English, Khmer and French, and targets both library staff and member patrons.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Database | PostgreSQL via Prisma 6 |
| Auth | NextAuth v5 (Credentials + Google + Magic Link) |
| Styling | Tailwind CSS v4 |
| i18n | next-intl v4 (locale prefix routing) |
| Charts | Recharts |
| Barcode scan | @zxing/browser |
| AI | Any OpenAI-compatible provider (Gemini by default) |
| Messaging | Telegram bot (optional) |
| Barcode gen | JsBarcode |
| Excel export | xlsx (SheetJS) |
| Email | Nodemailer |
| Validation | Zod |
| PDF reader | react-pdf |

---

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL 15+

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/pvd_library"
NEXTAUTH_SECRET="your-secret-here"
NEXTAUTH_URL="http://localhost:3000"
```

### 3. Push the database schema

```bash
npx prisma db push
npx prisma generate
```

### 4. Seed the admin account and sample data

```bash
npm run db:seed
```

> ⚠️ **Only seed a new, empty database.** The seed script first **deletes all** books, members, loans, fines, e-books, authors, publishers and categories, then adds sample data and the admin account. Never run it on a library that is in use — take a backup with `npm run db:backup` if in doubt.

Default admin credentials:
- **Email:** `admin@pvdlibrary.com`
- **Password:** `admin123` — change it after the first login

### 5. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

For email, Google login, AI, Telegram and scheduled reminders, see [SETUP.md](SETUP.md).

---

## Key Commands

| Command | Description |
|---|---|
| `npm run dev` | Start development server (Turbopack). Deletes `.next` first |
| `npm run build` | Production build |
| `npm start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run db:seed` | **Erases library data**, then adds sample data and the admin user |
| `npm run db:backup` | Back up the database to `backups/` |
| `npm run db:restore -- <folder>` | Restore a backup — overwrites the database |
| `npm run db:health` | Check data integrity |
| `npm run db:cleanup -- --dry-run` | Preview automatic fixes; drop `-- --dry-run` to apply |
| `npm run db:export` | Export tables to CSV and Excel in `exports/` |
| `npx prisma db push` | Apply schema changes (no migration files) |
| `npx prisma generate` | Regenerate Prisma client |
| `npx prisma studio` | Open DB browser |

> **Schema changes:** This project uses `db push` — no migration files. After any `schema.prisma` change, run `npx prisma db push && npx prisma generate` then restart the dev server.

---

## Features

### Staff

**Daily work**
- **Dashboard** — stats, loan chart, alerts, quick actions
- **Circulation** — issue / return with barcode scan, batch loans, overdue alerts
  - HOME loans: quota-enforced, renewals, late fines (if enabled) for each day the library was open
  - IN_LIBRARY loans (read on site): separate from the HOME quota, no fines
- **Reservations** — approval queue, copy assignment, hold-shelf location
- **Members** — CRUD, import / export, membership expiry, restrictions, incidents, printable cards
- **Fines** — late, damage and replacement fees; pay or waive, singly or per member
- **Book requests** and a **task board** for staff

**Catalogue and stock**
- **Books** — multi-copy tracking, covers, labels, ISBN and AI enrichment, data-quality and weeding reports
- **E-books** — PDF / EPUB uploads, or links to video, audio and web pages
- **Serials** — magazines and journals with subscriptions and issue check-in
- **Processing queue**, **barcodes**, **baskets** (batch actions on a group of books)
- **Acquisitions** — vendors, purchase orders, receiving; plus demand intelligence
- **Stock** — receive, deploy, transfer between branches; **inventory** stock-takes
- **Sale orders** — optional bookstore with online orders and counter sales; unpaid bank-transfer orders are cancelled automatically

**Management**
- **Reports** — analytics, 30+ ready-made reports, and read-only SQL (Admin)
- **AI assistant** — questions about the collection and circulation
- **Circulation rules** — loan days, limits, renewals and fines by member type, material and branch
- **Calendar** — opening hours and closed days, used for fines and batch-loan due dates
- **Taxonomy**, **translations editor**, **activity log**, **notifications** (email and Telegram)
- **Users** — staff and member accounts, per-user sign-in methods
- **Database tools** — health check, cleanup, backup / restore, Excel export
- **Tools** — ISBN repair, duplicate books / authors / members, member-ID regeneration, PMB migration

Press **Ctrl+K** (or ⌘K) anywhere in the admin area for quick search. The sidebar becomes a slide-out menu on phones. Each staff user can pick one of nine themes.

### Member portal

- **Discover** — public catalogue; matches every word across title, author, ISBN, category and more; filters, most-borrowed sort, similar books, ratings, AI chat search
- **Shareable links** — `/en/discover?book=…`, `?q=…` and `?category=…` open the same view for anyone
- **My Account** — digital library card with barcode, reading stats, next due date, fines, Telegram link
- **My Loans** — current and past loans, due dates as a calendar file, and online renewal if enabled
- **E-Library** — filter by type; PDF reader with light, sepia, grey and night paper, page / two-page / scroll layouts, and it remembers your page on that device; EPUBs download
- **Book requests**, **reservations**, **fines**
- **Shop** — cart, checkout, payment proof and order tracking, when the bookstore is enabled
- **Telegram bot** — loan, reservation, membership and order messages in the member's language; commands `/myloans`, `/myorders`, `/status`, `/language`, `/help`
- **Self-registration** — off by default, with optional staff approval

### Online renewal

Off by default: members are told to ask at the desk. Turn it on in **Settings → Online renewal** (`MEMBER_SELF_RENEW`). Members then can't renew a loan that is overdue, in-library only or at its renewal limit, or when their account is restricted or someone else is waiting for the book. Staff renewals at the desk follow the same **Circulation Rules**, but staff may override restrictions and waiting lists.

### Late fines

A late fine is the daily rate × the days the library was open since the due date. The rate comes from the matching **Circulation Rule**, else from Settings. To charge fines, turn on **Fines Enabled** in Settings *and* check the rate in each rule: a rule with a rate of 0 overrides Settings. In-library loans are never fined. Returns, reminders, **Reset Active Fines** and the database cleanup all use the same calculation.

### Unpaid orders

Online bank-transfer orders without a payment proof are cancelled after 24 hours, and their books go back on sale. Members with Telegram get one reminder when a quarter of the time is left. Change the time in **Settings** (`BOOK_SALE_UNPAID_HOURS`); `0` never cancels. Cash orders are not affected. This needs no scheduler: the running app checks every 5 minutes, starting when it boots.

---

## Roles & Access

| Role | Access |
|---|---|
| ADMIN | Everything, including settings, users, calendar, database tools, logs and SQL reports |
| LIBRARIAN | Everything STAFF can do, plus catalogue, stock, acquisitions, reports, circulation rules, translations |
| STAFF | Dashboard, circulation, reservations, members, fines, processing, tasks, sale orders, AI assistant |
| MEMBER | Own account, loans, fines, requests and orders; catalogue and e-books |

Each role includes the ones below it. Borrower details are visible to staff only: public book endpoints never return who borrowed a book.

---

## Languages (English / Khmer / French)

- All pages are under `app/[locale]/...` — routes are `/en/admin` or `/km/admin`
- Available languages are the files in `messages/` (`en.json`, `km.json`, `fr.json`); names and flags come from `lib/locale-meta.ts`
- Strings can be edited, or translated with AI, in **Admin → Translations**
- Telegram messages to members also come from these files; staff alerts and emails are in English
- Enabled locales stored in DB (`ENABLED_LOCALES` setting); English is always on
- Locale switching uses `window.location.href` for reliability across all router states

### Adding a new language

1. Create the language in **Admin → Translations** (or copy `messages/en.json` to `messages/{code}.json` by hand). Translate the whole file.
2. If the code isn't in `lib/locale-meta.ts` yet, add its native name and flag there.
3. Enable it in **Settings → Languages**.
4. Restart the server, because `proxy.ts` reads the list of message files at start-up.

---

## Settings

Settings are stored in the `Settings` table as key-value pairs. These are the main ones; the full list with defaults is in `app/api/settings/route.ts`, and [PROMPT.md](PROMPT.md) describes each.

Loan days, limits, renewals and fine rates below are fallbacks: a matching **Circulation Rule** takes priority.

| Key | Default | Description |
|---|---|---|
| `DEFAULT_LOAN_DAYS` | 14 | Days until take-home loan is due |
| `FINE_PER_DAY` | 0.50 | Fine rate in USD per open day late |
| `FINES_ENABLED` | true | Turn all late fines on or off |
| `MAX_RENEWALS` | 2 | Renewal limit per loan |
| `MAX_LOANS_PER_MEMBER` | 3 | Active take-home loan quota |
| `RESERVATION_EXPIRE_DAYS` | 7 | Days before unfulfilled reservation expires |
| `MEMBER_SELF_RENEW` | false | Members can renew their own loans online |
| `MEMBER_SELF_REGISTER` | false | Public sign-up for membership |
| `MEMBER_ID_FORMAT` | MEM-{YYYY}-{RAND4} | Pattern for new member IDs |
| `BOOK_SALE_ENABLED` | false | Bookstore / shop |
| `BOOK_SALE_UNPAID_HOURS` | 24 | Hours before an unpaid bank-transfer order is cancelled; 0 = never |
| `LIBRARY_NAME` | PVD Library | Shown in header and sidebar |
| `LIBRARY_EMAIL` | — | Contact info |
| `LIBRARY_PHONE` | — | Contact info |
| `BARCODE_PREFIX` | PVD | Prefix for generated barcodes |
| `BARCODE_PADDING` | 6 | Zero-padding for barcode numbers |
| `DEFAULT_STAFF_THEME` | ocean | UI theme for new staff accounts (ocean / slate / academic / emerald / parchment / rosewood / graphite / midnight / terminal) |
| `DEFAULT_STAFF_AUTH_STYLE` | split | Login page style (split / glass / minimal) |
| `DEFAULT_STAFF_AUTH_METHODS` | all | Allowed auth methods (JSON array) |
| `ENABLED_LOCALES` | all | Enabled UI languages (JSON array) |
| `OPAC_THEME` | royal | Public catalogue theme (royal / forest / sunset) |
| `TELEMETRY_ENABLED` | false | Opt-in version check-in with the maintainer |
| `LIBRARY_LOGO` | — | Managed via `/api/settings/logo` (PNG/JPG/WebP/SVG ≤ 2 MB) |

---

## Project Structure

```
pvd-library/
├── app/
│   ├── [locale]/               # All UI pages (locale-prefixed)
│   │   ├── admin/              # Staff-only pages
│   │   │   ├── page.tsx        # Dashboard
│   │   │   ├── books/          # Book catalog + copies + labels
│   │   │   ├── ebooks/         # E-book management
│   │   │   ├── serials/        # Magazines, subscriptions, issues
│   │   │   ├── acquisitions/   # Vendors + purchase orders
│   │   │   ├── stock/          # Receive, deploy, transfer copies
│   │   │   ├── orders/         # Bookstore sale orders
│   │   │   ├── members/        # Member management
│   │   │   ├── circulation/    # Issue / return / active loans
│   │   │   ├── circulation-rules/ # Loan policy by member type / material / branch
│   │   │   ├── calendar/       # Opening hours + closed days
│   │   │   ├── reservations/   # Reservation queue
│   │   │   ├── book-requests/  # Member purchase suggestions
│   │   │   ├── tasks/          # Staff task board
│   │   │   ├── ai-assistant/   # AI assistant
│   │   │   ├── fines/          # Fine management
│   │   │   ├── baskets/        # Batch circulation baskets
│   │   │   ├── inventory/      # Stock-take
│   │   │   ├── reports/        # Analytics + custom reports
│   │   │   ├── barcode/        # Barcode settings + bulk generation
│   │   │   ├── taxonomy/       # Authors, categories, publishers, locations
│   │   │   ├── users/          # User accounts
│   │   │   ├── notifications/  # Alert configuration
│   │   │   ├── logs/           # Activity log
│   │   │   ├── translations/   # UI string editor
│   │   │   ├── tools/          # ISBN repair, duplicates, member IDs
│   │   │   ├── migration/      # PMB import
│   │   │   ├── database/       # Health, cleanup, backup, export
│   │   │   └── settings/       # System settings
│   │   ├── discover/           # Public book catalog
│   │   ├── account/            # Library card, stats, profile
│   │   ├── loans/              # Member's own loans
│   │   ├── fines/              # Member's own fines
│   │   ├── shop/               # Bookstore, cart, checkout, orders
│   │   ├── print/              # Labels + member cards
│   │   ├── ebooks/             # Member e-book access
│   │   ├── requests/           # Member book requests
│   │   ├── basket/             # Member basket view
│   │   ├── auth/               # Login, verify
│   │   └── member/             # Member login + registration
│   └── api/                    # All API routes
├── components/
│   ├── admin/                  # Admin UI components (Sidebar, CommandPalette, BookForm, etc.)
│   ├── member/                 # Library card, Telegram link
│   ├── discover/               # Book and e-book cards
│   ├── shop/                   # Shop layout, payment panel, order status
│   └── shared/                 # Shared components (LanguageToggle, etc.)
├── context/                    # React context providers (logo, name, locales)
├── lib/                        # Shared utilities (auth, prisma, rbac, loan-renewal, late-fines, themes, …)
├── i18n/                       # next-intl routing + request config
├── messages/                   # i18n strings (en.json, km.json, fr.json)
├── prisma/
│   ├── schema.prisma           # Database schema (single source of truth)
│   └── seed.ts                 # Sample data + admin account (erases existing data)
├── proxy.ts                    # Locale prefix handling (Next.js 16 name for middleware)
├── public/
│   └── uploads/                # User-uploaded files — gitignored
├── backups/                    # Local JSON snapshots — gitignored
└── scripts/                    # Backup, restore, health, cleanup, export
```

---

## API Overview

The main routes. [PROMPT.md](PROMPT.md) lists all of them.

### Books
| Route | Methods | Notes |
|---|---|---|
| `/api/books` | GET, POST | Search (`?q=`, `?sort=popular`, `?copies=true`), create |
| `/api/books/[id]` | GET, PATCH, DELETE | Single book; borrowers included for staff only |
| `/api/books/[id]/similar` | GET | Similar books (public) |
| `/api/books/[id]/copies` | GET, POST | Copies list + basket membership (staff only) |
| `/api/books/[id]/barcode` | GET, POST | Generate system barcode |

### Circulation
| Route | Methods | Notes |
|---|---|---|
| `/api/loans` | GET, POST | List / create single loan |
| `/api/loans/batch` | POST | Multi-book batch loan |
| `/api/loans/[id]` | PATCH | Staff: renew / return / mark lost |
| `/api/loans/[id]/renew` | POST | Renew; members can only renew their own loans |
| `/api/member/summary` | GET | Card, stats and next due date for the signed-in member |
| `/api/reservations` | GET, POST | List / create |
| `/api/reservations/[id]` | PATCH, DELETE | Update status |

### Settings & Logo
| Route | Methods | Notes |
|---|---|---|
| `/api/settings` | GET, PUT | All settings (bulk save) |
| `/api/settings/logo` | POST, DELETE | Logo upload/remove only |

### Admin DB
| Route | Methods | Notes |
|---|---|---|
| `/api/admin/db/health` | GET | Integrity scan |
| `/api/admin/db/cleanup` | POST | Fix overdue, fines, copy counts (`dryRun` support) |
| `/api/admin/db/backup` | GET, POST, DELETE | JSON snapshots |
| `/api/admin/db/restore` | POST | Restore a backup |
| `/api/admin/db/export` | GET | Excel export |

---

## Maintenance

### Disk space

| Folder | Typical size | Notes |
|---|---|---|
| `node_modules/` | ~1.2 GB | Never committed — in `.gitignore` |
| `.next/dev` | 0.5–2 GB | Turbopack cache — safe to delete anytime |
| `.next/` (production) | ~50 MB | Clean build output |
| `public/uploads/` | Varies | User files — gitignored |

**Free up disk space at any time:**
```bash
# Windows
rd /s /q .next

# macOS / Linux
rm -rf .next
```

`npm run dev` already does this each time it starts.

### Turbopack preload warnings in dev

Console warnings about CSS files preloaded but not used (`[root-of-the-server]__xx._.css`) are a **known Turbopack dev-mode bug** — not your code. They disappear in production builds and have no visual impact.

---

## Deployment

### Production build

```bash
npm run build
npm start
```

### Environment variables required in production

```env
DATABASE_URL=
NEXTAUTH_SECRET=
NEXTAUTH_URL=
```

Optional (for email magic links / notifications):
```env
EMAIL_SERVER_HOST=
EMAIL_SERVER_PORT=
EMAIL_SERVER_USER=
EMAIL_SERVER_PASS=
EMAIL_SERVER_SECURE=
EMAIL_FROM=
```

See `.env.example` for the Google, AI, ISBN, Telegram, scheduler and check-in variables.

Due-date reminders need a daily call to `/api/cron/notifications` — see [SETUP.md](SETUP.md), section 7.

---

## Deploying with PM2 (Linux)

[PM2](https://pm2.keymetrics.io/) keeps the app running as a background service and restarts it automatically on crash or reboot.

### Prerequisites

- Node.js 20+
- PostgreSQL 15+ running and accessible
- PM2 installed globally: `npm install -g pm2`

### 0. Create the PostgreSQL database and user

```bash
sudo -u postgres psql <<'SQL'
CREATE USER library WITH PASSWORD 'your_password';
CREATE DATABASE library OWNER library;
GRANT ALL PRIVILEGES ON DATABASE library TO library;
SQL
```

> Replace `your_password` with a strong password. Use the same value in `DATABASE_URL` below.

### First-time setup

```bash
# 1. Clone the repo and enter the project directory
git clone https://github.com/vandet91/pvd-library.git
cd pvd-library

# 2. Install dependencies (must run on the Linux host — do NOT copy node_modules from Windows)
npm install --legacy-peer-deps

# 3. Create and fill in the environment file
cp .env.example .env
nano .env
```

Set at minimum:

```env
DATABASE_URL="postgresql://library:your_password@localhost:5432/library"
NEXTAUTH_SECRET="your-random-secret"
NEXTAUTH_URL="http://your-server-ip-or-domain:3000"
```

```bash
# 4. Set up the database (must re-run after every git pull that changes schema.prisma)
npx prisma generate
npx prisma db push

# 5. Create the admin account + sample data
#    NEW, EMPTY DATABASE ONLY — this deletes existing library data
npm run db:seed

# 6. Build for production
npm run build
```

### Create the PM2 ecosystem file

Save this as `ecosystem.config.js` in the project root:

```js
module.exports = {
  apps: [
    {
      name: "pvd-library",
      script: "node_modules/.bin/next",
      args: "start",
      cwd: "/home/your-user/pvd-library",   // ← change to your actual path
      instances: 1,
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
  ],
};
```

> **Note:** Replace `/home/your-user/pvd-library` with the absolute path to the project on your server.

### Start the service

```bash
pm2 start ecosystem.config.js

# Save the process list so PM2 restores it after a server reboot
pm2 save

# Register PM2 to start on system boot (run the command it prints)
pm2 startup
```

### Update / redeploy

Back up first, especially when `schema.prisma` has changed. If `prisma db push` warns about data loss, stop and read what it lists before accepting.

```bash
npm run db:backup                # needs pg_dump for the SQL copy; JSON is always written
git pull origin main
npm install --legacy-peer-deps   # pick up any new packages
npx prisma generate              # regenerate client if schema changed
npx prisma db push               # apply any schema changes to the database
npm run build                    # rebuild
pm2 restart pvd-library
```

### Useful PM2 commands

| Command | Description |
|---|---|
| `pm2 status` | Show all running processes |
| `pm2 logs pvd-library` | Stream live logs |
| `pm2 logs pvd-library --lines 100` | Show last 100 log lines |
| `pm2 restart pvd-library` | Restart after a new build |
| `pm2 stop pvd-library` | Stop the service |
| `pm2 delete pvd-library` | Remove from PM2 |
| `pm2 monit` | Real-time CPU / memory monitor |

### Running on a custom port

Change `PORT` in `ecosystem.config.js`, or pass it inline:

```bash
PORT=4000 pm2 start ecosystem.config.js
```

### Reverse proxy with Nginx (recommended)

For HTTPS and a clean domain, put Nginx in front of the Node process:

```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Then get a free TLS certificate with Certbot:

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

---

## License

Private project — all rights reserved.

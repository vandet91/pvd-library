# PVD Library — Full Project Prompt

> Paste this file as context when starting a new AI session about this project.
> It covers the complete architecture, all modules, all API routes, data models, and conventions.

---

## What This Is

**PVD Library** is a full-featured library management system (similar to PMB / Koha) built from scratch for a real library. It is a multilingual (English, Khmer, French) web application with an admin panel for staff and a public OPAC for members. It also has a bookstore mode (selling books to members).

---

## Tech Stack

| Concern | Technology |
|---------|-----------|
| Framework | **Next.js 16** (App Router, Turbopack) + TypeScript |
| Styling | **Tailwind CSS** + lucide-react icons |
| Database | **PostgreSQL** via **Prisma 6** ORM |
| Auth | **NextAuth v5** — credentials + Google + magic link |
| i18n | **next-intl v4** — English, Khmer, French |
| Barcode scan | **@zxing/browser** (webcam) |
| Charts | **recharts** |
| Excel | **xlsx** (SheetJS) |
| Validation | **zod** |
| Date utils | **date-fns** |
| AI | Provider-agnostic OpenAI-compatible client (`lib/ai-client.ts`) — defaults to Gemini 2.5 Flash |
| Email | Nodemailer (SMTP) |
| Telegram | Bot webhook for member notifications |
| Other | bcryptjs, qrcode, @zxing/browser |

> **Important:** Prisma 7 was evaluated but requires adapters — project stays on **Prisma 6**. Do not upgrade.

> **Important:** Next.js 16 uses `proxy.ts`, not `middleware.ts` — this is a breaking rename from Next.js 15.

---

## Environment Variables (.env)

```env
DATABASE_URL="postgresql://user:password@localhost:5432/pvd-library"
NEXTAUTH_SECRET="..."
NEXTAUTH_URL="http://localhost:3000"

# Google OAuth (optional)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""

# AI (provider-agnostic — swap AI_PROVIDER to use OpenAI, Anthropic, etc.)
AI_PROVIDER="gemini"          # any label; "claude" adds the Anthropic headers
AI_API_KEY="..."
AI_BASE_URL="..."             # the provider's OpenAI-compatible URL
AI_MODEL="gemini-2.5-flash"

# ISBN lookup
NEXT_PUBLIC_ISBNDB_API_KEY=""

# Email / magic link
EMAIL_SERVER_HOST=""
EMAIL_SERVER_PORT=587
EMAIL_SERVER_USER=""
EMAIL_SERVER_PASS=""
EMAIL_SERVER_SECURE=false
EMAIL_FROM=""

# Telegram bot
TELEGRAM_BOT_TOKEN=""
TELEGRAM_BOT_USERNAME=""
TELEGRAM_WEBHOOK_SECRET=""

# Daily reminders: Authorization: Bearer <CRON_SECRET>
CRON_SECRET=""

# Version check-in key (optional)
TELEMETRY_KEY=""
```

---

## Running the Project

```bash
npm install
npm run db:push        # sync Prisma schema → DB (no migration history)
npm run db:seed        # NEW DATABASE ONLY: erases library data, then adds admin + sample data
npm run dev            # dev server on :3000
```

**Admin login:** `admin@pvdlibrary.com` / `admin123`

---

## Routing & File Structure

All user-facing pages live under `app/[locale]/` — locale is always in the URL.

```
app/
  [locale]/
    page.tsx                     # Root redirect → /[locale]/discover
    layout.tsx                   # Locale layout — loads messages, context providers
    discover/                    # Public OPAC (book catalog)
    auth/login/                  # Staff login (3 themes: split, glass, minimal)
    member/login/                # Member portal login (by Member ID)
    member/register/             # Self-registration
    account/                     # Member account: library card, stats, profile
    loans/                       # Member: my loans
    fines/                       # Member: my fines
    requests/                    # Member: my book requests
    basket/                      # Member: reading basket
    ebooks/                      # Member: e-library browser
    shop/                        # Member: bookstore (buy FOR_SALE copies)
    print/                       # Print layouts (labels, member cards)
    admin/
      page.tsx                   # Dashboard
      layout.tsx                 # Admin shell (sidebar + header)
      books/                     # Books CRUD, new, [id], processing, weeding, etc.
      members/                   # Members CRUD
      circulation/               # Borrow / return
      circulation-rules/         # Loan policy by member type / material / branch
      calendar/                  # Opening hours, closed days
      serials/                   # Magazines, subscriptions, issues
      acquisitions/              # Vendors, purchase orders
      book-requests/             # Member purchase suggestions
      tools/                     # ISBN repair, duplicates, member IDs
      fines/                     # Fine management
      reservations/              # Reservation management
      stock/                     # Stock management (receive, deploy, track)
      orders/                    # Sale order management
      reports/                   # Analytics + custom reports + SQL query
      settings/                  # Library settings
      users/                     # User / staff accounts
      inventory/                 # Shelf-check workflow
      baskets/                   # Book basket curation
      barcode/                   # Barcode label printing
      books/processing/          # Processing queue (new arrivals workflow)
      books/weeding/             # Weeding candidates
      books/acquisition/         # Demand intelligence
      books/enrich/              # Bulk AI / ISBN enrichment
      books/covers/              # Cover image audit & bulk fetch
      ebooks/                    # E-library admin
      tasks/                     # Staff task board (AI-generated + manual)
      taxonomy/                  # Authors, categories, publishers, locations
      ai-assistant/              # AI book assistant
      logs/                      # Activity log viewer
      notifications/             # Notification centre
      translations/              # i18n translation editor
      database/                  # DB admin tools (backup, cleanup, health)
      migration/                 # PMB data migration tools

app/api/                         # All API routes (see section below)
lib/                             # Shared server utilities
components/                      # Shared React components
messages/                        # i18n JSON files (en.json, km.json, fr.json)
prisma/
  schema.prisma
  seed.ts
public/uploads/                  # Uploaded files (logo, payment proofs, etc.)
```

---

## Database Models (Prisma)

### Core

| Model | Purpose |
|-------|---------|
| `User` | Staff accounts (ADMIN / LIBRARIAN / STAFF) and member-linked accounts |
| `Member` | Library members (borrowers) — linked to User optionally |
| `Book` | Bibliographic record |
| `BookCopy` | Physical copy of a book — has status, barcode, condition, branch |
| `Loan` | Borrow transaction (member ↔ copy) |
| `Fine` | Fine attached to a loan |
| `Reservation` | Member holds a copy at a branch |
| `Ebook` | Digital resource attached to a book |
| `Rating` | Star rating + review by a member |
| `BookRequest` | Member-suggested acquisition |
| `Category` | Book category (DDC + custom) |
| `Author` | Author record |
| `Publisher` | Publisher record |
| `Location` | Shelf location |
| `Branch` | Library branch |

### Stock & Sales

| Model | Purpose |
|-------|---------|
| `StockMovement` | Audit log of every copy status change (RECEIVED, DEPLOYED, SOLD, etc.) |
| `SaleCart` | Member's active shopping cart |
| `SaleCartItem` | Line item in a cart |
| `SaleOrder` | Completed sale order |
| `SaleOrderItem` | Line item in an order |

### Admin / System

| Model | Purpose |
|-------|---------|
| `Settings` | Key-value store for all library settings |
| `Inventory` | A shelf-check session |
| `InventoryItem` | Individual copy scanned during inventory |
| `Notification` | In-app / Telegram notification |
| `ActivityLog` | Audit trail of all mutations |
| `Basket` | Group of books for batch actions |
| `BasketItem` | Book in a basket |
| `StaffTask` | Task board item (manual or AI-generated) |
| `MemberIncident` | Incident record on a member (lost book, damage, etc.) |
| `QueryTemplate` | Saved SQL query templates (SQL Query tab in Reports) |
| `CirculationRule` | Loan policy per member type / material / branch |
| `LibraryHours`, `ClosedDay` | Library calendar |
| `Serial`, `Subscription`, `SerialIssue` | Magazines and journals |
| `Vendor`, `PurchaseOrder`, `PurchaseOrderItem` | Acquisitions |

### Enums

```
CopyStatus:        STOCK | AVAILABLE | FOR_SALE | BORROWED | RESERVED | SOLD | LOST | DAMAGED | WITHDRAWN
StockMovementType: RECEIVED | DEPLOYED | DEPLOYED_FOR_SALE | TRANSFERRED | RETURNED_TO_STOCK | WITHDRAWN | STATUS_CHANGE | SOLD | SALE_RETURNED
Role:              ADMIN | LIBRARIAN | STAFF | MEMBER
MemberType:        STUDENT | TEACHER | STAFF | PUBLIC
LoanStatus:        ACTIVE | RETURNED | OVERDUE | LOST
LoanType:          HOME | IN_LIBRARY
MemberRestriction: NONE | IN_LIBRARY_ONLY | SUSPENDED | BLOCKED | BLACKLISTED
FineType:          LATE_FEE | REPLACEMENT | DAMAGED
FineStatus:        UNPAID | PAID | WAIVED
ReservationStatus: PENDING | APPROVED | READY | CANCELLED | FULFILLED | EXPIRED
SaleOrderStatus:   PENDING_PAYMENT | PAYMENT_SUBMITTED | PAYMENT_CONFIRMED | PREPARING | READY_FOR_PICKUP | SHIPPED | DELIVERED | COMPLETED | CANCELLED | RETURN_REQUESTED | RETURNED | REFUNDED
MaterialType:      BOOK | MAGAZINE | JOURNAL | NEWSPAPER | DVD | AUDIO_CD | THESIS | MAP | OTHER
AudienceLevel:     CHILDREN | YOUTH | ADULTS | UNSPECIFIED
BookCondition:     EXCELLENT | GOOD | FAIR | POOR | DAMAGED | LOST | WITHDRAWN | ARCHIVED
TaskPriority:      LOW | MEDIUM | HIGH | URGENT
TaskStatus:        PENDING | IN_PROGRESS | DONE | CANCELLED
Gender:            MALE | FEMALE | UNSPECIFIED
IncidentType:      BOOK_DAMAGE | BOOK_LOST | REPEATED_LATE | BEHAVIORAL | POLICY_VIOLATION | OTHER
EbookType:         PDF | EPUB | LINK | VIDEO | AUDIO
BookRequestStatus: PENDING | APPROVED | REJECTED | FULFILLED
InventoryStatus:   ACTIVE | COMPLETED | CANCELLED
NotificationType:  DUE_SOON | OVERDUE | RESERVATION_READY | TEST
NotificationStatus: PENDING | SENT | FAILED | SKIPPED
BasketType:        ITEM | EBOOK | AUTHOR | MEMBER
SaleDeliveryType:  PICKUP | DELIVERY
SerialFrequency:   DAILY | WEEKLY | BIWEEKLY | MONTHLY | BIMONTHLY | QUARTERLY | SEMIANNUAL | ANNUAL | IRREGULAR
SubscriptionStatus: ACTIVE | EXPIRED | CANCELLED | SUSPENDED
IssueStatus:       EXPECTED | RECEIVED | MISSING | CLAIMED | WITHDRAWN
PurchaseOrderStatus: DRAFT | SENT | PARTIAL | RECEIVED | CANCELLED
```

---

## Auth & RBAC

### Roles (lowest → highest)
```
MEMBER < STAFF < LIBRARIAN < ADMIN
```

### How to guard an API route
```ts
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";

const session = await auth();
if (!session || !can(session.user?.role, "LIBRARIAN"))
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
```

### `can(role, minRole)` — returns true if role ≥ minRole.

### NextAuth config (`lib/auth.ts`)
- Providers: credentials (email+password), Google, email (magic link)
- Strategy: JWT
- Session includes: `id`, `name`, `email`, `role`, `image`

---

## i18n Architecture

- **`messages/*.json`** — the languages that exist. `proxy.ts` reads this folder at start-up.
- **`lib/locale-meta.ts`** — native name, flag and direction for 40+ languages.
- **`lib/locales.ts`** — default locale and the built-in codes used by `i18n/routing.ts`.
- **`i18n/request.ts`** — loads the locale's messages; uses `en.json` if the file is missing.
- **`lib/get-enabled-locales.ts`** — reads `ENABLED_LOCALES` from the DB; always includes "en".
- **`lib/navigation.ts`** — re-exports `useRouter`, `usePathname` from `createNavigation(routing)`.
  - ⚠️ **Always import `useRouter`/`usePathname` from `@/lib/navigation`**, never from `next/navigation`, in any client component that needs locale-aware navigation.
- Locale switching uses `window.location.href` (hard redirect) — reliable across all router states.

### Adding a new language
1. Create the language in **Admin → Translations** (or copy `messages/en.json` to `messages/{code}.json` by hand). Translate the whole file.
2. If the code isn't in `lib/locale-meta.ts` yet, add its native name and flag there.
3. Enable it in **Settings → Languages**.
4. Restart the server, because `proxy.ts` reads the list of message files at start-up.

### Context providers (all server-populated in `app/layout.tsx`)
- `useEnabledLocales()` — currently active locales
- `useLibraryName()` — from `LIBRARY_NAME` setting
- `useLibraryLogo()` — logo URL, empty string = no logo

---

## Key Library Files

| File | Purpose |
|------|---------|
| `lib/auth.ts` | NextAuth config |
| `lib/prisma.ts` | Singleton Prisma client |
| `lib/rbac.ts` | `can(role, minRole)` role hierarchy |
| `lib/activity-log.ts` | `logActivity(actor, action, params)` — audit trail |
| `lib/ai-client.ts` | Provider-agnostic AI client, `AI_ENABLED` boolean, `AI_MODEL` |
| `lib/barcode.ts` | Next book barcode (`{BARCODE_PREFIX}-{number}`) |
| `lib/mailer.ts` | Nodemailer SMTP helper |
| `lib/telegram.ts` | Sends Telegram messages; English staff alert texts |
| `lib/notifications.ts` | `runAllNotifications()` — daily due-soon, overdue, reservation and membership reminders |
| `lib/loan-renewal.ts` | `checkRenewal` / `applyRenewal` — the one renewal policy for desk and online |
| `lib/circulation-rules.ts` | `resolveCirculationRule()` — most specific rule, else Settings |
| `lib/calendar.ts` | Skips closed days: fines, and due dates of batch loans |
| `lib/late-fines.ts` | `lateFine(loan, returnDate)` — the one late fine calculation |
| `lib/bot-texts.ts` | Telegram translations, `esc()`, each member's language |
| `lib/member-messages.ts` | `tellMember()` — loan, reservation, request and membership messages |
| `lib/order-messages.ts` | `notifyOrder()` — bookstore order messages |
| `lib/sale-orders.ts` | Bookstore rules: which copies can be bought, `lockSales()`, order numbers |
| `lib/unpaid-orders.ts` | Cancels unpaid orders and reminds members; run by `instrumentation.ts` |
| `lib/order-date.ts` | `formatOrderDate()` — dates with Khmer month names |
| `lib/themes.ts` | Staff UI theme list |
| `lib/ics.ts` | Calendar (.ics) export of due dates |
| `lib/telemetry.ts` | Opt-in version check-in |
| `lib/excel.ts` | XLSX generation utilities |
| `lib/price-format.ts` | `formatPrice(amount, currency)` |
| `lib/book-availability.ts` | Compute available copy count for a book |
| `lib/locales.ts` | Default + built-in locales |
| `lib/navigation.ts` | Locale-aware router (use this) |

---

## Settings System

All settings live in the `Settings` table as `key → value` strings.

**API:**
- `GET /api/settings` → returns all keys with defaults merged
- `PUT /api/settings` → bulk save (only known keys); does NOT include `LIBRARY_LOGO`
- `POST /api/settings/logo` → upload logo (PNG/JPG/WebP/SVG ≤ 2 MB) → `public/uploads/logo.{ext}`
- `DELETE /api/settings/logo` → remove logo

After saving settings that affect context (locales, library name, logo), call `router.refresh()` from `next/navigation` to re-run server components.

### All Settings Keys

Defaults come from `app/api/settings/route.ts`.

| Key | Default | Notes |
|-----|---------|-------|
| `DEFAULT_LOAN_DAYS` | `14` | Fallback when no Circulation Rule matches |
| `FINE_PER_DAY` | `0.50` | Fallback, as above |
| `FINES_ENABLED` | `true` | Turns late fines on or off, also those from Circulation Rules |
| `MAX_RENEWALS` | `2` | Fallback, as above |
| `MAX_LOANS_PER_MEMBER` | `3` | Fallback, as above |
| `LIBRARY_NAME` | `PVD Library` | Shown in navbar, login, footer |
| `LIBRARY_EMAIL` | — |  |
| `LIBRARY_PHONE` | — |  |
| `LIBRARY_ADDRESS` | — |  |
| `LIBRARY_TELEGRAM` | — |  |
| `BARCODE_PREFIX` | `PVD` | e.g. `PVD-000123` |
| `BARCODE_PADDING` | `6` | Zero-pad width |
| `RESERVATION_EXPIRE_DAYS` | `7` |  |
| `MAX_RESERVATION_QUEUE_MULTIPLIER` | `3` | Reservation queue limit, per copy |
| `DEFAULT_REPLACEMENT_COST` | `20.00` | Used for lost books without a price |
| `DEFAULT_STAFF_THEME` | `ocean` | ocean / slate / academic / emerald / parchment / rosewood / graphite / midnight / terminal |
| `DEFAULT_STAFF_AUTH_STYLE` | `split` | split / glass / minimal |
| `DEFAULT_STAFF_AUTH_METHODS` | `["password","google","magic"]` | JSON array |
| `ENABLED_LOCALES` | built-in codes | JSON array; "en" always included |
| `AI_SEARCH_ADMIN` | `true` | AI search for staff |
| `AI_SEARCH_MEMBER` | `true` | AI search in the catalogue |
| `NOTIFICATIONS_ENABLED` | `true` | All reminders |
| `DUE_SOON_DAYS` | `3` | Days before the due date |
| `TELEGRAM_NOTIFICATIONS_ENABLED` | `true` |  |
| `TELEGRAM_ADMIN_CHAT_ID` | — | Chat that gets staff alerts |
| `TELEGRAM_MEMBERSHIP_EXPIRY_DAYS` | `7` |  |
| `TELEGRAM_LINK_MEMBER` | `true` |  |
| `PHONE_CLICK_ACTION` | `both` |  |
| `TELEMETRY_ENABLED` | `false` | Opt-in version check-in, every 6 hours |
| `TELEMETRY_ENDPOINT` | `https://me.mrsloth.org/api/telemetry` |  |
| `TELEMETRY_KEY` | — | Secret; never returned by the API. Falls back to the env var |
| `STOCK_CURRENCY` | `USD` |  |
| `STOCK_SECONDARY_CURRENCY` | — | Empty = off |
| `STOCK_SECONDARY_RATE` | `4100` |  |
| `BOOK_SALE_ENABLED` | `false` | Bookstore / FOR_SALE mode |
| `BOOK_SALE_QR_IMAGE` | — |  |
| `BOOK_SALE_PAYMENT_METHODS` | `qr` | Comma-separated: qr, cash_on_pickup |
| `BOOK_SALE_SHIPPING_FEE` | `2.00` |  |
| `BOOK_SALE_TAX_RATE` | `0` |  |
| `BOOK_SALE_DELIVERY_ENABLED` | `true` |  |
| `BOOK_SALE_PICKUP_ENABLED` | `true` |  |
| `BOOK_SALE_RETURN_WINDOW_DAYS` | `7` |  |
| `BOOK_SALE_UNPAID_HOURS` | `24` | Unpaid bank-transfer orders are cancelled after this many hours; `0` = never. Members with Telegram get one reminder when a quarter of the time is left |
| `BOOK_SALE_CART_HOLD_MINUTES` | `60` | How long a cart reserves a copy |
| `BOOK_SALE_BANK_NAME` | — |  |
| `BOOK_SALE_ACCOUNT_NAME` | — |  |
| `BOOK_SALE_ACCOUNT_NUMBER` | — |  |
| `BOOK_SALE_PAYMENT_INSTRUCTIONS` | — |  |
| `MEMBER_SELF_REGISTER` | `false` | Public self-registration |
| `MEMBER_SELF_REGISTER_AUTO_APPROVE` | `false` | Skip staff approval |
| `MEMBER_SELF_RENEW` | `false` | Members can renew online; off means "ask at the desk" |
| `MEMBER_ID_FORMAT` | `MEM-{YYYY}-{RAND4}` | Tokens include `{YYYY}`, `{RAND4}`, `{SEQ4}` |
| `MEMBER_ID_COUNTER` | `0` | Counter behind `{SEQ*}` |
| `OPAC_THEME` | `royal` | royal / forest / sunset |
| `OPAC_FULL_WIDTH` | `false` |  |
| `OPAC_PAGE_BG` | `light` | light / white / dark |
| `OPAC_FONT` | `default` |  |
| `OPAC_FONT_EN` | `default` |  |
| `OPAC_FONT_KM` | `default` |  |
| `OPAC_CUSTOM_FONTS` | `[]` | JSON: `[{name, url}]` |
| `PUBLIC_FOOTER_ENABLED` | `false` |  |
| `PUBLIC_FOOTER_SHOW` | `phone,email,telegram,address` |  |
| `PUBLIC_FOOTER_DESCRIPTION` | `Your gateway to knowledge and discovery. Explore, learn, and grow with us.` |  |
| `LIBRARY_HOURS` | — |  |
| `LIBRARY_WHATSAPP` | — |  |
| `LIBRARY_WEBSITE` | — |  |
| `PUBLIC_PAGINATION_MODE` | `loadmore` | numbers / loadmore |
| `PUBLIC_PAGINATION_LIMIT` | `30` |  |
| `BOOK_COVER_STYLE` | `spine` | spine / vignette / tilt / hardcover |
| `BOOK_COVER_FRAME` | `none` | none / accent / glow / classic / shadow |
| `AUDIENCE_LEVEL_LABELS` | JSON | JSON map of display names |
| `LIBRARY_LOGO` | — | Managed via `/api/settings/logo` only |

---

## All API Routes

Methods come from the code. Check the `can(...)` guard in each file for the role required.

### Books
```
GET,POST           /api/books                                     search, filter, paginate / create with initial copies
GET,PATCH,DELETE   /api/books/[id]                                one book; active borrowers returned to staff only
GET                /api/books/[id]/similar                        similar books (public)
GET,POST           /api/books/[id]/copies                         staff-only copy list / add copies (status STOCK)
GET                /api/books/[id]/availability                   copy availability for the catalogue
POST,GET           /api/books/[id]/barcode                        book barcode
POST               /api/books/[id]/translate                      AI-translate a field
POST               /api/books/batch                               bulk operations
POST,GET           /api/books/import                              import template / import file
GET                /api/books/export                              export books
POST               /api/books/barcode/bulk                        bulk barcode generation
POST               /api/books/ai-enrich                           AI enrichment
POST               /api/books/ai-suggest                          AI suggestions
GET                /api/books/ai-duplicates                       possible duplicates
POST               /api/books/isbn-enrich/bulk                    ISBN lookup + enrich
GET                /api/books/isbn-enrich/stats                   enrichment coverage
POST               /api/books/covers/audit                        check cover URLs
POST               /api/books/covers/remove                       remove covers
GET                /api/books/covers/elibrary-search              search for covers
GET,POST           /api/books/covers/elibrary-bulk                bulk cover fetch
GET                /api/books/processing                          processing queue
POST               /api/books/processing/scan                     scan during processing
GET                /api/books/quality                             data quality report
GET                /api/books/weeding                             weeding candidates
GET                /api/books/acquisition                         demand intelligence: high demand, understocked, pending requests
GET                /api/copies                                    copies by ids or bookId
PATCH,DELETE       /api/copies/[id]                               update / delete a copy
```

### Members
```
GET,POST           /api/members                                   list / create
GET,PATCH,DELETE   /api/members/[id]                              one member
GET,POST,PATCH     /api/members/[id]/incidents                    incident records
POST               /api/members/[id]/portal                       create or update the portal login
GET                /api/members/[id]/recommendations              book recommendations
GET,POST           /api/members/[id]/restriction                  view / change restriction
POST,GET           /api/members/import                            import members
GET                /api/members/export                            export members
POST               /api/members/register                          public self-registration
GET                /api/members/risk                              at-risk members
GET                /api/member/summary                            signed-in member: card, stats, next due, fines
GET                /api/member/status                             signed-in member: account status
GET                /api/member/fines                              signed-in member: own fines
```

### Circulation
```
GET,POST           /api/loans                                     list (members see their own, with renewal info) / checkout
PATCH              /api/loans/[id]                                staff: return, renew, mark lost
POST               /api/loans/[id]/renew                          renew; members only their own, and only if MEMBER_SELF_RENEW is on
POST               /api/loans/batch                               borrow several books at once
GET                /api/loans/risk                                overdue risk
GET                /api/fines                                     list
PATCH              /api/fines/[id]                                pay / waive / edit
POST               /api/fines/batch                               pay or waive all of a member's fines
GET,POST           /api/reservations                              list / create
PATCH,DELETE       /api/reservations/[id]                         update status / delete
GET,POST           /api/circulation-rules                         list / create rules
PATCH,DELETE       /api/circulation-rules/[id]                    edit / delete
GET                /api/circulation-rules/resolve                 rule that applies to a combination
GET,PUT            /api/calendar/hours                            opening hours
GET,POST           /api/calendar/closed-days                      closed days
PATCH,DELETE       /api/calendar/closed-days/[id]                 edit / delete
```

### Stock and acquisitions
```
GET                /api/stock                                     movements + summary
GET                /api/stock/copies                              copies by status (?status=STOCK|FOR_SALE)
POST               /api/stock/receive                             copies → STOCK (ids or barcodes)
POST               /api/stock/deploy                              STOCK → AVAILABLE or FOR_SALE
POST               /api/stock/transfer                            move between branches
GET,POST           /api/inventory                                 stock-take sessions
GET,PATCH,DELETE   /api/inventory/[id]                            one session
POST,DELETE        /api/inventory/[id]/scan                       scan / undo scan
GET,POST           /api/acquisitions/vendors                      vendors
PATCH,DELETE       /api/acquisitions/vendors/[id]                 edit / delete vendor
GET,POST           /api/acquisitions/orders                       purchase orders
GET,PATCH,DELETE   /api/acquisitions/orders/[id]                  one order
POST               /api/acquisitions/orders/[id]/receive          receive items
```

### Serials
```
GET,POST           /api/serials                                   list / create
GET,PATCH,DELETE   /api/serials/[id]                              one serial
POST               /api/serials/[id]/subscriptions                add subscription
PATCH,DELETE       /api/serials/[id]/subscriptions/[subId]        edit / delete
GET,POST           /api/serials/[id]/issues                       issues
PATCH,DELETE       /api/serials/[id]/issues/[issueId]             check in / edit / delete
```

### Reports
```
GET                /api/reports                                   analytics data
GET                /api/reports/export                            export analytics (?format=xlsx|csv)
GET                /api/reports/custom                            ready-made report (?type=…)
POST               /api/reports/query                             read-only SQL (ADMIN)
GET,POST           /api/reports/templates                         saved SQL (ADMIN)
PATCH,DELETE       /api/reports/templates/[id]                    edit / delete
```

### Sales (bookstore)
```
GET                /api/shop/books                                books for sale
GET                /api/sale/cart                                 member's cart
POST,DELETE        /api/sale/cart/items                           add / remove item
POST               /api/sale/checkout                             create order from cart
GET                /api/sale/orders                               own orders
GET,PATCH          /api/sale/orders/[id]                          one order
POST               /api/sale/orders/[id]/upload                   upload payment screenshot
POST               /api/sale/orders/[id]/payment                  submit payment proof
GET                /api/admin/sale/orders                         all orders
PATCH              /api/admin/sale/orders/[id]                    process an order
GET                /api/admin/sale/books                          for-sale inventory
POST               /api/admin/sale/counter                        walk-in sale
```

### Taxonomy
```
GET,POST           /api/categories
PATCH,DELETE       /api/categories/[id]
GET,POST           /api/authors
PATCH,DELETE       /api/authors/[id]
GET,POST           /api/publishers
PATCH,DELETE       /api/publishers/[id]
GET,POST           /api/locations                                 shelf locations
PATCH,DELETE       /api/locations/[id]
GET,POST           /api/branches                                  library branches
PATCH,DELETE       /api/branches/[id]
```

### E-Library
```
GET,POST           /api/ebooks                                    list / create
GET,PATCH,DELETE   /api/ebooks/[id]                               one e-book; protected file URL hidden below LIBRARIAN
GET                /api/ebooks/[id]/download                      serve the file
```

### Users and sign-in
```
GET,POST           /api/auth/[...nextauth]                        NextAuth
GET,POST           /api/users                                     accounts (ADMIN)
PATCH,DELETE       /api/users/[id]                                edit / delete (ADMIN)
GET,PATCH          /api/users/me                                  own profile and theme
POST               /api/users/me/password                         change own password
```

### Settings and content
```
GET,PUT            /api/settings                                  public read (secrets removed) / bulk save
POST,DELETE        /api/settings/logo                             upload / remove logo
POST               /api/upload                                    file upload
GET,PUT            /api/admin/translations                        UI strings
POST               /api/admin/translations/ai                     AI-translate a locale
POST               /api/admin/translations/publish                write messages/{code}.json
GET,POST,DELETE    /api/admin/translations/locales                add / remove a locale
GET,POST           /api/ratings                                   ratings
DELETE             /api/ratings/[id]
GET,POST           /api/book-requests                             purchase suggestions
PATCH,DELETE       /api/book-requests/[id]
GET,POST           /api/baskets                                   baskets
GET,PATCH,DELETE   /api/baskets/[id]
POST,PATCH,DELETE  /api/baskets/[id]/items                        add / tag / remove books
POST               /api/baskets/[id]/actions                      batch action on tagged books
GET                /api/public/stats                              public counts
```

### Notifications, tasks and AI
```
GET                /api/notifications                             header notifications
GET                /api/alerts                                    sidebar badge counts
GET                /api/admin/notifications                       notification log
POST               /api/admin/notifications/test                  send a test
GET,POST           /api/cron/notifications                        send daily reminders (CRON_SECRET or ADMIN)
GET,POST,DELETE    /api/telegram/link                             link / unlink own Telegram
POST               /api/telegram/webhook                          bot webhook
POST               /api/telegram/register-webhook                 register the webhook
GET,POST           /api/staff-tasks                               task board
PATCH,DELETE       /api/staff-tasks/[id]
POST               /api/admin/assistant                           staff AI assistant
POST               /api/search/chat                               catalogue AI search
```

### Administration
```
GET,DELETE         /api/logs                                      activity log / clear
GET                /api/admin/db/health                           integrity scan
POST               /api/admin/db/cleanup                          fix common issues (dryRun)
GET,POST,DELETE    /api/admin/db/backup                           list, create, delete backups
POST               /api/admin/db/restore                          restore — overwrites data
GET                /api/admin/db/export                           Excel export
POST               /api/admin/db/reset-sales                      erase all sale data
POST               /api/admin/fines/reset                         recalculate unpaid late fines
POST               /api/admin/telemetry/test                      send a check-in now
GET,POST           /api/admin/tools/fix-isbn                      repair ISBNs
POST               /api/admin/tools/fix-language
GET,POST           /api/admin/tools/dedup-books
GET,POST           /api/admin/tools/dedup-authors
GET,POST           /api/admin/tools/dedup-members
GET,POST           /api/admin/tools/regen-member-ids
```

### PMB migration (ADMIN)
```
POST               /api/admin/migration/pmb/backfill-notice-id
POST               /api/admin/migration/pmb/backfill-pmb-id
POST               /api/admin/migration/pmb/debug
GET,POST           /api/admin/migration/pmb/fix-duplicates
POST               /api/admin/migration/pmb/fix-unmatched
POST               /api/admin/migration/pmb/gen-barcodes
POST               /api/admin/migration/pmb/import-missing-copies
GET                /api/admin/migration/pmb/lookup
POST               /api/admin/migration/pmb/migrate-loans
POST               /api/admin/migration/pmb/missing
POST,GET           /api/admin/migration/pmb/rollback-loans
POST               /api/admin/migration/pmb
GET                /api/admin/migration/pmb/stats
GET                /api/admin/migration/pmb/validate
POST               /api/admin/migration/pmb/wipe                  erase all library data before a fresh import
```

---

## Modules Detail

### Stock Management (`/admin/stock`)

**Workflow:** Physical copies move through statuses via deliberate actions:
```
[Added to book] → STOCK → AVAILABLE (loanable shelf)
                        → FOR_SALE (bookstore shelf)
                 ↑
          [Receive to Stock pulls any status back to STOCK]
```

**UI sections:**
- **Summary cards** — In Stock / Available / For Sale / Total Copies + sales stats if bookstore enabled
- **In Stock panel** — auto-loads on page open; copies with `status = STOCK` grouped by book; blue info note explains `AVAILABLE` copies bypass this (they were added directly or pre-date stock workflow)
- **Receive to Stock modal** — scan input (barcode, auto-focused, Enter to queue) + manual paste. API resolves barcodes → UUIDs. Any status → STOCK; decrements `availableCopies` if was AVAILABLE
- **Deploy modal** — select copies (grouped by book, select-all per group), choose branch, target `AVAILABLE` or `FOR_SALE`, optional per-book price
- **For Sale Inventory panel** — price management; set individual or bulk per-book price

**Key API behaviour:**
- `POST /api/stock/receive` — accepts UUIDs or barcodes mixed. Non-UUID strings are looked up by barcode. Blocks if copy has active loan.
- `POST /api/stock/deploy` — moves STOCK → target status, sets branchId, logs StockMovement
- `GET /api/stock/copies?status=STOCK` — used by In Stock panel and Deploy modal
- `GET /api/stock/copies?status=FOR_SALE` — used by For Sale Inventory panel

---

### Reports (`/admin/reports`)

**Three tabs:**

#### Analytics
- `GET /api/reports` returns: totalBorrowed, totalReturned, totalOverdue, totalFinesCollected, totalBooks, totalCopies, activeMembers, copyStatusDistribution, copyConditionDistribution, popularBooks, monthlyLoans, categoryDistribution, materialTypeDistribution, audienceLevelDistribution, topMembers, finesByMonth
- Supports `?from=&to=&branchId=` date/branch filtering
- Export: `GET /api/reports/export?format=xlsx|csv`

#### Custom Reports (30+ types)
Groups: Circulation, Overdue & Fines, Collection, Members, Analytics, Sales

Report IDs: `active-loans`, `all-unreturned`, `loans-by-date`, `returns-by-date`, `returned-loans`, `expiring-today`, `loans-by-location`, `reservations`, `overdue`, `unpaid-fines`, `all-books`, `new-acquisitions`, `books-by-language`, `books-by-category`, `count-by-category`, `copies-by-status`, `total-copies`, `copies-added`, `with-ebooks`, `low-stock`, `never-borrowed`, `borrowers-list`, `top-borrowers`, `expiring-members`, `book-requests`, `most-borrowed`, `most-read-category`, `basket-tagged`, `basket-untagged`, `sales-orders`, `best-selling`, `sales-revenue`, `payment-methods`, `tax-collected`

UI features:
- Searchable left sidebar (filter by name/description)
- **Single click** = select · **Double-click** = select + run + scroll to results
- Sortable columns (click header), 50-row pagination, CSV + Excel export
- Quick date presets: Today / Week / Month / Year / Clear

#### SQL Query (Admin only)
- Dark SQL editor, Ctrl+Enter to run
- Only SELECT / WITH allowed — all DML/DDL blocked by keyword check
- Auto-caps at 1,000 rows if no LIMIT
- `POST /api/reports/query` — also handles BigInt and Date serialisation
- **Saved Templates** — `QueryTemplate` table. Save/edit/delete named queries in sidebar.

---

### OPAC / Discover (`/discover`)

Public book catalog:
- Search matches every word across title, author, publisher, ISBN, barcode, call number and category
- Shareable URLs: `?book=`, `?q=`, `?category=`; Esc closes the book dialog
- Similar books (`/api/books/[id]/similar`); missing cover files fall back to a generated cover
- Filter by category, material type, audience level, language, availability
- Sort by title, number, newest, year, available first, most borrowed
- Book cards with cover, availability badge, borrow/reserve/buy buttons
- AI chat search (`/api/search/chat`)
- Book request form for missing titles
- For-Sale books shown in Discover if `BOOK_SALE_ENABLED`

---

### Circulation (`/admin/circulation`)

- Checkout: scan member ID or barcode → scan book barcode → create loan
- Return: scan barcode → mark returned → auto-calculate fine if overdue
- Loan types: HOME (take away) or IN_LIBRARY (reading room only)
- Loan days, limits, renewals and fine rate come from the matching Circulation Rule, else Settings
- Renewal: `lib/loan-renewal.ts`. Refused when overdue, in-library, lost, returned or at the limit. Online renewal (`MEMBER_SELF_RENEW`, off by default) also refuses restricted accounts and books someone is waiting for
- Overdue detection runs on loan fetch (compares dueDate to now)
- Fine auto-created on return: fine rate × open days late (closed days are skipped). IN_LIBRARY loans are never fined
- Late fines are only worked out in `lib/late-fines.ts`; returns, overdue reminders, the fine reset and the database cleanup all use it

---

### Bookstore / Shop (`/shop`)

Enabled when `BOOK_SALE_ENABLED = true`.

Member flow: Browse FOR_SALE books → Add to cart → Checkout → Upload payment proof (bank transfer) or pay cash at pickup → Await staff confirmation → Pickup/delivery

Staff flow (admin): Confirm payment → Prepare → Ready for pickup or Ship → Complete. Also cancel, approve / decline a return, and refund. The allowed steps are in `app/api/admin/sale/orders/[id]/route.ts`.

Counter sale: instant walk-in sale without online order flow.

- A copy stays `FOR_SALE` until its order is completed, so always use `BUYABLE_COPY` from `lib/sale-orders.ts` to ask whether it can be bought. Call `lockSales(tx)` before checking copies or taking an order number.
- `instrumentation.ts` cancels unpaid bank-transfer orders at boot and every 5 minutes (`BOOK_SALE_UNPAID_HOURS`). Cash orders are left alone.
- Member and staff order pages and Telegram messages are translated (`shopOrder`, `staffOrders`, `telegramOrders` in `messages/*.json`). Shared UI is in `components/shop/`.

---

## Component Architecture

### Admin Layout
- `components/admin/AdminShell.tsx` — mobile drawer and Ctrl+K state
- `components/admin/nav-items.ts` — every admin link with its minimum role; used by sidebar and palette
- `components/admin/Sidebar.tsx` — grouped navigation, logo, logout
- `components/admin/CommandPalette.tsx` — Ctrl+K quick search
- `components/admin/Header.tsx` — menu and search buttons, theme picker, notification bell, user avatar, language switcher
- `components/Providers.tsx` — wraps app with SessionProvider + context providers

### Key Shared Components
- `components/admin/BookCopiesPanel.tsx` — physical copies panel on book detail page
- `components/admin/BookForm.tsx` — book create/edit form
- `components/admin/MemberForm.tsx` — member create/edit form
- `components/shared/Pagination.tsx` — reusable pagination
- `components/shared/EbookViewer.tsx` — opens an e-book; `PdfReader.tsx` and `ReaderShell.tsx` are the PDF reader (paper colours, layouts, saved page)
- `components/discover/` — book and e-book cards
- `components/shop/` — shop layout, payment panel, order status
- `components/BookCover.tsx` — cover image with generated fallback
- `components/SimilarBooks.tsx` — "You may also like"
- `components/member/LibraryCard.tsx` — digital card with barcode
- `components/member/TelegramLinkWidget.tsx` — link / unlink Telegram on the Account page
- `components/BookSearchChat.tsx` — AI chat widget for OPAC
- `components/admin/DashboardLoanChart.tsx` — dashboard activity chart

---

## AI Integration

`lib/ai-client.ts` — provider-agnostic, uses OpenAI-compatible SDK:
- Set `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` in `.env`
- `AI_ENABLED` boolean — `true` when API key is configured and non-trivial
- Used for: book description generation, field translation, cover fetching suggestions, duplicate detection, member recommendations, chat search, task generation, translation of UI strings

---

## Activity Logging

Every successful mutation should call:
```ts
import { logActivity, actorFromSession, Actions } from "@/lib/activity-log";

await logActivity(actorFromSession(session), Actions.LOAN_CHECKOUT, {
  entityType: "Loan",
  entityId:   loan.id,
  detail:     { bookTitle, memberName },
});
```

`Actions` is a namespace of dot-separated strings: `"loan.checkout"`, `"member.created"`, `"stock.received"`, etc.

---

## Notifications

- `runAllNotifications()` in `lib/notifications.ts` sends the daily reminders by email and Telegram. It runs when `/api/cron/notifications` is called: by a scheduler with `CRON_SECRET`, or by an admin.
- Telegram messages to members go out in the member's language: use `tellMember(member, message)` from `lib/member-messages.ts` or `notifyOrder(member, order, message)` from `lib/order-messages.ts`. The texts are in `messages/*.json` under `telegram` and `telegramOrders`. Escape names, titles and notes with `esc()`: Telegram reads messages as HTML.
- `lib/bot-texts.ts` remembers each member's language in the activity log (`member.language`), set when they link Telegram, place an order or use `/language` in the bot.
- If the activity log is cleared, bot messages go back to English until the member links, orders or picks a language again.
- For staff alerts use `notifyAdmin(text)` from `lib/telegram.ts`; ready-made texts, in English, are in `tg`.

---

## Key Conventions & Gotchas

1. **`proxy.ts` not `middleware.ts`** — Next.js 16 renamed this. Do not create `middleware.ts`.
2. **Prisma 6** — Do not upgrade to Prisma 7 (requires adapters).
3. **Locale routing** — Every page is under `app/[locale]/`. All links must be locale-prefixed.
4. **`useRouter` / `usePathname`** — Always import from `@/lib/navigation`, NOT from `next/navigation`, in client components that need locale-aware routing.
5. **Settings context refresh** — After saving settings that affect context providers, call `router.refresh()` (from `next/navigation`) to re-run server components.
6. **`LIBRARY_LOGO`** — Never include in `PUT /api/settings`. Managed only via `/api/settings/logo`.
7. **Copy creation status** — `POST /api/books/[id]/copies` creates with `status: "STOCK"` by default (stock workflow). Direct book creation via `POST /api/books` creates initial copies as `AVAILABLE` (legacy).
8. **Barcode format** — books: `{BARCODE_PREFIX}-{zero-padded number}`, e.g. `PVD-000042`. Copies add `-C{number}`, e.g. `PVD-000042-C003`.
9. **Auth guard pattern** — Every non-public API route checks `const session = await auth()` then `can(session.user?.role, "MINIMUM_ROLE")`.
10. **SQL Query security** — `/api/reports/query` only allows SELECT/WITH. Blocks INSERT, UPDATE, DELETE, DROP, ALTER, CREATE, TRUNCATE, GRANT, REVOKE, EXECUTE, EXEC, CALL, COPY, VACUUM, ANALYZE. Auto-adds LIMIT 1000 if none present.
11. **Prisma `db push`** — The project uses `db push` (not `migrate dev`) because the DB user lacks CREATE DATABASE permission for the shadow DB needed by `migrate dev`.
12. **Borrower privacy** — Public endpoints must never return loans, borrowers or member records. `/api/books/[id]` adds them for STAFF and up only.
13. **Ownership** — Member endpoints must check that the record belongs to the signed-in member; return 404 otherwise.
14. **Seeding** — `npm run db:seed` deletes library data first. Never run it on a live database.

---

## How to Add a New Feature (checklist)

- [ ] Add Prisma model / fields to `prisma/schema.prisma` → run `npx prisma db push && npx prisma generate`
- [ ] Create API route under `app/api/...` with auth guard + `logActivity` call
- [ ] Create page under `app/[locale]/admin/...` — import `useRouter/usePathname` from `@/lib/navigation` if needed
- [ ] Add the link to `components/admin/nav-items.ts` with its minimum role (sidebar and Ctrl+K pick it up)
- [ ] Add i18n keys to `messages/en.json` (and `km.json`, `fr.json`)
- [ ] Add any new Settings keys to `app/api/settings/route.ts` defaults object

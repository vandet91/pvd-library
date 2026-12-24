# PVD Library — Setup & Configuration Guide

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | 20.9+ | [nodejs.org](https://nodejs.org) |
| PostgreSQL | 15+ | Must be running before starting the app |
| npm | 9+ | Comes with Node.js |

---

## 1. Clone & Install

```bash
git clone <your-repo-url>
cd pvd-library
npm install
```

---

## 2. Environment Variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

### Required

```env
# PostgreSQL connection string
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/pvd_library"

# NextAuth — generate with: openssl rand -base64 32
# On Windows PowerShell: [Convert]::ToBase64String((1..32|%{Get-Random -Max 256}))
NEXTAUTH_SECRET="your-secret-here"
NEXTAUTH_URL="http://localhost:3000"
```

### Optional — Email (magic-link login & notifications)

```env
EMAIL_SERVER_HOST="smtp.gmail.com"
EMAIL_SERVER_PORT="587"
EMAIL_SERVER_USER="your-email@gmail.com"
EMAIL_SERVER_PASS="your-app-password"
EMAIL_SERVER_SECURE="false"   # "true" only for port 465
EMAIL_FROM="PVD Library <your-email@gmail.com>"
```

> For Gmail, use an **App Password** (Google Account → Security → 2-Step Verification → App passwords).

### Optional — Google OAuth

```env
GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your-client-secret"
```

> Create credentials at [console.cloud.google.com](https://console.cloud.google.com) → APIs & Services → Credentials → OAuth 2.0 Client.
> Authorized redirect URI: `http://localhost:3000/api/auth/callback/google`

### Optional — AI Book Search

```env
# Gemini Flash (free tier — recommended to start)
AI_PROVIDER=gemini
AI_API_KEY=AIza...
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
AI_MODEL=gemini-2.5-flash
```

Get a free key at [aistudio.google.com](https://aistudio.google.com) → Get API Key.

### Optional — Telegram Bot

```env
TELEGRAM_BOT_TOKEN=7123456789:AAF...
TELEGRAM_BOT_USERNAME=your_bot_username_bot
TELEGRAM_WEBHOOK_SECRET=any-random-string
```

See **Section 6** for full Telegram setup.

### Optional — other

```env
# Better ISBN lookup for Asian / Khmer books (isbndb.com)
NEXT_PUBLIC_ISBNDB_API_KEY=

# Lets a scheduler trigger daily reminders — see Section 7
CRON_SECRET=any-long-random-string

# Opt-in version check-in with the maintainer (Settings → System)
TELEMETRY_KEY=
```

---

## 3. Database Setup

```bash
# Create tables from schema
npm run db:push

# Seed with sample data + default admin account
npm run db:seed
```

> ⚠️ **Only seed a new, empty database.** The seed script first **deletes all** books, members, loans, fines, e-books, authors, publishers and categories, then adds sample data and the admin account. Never run it on a library that is in use — take a backup with `npm run db:backup` if in doubt.

Default admin credentials (change after first login):

| Field | Value |
|-------|-------|
| Email | `admin@pvdlibrary.com` |
| Password | `admin123` |

---

## 4. Run the App

```bash
# Development
npm run dev

# Production build
npm run build
npm run start
```

Open [http://localhost:3000](http://localhost:3000)

---

## 5. First-Time Admin Setup

1. Log in at `/en/auth/login` with the admin credentials above
2. Go to **Admin → Settings** and configure:
   - Library name and default language
   - Loan duration and max loans per member
   - Whether late fines are on, and the fine rate per day
   - Reservation expiry days
   - Whether members may register or renew loans online (both off by default)
3. Go to **Admin → Circulation Rules** if loan limits or fine rates differ by member type, material or branch, and **Admin → Calendar** to enter opening hours and closed days
4. Go to **Admin → Notifications** to enable email/Telegram reminders
5. If you use the bookstore, turn it on in **Admin → Settings** and set the bank details, delivery and tax, and how many hours an order may stay unpaid (24 by default, `0` = never cancel)
6. Go to **Admin → Taxonomy** to add your own categories, publishers, and shelf locations

---

## 6. Telegram Bot Setup

### Step 1 — Create the bot

1. Open Telegram, search for **@BotFather**
2. Send `/newbot`
3. Enter a display name (e.g. `PVD Library`)
4. Enter a username ending in `_bot` (e.g. `pvdlibrary_bot`)
5. Copy the **bot token** you receive

### Step 2 — Add to `.env`

```env
TELEGRAM_BOT_TOKEN=7123456789:AAF...
TELEGRAM_BOT_USERNAME=pvdlibrary_bot
```

Generate a webhook secret (PowerShell):

```powershell
-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
```

```env
TELEGRAM_WEBHOOK_SECRET=paste-output-here
```

### Step 3 — Register the webhook

After deploying (or using ngrok locally):

```powershell
$TOKEN  = "7123456789:AAF..."
$URL    = "https://yourdomain.com/api/telegram/webhook"
$SECRET = "your-webhook-secret"

Invoke-RestMethod -Uri "https://api.telegram.org/bot$TOKEN/setWebhook" `
  -Method POST `
  -Body @{ url = $URL; secret_token = $SECRET }
```

Verify:

```powershell
Invoke-RestMethod -Uri "https://api.telegram.org/bot$TOKEN/getWebhookInfo"
```

### Step 4 — Enable in Admin panel

**Admin → Notifications → Configuration** → turn on **Telegram Notifications**

### Step 5 — Test locally with ngrok

```bash
# Install ngrok from https://ngrok.com, then:
ngrok http 3000
```

Use the `https://xxxx.ngrok.io` URL as your webhook URL in Step 3.

### How members link their account

1. Member goes to **My Account** → **Connect Telegram**
2. Clicks **Link Telegram account** → gets a QR code and a 6-digit code, valid for 30 minutes
3. Scans the QR code, or opens the bot (`@pvdlibrary_bot`) and sends the code
4. Bot confirms the link — they will now receive automatic notifications

### Bot commands and language

| Command | What it does |
|---------|--------------|
| `/myloans` | Current loans and due dates |
| `/myorders` | Latest bookstore orders |
| `/status` | Membership, loans and unpaid fines |
| `/language` | Choose the language of the bot's messages |
| `/help` | List the commands |

Members get messages in the website language they used when linking or when placing an order, until they pick another with `/language`. The choice is kept in the activity log, so clearing the log puts everyone back to English until they choose again. Members who linked before this feature existed also start in English. Staff alerts are always in English.

---

## 7. Scheduled Reminders

Due-soon, overdue, reservation-ready and membership-expiry messages are sent when `/api/cron/notifications` is called. The app does not call it by itself, so schedule it once a day.

Set `CRON_SECRET` in `.env`, restart the app, then add a crontab entry on the server (8:00 every day):

```bash
0 8 * * * curl -fsS -H "Authorization: Bearer YOUR_CRON_SECRET" http://localhost:3000/api/cron/notifications
```

An admin can also run it by hand from **Admin → Notifications**.

Overdue reminders count days and fines exactly as a return would, so none is sent until the library has been open for a day after the due date. Members with Telegram get the message there; if that fails, it goes by email. Membership-expiry reminders go by Telegram only.

Unpaid bookstore orders need no scheduler: the running app checks them every 5 minutes.

---

## 8. Database Utilities

```bash
npm run db:studio       # Open Prisma Studio (visual DB browser)
npm run db:backup       # Back up to backups/<timestamp>/ (JSON, plus SQL if pg_dump is installed)
npm run db:restore -- backups/<timestamp>   # Restore — OVERWRITES the current database
npm run db:cleanup      # Mark overdue loans, create missing late fines, expire reservations and memberships
npm run db:cleanup -- --dry-run             # Show what cleanup would change
npm run db:health       # Check database integrity
npm run db:export       # Export data to CSV/Excel
```

---

## 9. Troubleshooting

| Problem | Fix |
|---------|-----|
| `relation does not exist` | Run `npm run db:push` |
| `connect ECONNREFUSED` | Start PostgreSQL |
| `NEXTAUTH_SECRET not set` | Add secret to `.env` |
| Telegram: "Couldn't load your Telegram status" | Check server logs — likely DB or auth issue |
| Telegram: bot says the code doesn't work | Codes last 30 minutes and work once — get a new one from **My Account** |
| Telegram: bot never answers | Check `getWebhookInfo` (Section 6) and that `secret_token` matches `TELEGRAM_WEBHOOK_SECRET` |
| Telegram messages are in the wrong language | The member sends `/language` to the bot |
| Orders are cancelled by themselves | They were unpaid too long — change the hours in **Settings**, or set `0` |
| No late fines are charged | Turn on fines in **Settings** and check the rate in the matching **Circulation Rule** (0 = no fine) |
| No reminders are sent | Schedule `/api/cron/notifications` (Section 7) and check **Admin → Notifications** |
| Members see "Ask at the desk to renew" | Online renewal is off — turn it on in **Settings → Online renewal** |
| Google login fails | Check redirect URI matches exactly in Google Console |
| Email not sending | Use Gmail App Password, not your regular password |

# SkillSphere

An adaptive online test platform for school students (Class 1–12, CBSE / ICSE / State boards) and entrance-exam aspirants (NEET, JEE Main, JEE Advanced, BITSAT and more). Students take timed tests, get instant results with solutions, and track a skill score; a super admin runs the catalog, question bank, test rules, packages and payments from one panel.

## Features

**Students**
- Topic tests, full mock tests, exam-pattern papers and practice papers (Set 1–10) per subject
- Adaptive difficulty: the easy / medium / hard mix follows how students perform
- Server-timed tests with autosave; answers made offline sync when the connection returns
- Full-screen screen lock with warnings before auto-submit (configurable per course)
- Results with topic-wise analysis, a skill score (0–1000), mistakes revision and a leaderboard
- Free tests, then course packages (Basic / Intermediate / Advance) paid online (Razorpay) or approved by the admin
- English and Hindi interface; Hindi-medium questions where available
- Weekly progress email and an optional weekly report for parents

**Super admin**
- Catalog: classes, boards, entrance exams, subjects and topics, each switched Active / Inactive in one click
- Question bank with CSV bulk import, images and Hindi text; reported-question queue
- Test settings: questions, time, marking, mock test, screen lock and warnings, globally and per course
- Packages, coupons, subscriptions, refunds and revenue
- Students, results, activity, audit log, Contact us messages and contact details

## Tech stack

| Part | Stack |
|---|---|
| Backend (`backend/`) | Laravel 13, PHP 8.3+, Sanctum (token auth), queue + scheduler |
| Frontend (`frontend/`) | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 3, Framer Motion |
| Database | MySQL (local, via XAMPP) or PostgreSQL |
| Email | Any SMTP server (OTP, results, digests) |

## Repository layout

```
backend/    Laravel API (/api/v1), jobs, migrations, seeders, tests
frontend/   Next.js website, student portal and admin panel (both at /dashboard, by role)
apis/       API reference (Markdown)
docs/       Project documents
deploy/     Build for shared hosting without Node.js (see deploy/README.md)
start.bat   Starts every local service on Windows (XAMPP)
```

## Local setup

### Requirements
- PHP 8.3+ with Composer
- Node.js 20+ with npm
- MySQL 8 (XAMPP works) or PostgreSQL

### 1. Backend

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
```

Edit `backend/.env`: database connection (`DB_*`), mail (`MAIL_*`), `APP_URL=http://localhost:8010` and `FRONTEND_URLS=http://localhost:3000`. For a simple local setup use `QUEUE_CONNECTION=database`. To create the super admin account while seeding, also set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (and optionally `ADMIN_NAME`).

```bash
php artisan migrate --seed     # tables + catalog, questions, plans (and the super admin, if ADMIN_* is set)
php artisan serve --port=8010
php artisan queue:work          # second terminal: emails, auto-submit, analytics
php artisan schedule:work       # third terminal: safety-net auto-submit and clean-ups
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
```

In `frontend/.env.local` set:

```
NEXT_PUBLIC_API_URL=http://localhost:8010/api/v1
NEXT_PUBLIC_DEMO_MODE=false
```

(`NEXT_PUBLIC_DEMO_MODE=true` runs the site on in-browser sample data, with no backend.)

```bash
npm run dev                     # http://localhost:3000
```

### Windows shortcut

With XAMPP installed at `C:\xampp`, double-click `start.bat`. It starts MySQL, the API (8010), the queue worker, the scheduler, the website (3000) and phpMyAdmin (8080), each in its own window.

## Useful settings (`backend/.env`)

| Key | Default | Meaning |
|---|---|---|
| `TEST_TOTAL_QUESTIONS` / `TEST_DURATION_MINUTES` | 50 / 60 | Default topic test (the admin can change it) |
| `TEST_GRACE_SECONDS` | 5 | Answers accepted this long after time is up |
| `TEST_OFFLINE_WINDOW_MINUTES` | 15 | How long an offline device may still sync answers after time is up |
| `TEST_SCREEN_LOCK` / `TEST_MAX_WARNINGS` | true / 3 | Default screen lock and warnings (the admin can change both) |
| `DEFAULT_FREE_TESTS` | 5 | Free tests per student (for any class or exam) |

Verification and password-reset codes are sent only by email, so mail (`MAIL_*`) must work before students can sign up.

Admin-made changes are stored in the `platform_settings` table and override these defaults.

## Tests

```bash
cd backend && php artisan test
cd frontend && npx tsc --noEmit
```

## Deploying an update

Shared hosting (Apache + PHP, no Node.js): run `deploy/make-build.ps1` and follow [deploy/README.md](deploy/README.md).
On a server with Node.js:

1. `composer install --no-dev` and `php artisan migrate --force` in `backend/`
2. `npm ci && npm run build` in `frontend/`
3. Restart the queue worker (`php artisan queue:restart`) so it runs the new code
4. Back up the database before migrating: some migrations change or remove data

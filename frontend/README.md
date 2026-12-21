# SkillSphere — frontend

Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 3 · Framer Motion 12 · Lucide.

## Run

```bash
npm install
# add your own .env.local here (environment files are not in this repository)
npm run dev          # http://localhost:3000
npm run typecheck    # tsc --noEmit
npm run build
```

## Demo mode vs real API

| `NEXT_PUBLIC_DEMO_MODE` | Behaviour |
|---|---|
| `true` (default) | `services/demo/*` implements the API contract **in the browser** with sample data in `localStorage`. Nothing is sent to a server. Pages show a "Demo mode" badge. |
| `false` | Calls the Laravel API at `NEXT_PUBLIC_API_URL` (see `../apis`). |

Demo accounts (demo mode only):

- `student@demo.skillsphere.app` / `Demo@1234` — has nine past tests
- `admin@demo.skillsphere.app` / `Admin@1234`

Sign up with any email to see the first-time experience. In demo mode the OTP is shown on screen because no email is sent. **Settings → Reset demo data** clears everything.

## Structure

```
app/                 routes
  page.tsx           landing
  signin/ signup/ verify-email/ onboarding/
  dashboard/         overview, tests (My Tests), performance, settings
  test/start/        category cards + configuration wizard + summary
  test/[attemptId]/  distraction-free exam (no app shell)
  results/[attemptId]/ (+ /analysis)
  skill-score/ profile/
  admin/             analytics, students, catalog, questions, import, results, adaptive, skill-config
components/          common · landing · auth · dashboard · test · results · charts · admin
contexts/            AuthContext, ToastContext
hooks/               useExamSession (autosave/restore), useCountdown (server-clock timer), useAsync, …
services/            http.ts + one module per API area; demo/ = demo adapter only
types/               API contracts shared by services and UI
utils/               formatting, validation, rbac, csv, storage
```

## Exam engine notes

- `hooks/useExamSession.ts` keeps an answer queue, one entry per question, so the latest state wins. The queue is mirrored to `localStorage` and retried with backoff. It survives refreshes and offline periods.
- `hooks/useCountdown.ts` counts down to the **server's** `expiresAt`, corrected for clock skew via `serverNow`. The backend enforces the deadline independently.
- Keyboard shortcuts during a test: A–D (or 1–4) to select, ← → to move, M to mark for review.

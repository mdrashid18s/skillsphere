# SkillSphere – Classes and Entrance sub-domains

One project, three addresses, one Laravel API, one MySQL database:

| Site | Local address | What it shows |
|---|---|---|
| Main site (entry point) | http://localhost:3000 | Home page with both courses. "School classes" and "Entrance exams" open the two sites below. |
| Classes | http://class.skillsphere.test:3000 | School classes only: class catalog, class tests, the student's class dashboard. |
| Entrance | http://entrance.skillsphere.test:3000 | Entrance exams only: exam catalog, exam tests, the student's exam dashboard. |
| API (unchanged) | http://localhost:8010/api/v1 | Used by all three. |

> The project is **Next.js 15**, not React + Vite, so the website runs on port **3000** (`next dev`),
> not 5173. The API runs on **8010** under `/api/v1` (started by `start.bat`). The steps below use the
> real ports. There is no Vite config. Next.js's own config (`frontend/next.config.ts`) and
> `frontend/middleware.ts` do the same job.

---

## 1. Windows hosts file (one time, needs Administrator)

Add the two names so they point to this computer.

1. Start → type **PowerShell** → right-click → **Run as administrator**.
2. Run:

```powershell
$hosts = "$env:WINDIR\System32\drivers\etc\hosts"
Copy-Item $hosts "$hosts.backup-skillsphere" -Force
$lines = "127.0.0.1 class.skillsphere.test", "127.0.0.1 entrance.skillsphere.test"
$have = Get-Content $hosts
$lines | Where-Object { $have -notcontains $_ } | Add-Content -Path $hosts -Encoding ascii
ipconfig /flushdns
```

3. Check: `ping class.skillsphere.test` should answer from `127.0.0.1`.

To undo: delete the two lines (or restore `hosts.backup-skillsphere`).

`.test` is reserved for local use, so these names never reach the internet.

---

## 2. Website configuration (frontend)

`frontend/.env.local`:

```env
NEXT_PUBLIC_CLASS_ORIGIN=http://class.skillsphere.test:3000
NEXT_PUBLIC_ENTRANCE_ORIGIN=http://entrance.skillsphere.test:3000
```

- With both lines set, the section sites are on. With them removed or commented out, everything works
  as one site at localhost, exactly as before.
- `next.config.ts` → `allowedDevOrigins` is built from these two values, so the development server
  serves its scripts and live reload to the two names.
- The dev server already answers on every host name, so no `--hostname` flag is needed.

## 3. API configuration (backend)

`backend/.env`:

```env
# CORS: every website address that calls the API
FRONTEND_URLS=http://localhost:3000,http://class.skillsphere.test:3000,http://entrance.skillsphere.test:3000

# Optional. Which host names are the Classes / Entrance sites. These are the defaults.
# SECTION_CLASS_HOSTS=class.skillsphere.test
# SECTION_ENTRANCE_HOSTS=entrance.skillsphere.test
# SECTION_HANDOFF_TTL=120
```

- `config/cors.php` already reads `FRONTEND_URLS`. It allows any request header, and does not use
  credentials, because sign-in is by token.
- `config/sections.php` (new) holds the host names and the handoff code lifetime.

### Sanctum

The website signs in with **Sanctum personal access tokens** (`Authorization: Bearer …`), not
Sanctum's cookie / CSRF mode. So:

- `SANCTUM_STATEFUL_DOMAINS`, `SESSION_DOMAIN` and `/sanctum/csrf-cookie` are **not used** and need no
  change.
- Each site keeps its own token in its own browser storage. Browser storage is per address, so
  signing in on one site does not sign you in on another by itself. The **handoff** (below) carries
  a signed-in user across, safely.

---

## 4. How it works

### Which site a request is from
The API reads the browser's `Origin` header (`App\Support\Section`). Page scripts cannot change this
header. The website sends nothing extra.

- **Classes site:** a student's own pages use only their **class**. This covers the dashboard,
  performance, my tests, leaderboard, PYQ, the course switch and starting a test.
- **Entrance site:** the same pages use only their **entrance exam**.
- **Main site:** unchanged. It uses the course chosen in My Profile.

Staff looking at a student, queued jobs and the console are never affected.

### Pages of the other section
`frontend/middleware.ts` sends the following pages to their own site, from the main site or from the
other section site:

- class pages (`/classes…`, a class test start) → Classes site;
- entrance pages (`/tests/entrance…`, an exam test start) → Entrance site.

Shared pages stay where they are: home, sign-in, profile, account, settings, plan, messages, and the
admin panel.

The API enforces the same rule. Starting a test of the other kind on a section site is refused with
`403 other_section` (`StartAttemptRequest`, `PublishedTestController@start`).

### Registration
- **Sign up on the Classes site:** the new profile is marked as a class student
  (`profiles.active_track = class`). Onboarding shows only "School curriculum" and asks for the class.
- **Sign up on the Entrance site:** the profile is marked `exam`. Onboarding shows only "Entrance exam"
  and asks for the exam.
- **Sign up on the main site:** onboarding offers both. After it, the student moves to the site of
  what they chose.
- It is always **one account** (same `users` row). A class student who opens the Entrance site later
  is asked to pick an exam, which is added to the same profile. No second account is made.

Password reset, email verification and two-step sign-in are unchanged and work on every site.

### Sign-in and the handoff (moving between sites signed in)
- **Sign in on a section site:** you stay on that site.
- **Sign in on the main site:** your student pages open on your own site. That is the site you signed
  up on or last switched to (`active_track`); if neither is set, the site of the class or exam in your
  profile.
- Any link to a page of the other site (home page card, menu, footer, or a typed address) while signed in
  works like this, with one click:
  1. `middleware.ts` sends it to `/handoff/open?next=/tests/entrance` on the same site, which shows
     "Opening Entrance…". It knows someone is signed in from the `ss_in` cookie. The cookie is only a
     hint and grants nothing.
  2. That page asks the API for a one-time code (`POST /auth/handoff`).
  3. It opens `https://<site>/handoff#code=…&next=/tests/entrance`.
  4. The new site trades the code for its own sign-in (`POST /auth/handoff/redeem`) and opens the page
     that was clicked.

  Signed out, the link simply redirects to the other site.

The handoff code is protected as follows:
- 64 random characters;
- only its hash is stored;
- it works **once**, for **one site** (checked by `Origin`), for **2 minutes**;
- it is placed after `#`, which browsers never send to a server;
- it is removed from the address straight away.

No password or token is ever placed in a URL.

**Signing out** signs out of the site you are on. Each site has its own sign-in.

---

## 5. Commands

Start everything as usual (MySQL, API on 8010, queue, scheduler, website on 3000):

```bat
start.bat
```

Or by hand:

```bat
cd backend
php artisan migrate        :: nothing new for the sub-domains; safe to run
php -S 127.0.0.1:8010 -t public vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php

cd ..\frontend
npm run dev                :: http://localhost:3000 (and the two sub-domains)
```

After editing `backend/.env`, **close the "SkillSphere API" window and run `start.bat` again**. The
running PHP server may keep the old values. Never run `php artisan config:cache` on this computer.
Next.js picks up `.env.local` changes by itself.

Tests:

```bat
cd backend && php artisan test --compact
cd frontend && npx tsc --noEmit
```

---

## 6. Testing locally

1. Open http://localhost:3000.
   - Under "What are you preparing for?" both cards show.
2. Click **School classes**.
   - The address becomes http://class.skillsphere.test:3000/classes (the class tests).
   - If you were signed in on the main site, you are signed in here too.
3. Open http://class.skillsphere.test:3000/dashboard.
   - It shows the class course.
4. Open http://class.skillsphere.test:3000/tests/entrance.
   - You land on http://entrance.skillsphere.test:3000/tests/entrance.
5. Go back to localhost and click **Entrance exams**.
   - On http://entrance.skillsphere.test:3000/dashboard the exam course shows.
6. Sign up on the Entrance site with a new email.
   - Onboarding asks only for an exam.
   - After it you land on the Entrance dashboard.
7. While signed in on localhost, open http://localhost:3000/dashboard as a student.
   - It moves to your own site's dashboard.
8. Admin: http://localhost:3000/dashboard works as before on any of the three addresses.

---

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| `class.skillsphere.test` "can't be reached" | The hosts file lines are missing, or the DNS cache is stale. Redo step 1 and run `ipconfig /flushdns`. Some VPNs or "secure DNS" settings ignore the hosts file; turn them off for local work. |
| Pages load but every API call fails (CORS error in the console) | The address is missing from `FRONTEND_URLS` in `backend/.env`, or the API window still has the old value. Restart it (step 5). |
| Blank page or no live reload on a sub-domain | `.env.local` lacks the two origins, so they are not in `allowedDevOrigins`. Add them and restart `npm run dev`. |
| Clicking a card on localhost goes to an unreachable address | The section sites are on but the hosts file isn't set up. Do step 1, or comment out the two `NEXT_PUBLIC_*_ORIGIN` lines to go back to one site. |
| "Link expired" after clicking a card | The one-time code was older than 2 minutes or already used. Click again, or sign in on that site. |
| Signed in on one site but not another | Expected: each address has its own sign-in. Use the main site's cards, or sign in there. |
| After editing `middleware.ts`, links still behave the old way | The development server can keep the old middleware. Close the "SkillSphere Website" window and run `npm run dev` again. |
| A student sees the other course on a section site | The API did not get the `Origin` header for that site. Check that `SECTION_CLASS_HOSTS` / `SECTION_ENTRANCE_HOSTS` match the address you use. |

---

## 8. Production

1. **DNS.** Point three names to the server:
   - the main domain (e.g. `skillsphere.in`);
   - `class.skillsphere.in`;
   - `entrance.skillsphere.in`.

   Point them at the same Next.js app (one build, one process). Give the API its own name, e.g.
   `api.skillsphere.in`.
2. **HTTPS** for all four. Use one certificate covering `skillsphere.in`, `*.skillsphere.in` and
   `api.skillsphere.in`.
3. **Website build settings** (`frontend/.env.production` or the host's environment):

   ```env
   NEXT_PUBLIC_API_URL=https://api.skillsphere.in/api/v1
   NEXT_PUBLIC_SITE_URL=https://skillsphere.in
   NEXT_PUBLIC_CLASS_ORIGIN=https://class.skillsphere.in
   NEXT_PUBLIC_ENTRANCE_ORIGIN=https://entrance.skillsphere.in
   ```

   `NEXT_PUBLIC_*` values are fixed at build time, so rebuild (`npm run build`) after changing them.
4. **API** `.env`:

   ```env
   FRONTEND_URLS=https://skillsphere.in,https://class.skillsphere.in,https://entrance.skillsphere.in
   SECTION_CLASS_HOSTS=class.skillsphere.in
   SECTION_ENTRANCE_HOSTS=entrance.skillsphere.in
   ```

   Then run `php artisan config:cache` (on the server only).
5. **Reverse proxy** (nginx or Apache): send all three website names to the Next.js process, and keep
   the `Host` header (`proxy_set_header Host $host;`). `middleware.ts` uses it to tell the sites apart.
6. **Cache.** The handoff codes live in Laravel's cache. Use a shared store (database or Redis) when
   more than one API server runs.
7. **Search engines.** Canonical links still point to `NEXT_PUBLIC_SITE_URL`. Point them to the
   section sites later if those should be indexed separately.

---

## 9. Files

The section logic lives in:

- `backend/app/Support/Section.php`
- `backend/config/sections.php`
- `backend/app/Http/Controllers/Auth/SectionHandoffController.php`
- `frontend/utils/sectionSites.ts`
- `frontend/utils/section.ts`
- `frontend/services/handoff.service.ts`
- `frontend/app/handoff/`
- `frontend/middleware.ts`

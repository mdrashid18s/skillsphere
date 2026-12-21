# SkillSphere on shared hosting

`deploy/make-build.ps1` builds everything into `build/` for a host with Apache + PHP 8.4 + MySQL and no
Node.js (Hostinger and the like). Addresses come from `deploy/hosting.env` (copy `hosting.env.example`;
it holds no passwords and is not in git). The live database login goes in `deploy/server.env`
(`DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`; not in git); the mail password and Razorpay keys are taken from
`backend/.env`.

```powershell
.\deploy\make-build.ps1            # full build (the local API and MySQL must be running)
.\deploy\make-build.ps1 -DryRun    # only show the addresses
.\deploy\make-build.ps1 -SkipDatabase   # code only, no database.zip
```

## What is in build/

| File | Goes to | What it is |
| --- | --- | --- |
| `frontend.zip` | `public_html<ROOT>/frontend/` | Website + student portal (static files) |
| `backend.zip` | `public_html<ROOT>/backend/` | Admin panel (static files), shown to staff at `<ROOT>/dashboard/` |
| `api.zip` | `public_html<ROOT>/api/` | Laravel API: the folder is the web root, the app is in `./laravel` |
| `<root>/.htaccess` | `public_html<ROOT>/.htaccess` | The one global file: picks the folder that answers |
| `database.zip` | phpMyAdmin > Import | `database.sql`: all tables + content + staff accounts |
| `api-env-new.txt` | already in `api.zip` as `laravel/.env` | Production settings, with real passwords: never share it |

Each of `frontend`, `backend`, `api` (and `api/laravel`, `api/storage`) has its own `.htaccess` inside its zip.

## How the addresses work

- `<ROOT>/...` comes from `frontend/` (the global `.htaccess` rewrites to it; the address bar keeps `<ROOT>/...`).
- `<ROOT>/dashboard/...` is the student portal, or the admin panel from `backend/` for staff: the sign-in
  sets the cookie `ss_area=admin` and the global `.htaccess` reads it (what `middleware.ts` does on Node).
  The API checks every request's role itself, so the cookie only picks screens.
- Pages with an id in the address (`/results/<id>/`, `/dashboard/tests/<id>/`) are built once with `_` as the id;
  the folder's `.htaccess` serves that copy and the page reads the id from the address (`hooks/useRouteParams.ts`).
  A new `[param]` folder needs a layout with `routeStaticParams`, a line in `useRouteParams.ts` and a rule in
  `make-build.ps1`.
- Class and exam pages (`/classes/<class>/`, `/tests/entrance/<exam>/`) are built from the catalog: a class or
  exam added later needs a new build.

## First upload

1. hPanel > Databases: create a database + user. phpMyAdmin > Import `database.zip`.
2. File Manager, in `public_html<ROOT>/`: upload and extract `frontend.zip` into `frontend/`, `backend.zip`
   into `backend/`, `api.zip` into `api/`; upload the global `.htaccess`.
3. `api.zip` brings `laravel/.env` when `deploy/server.env` is complete. If it is not, the zip has no `.env`:
   save `api-env-new.txt` as `api/laravel/.env` and fill in the database login.
4. PHP version 8.4 for the domain.
5. Cron job, every minute (timed auto-submit of tests, emails, reminders, payment sync):
   `/usr/bin/php /home/<user>/public_html<ROOT>/api/laravel/artisan schedule:run`
6. With SSH: `cd public_html<ROOT>/api/laravel && php artisan config:cache` (faster, and needed on a threaded
   Apache such as XAMPP on Windows, which otherwise loses .env values now and then). Run it again after every
   `.env` change.
7. Open `<ROOT>/` and sign in with a staff account from the database.

## Updating

Run the build again and replace the folders from the new zips. `api.zip` replaces `api/laravel/.env`, so
`deploy/server.env` must match the live database. Keep `api/storage/` (uploaded pictures) on the server. Database changes: run the new migrations
(`php artisan migrate --force` over SSH) instead of importing `database.zip` again.

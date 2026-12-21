# Builds SkillSphere for shared hosting (Hostinger-like: Apache + PHP + MySQL, no Node) into <repo>\build:
#   frontend.zip   the website: public pages + student portal          -> public_html<ROOT>/frontend
#   backend.zip    the admin panel (staff), shown at <ROOT>/dashboard/  -> public_html<ROOT>/backend
#   api.zip        the Laravel API (web root + ./laravel)               -> public_html<ROOT>/api
#   <root>\.htaccess   the one global .htaccess                         -> public_html<ROOT>/.htaccess
#   database.zip   database.sql: every table + content (classes, tests, questions, plans) and staff accounts
#   api-env-new.txt    production .env, also packed in api.zip as laravel/.env (database login from deploy\server.env)
# Every address comes from deploy\hosting.env (copy hosting.env.example). Usage:  .\deploy\make-build.ps1
param(
    [string]$Settings = (Join-Path $PSScriptRoot 'hosting.env'),
    [string]$Out      = '',    # empty = <repo>\build
    [switch]$NewAppKey,        # a new APP_KEY in api-env-new.txt (default: this computer's, so encrypted data keeps working)
    [switch]$SkipDatabase,     # no database.zip
    [switch]$DryRun            # only show the addresses the build would use
)
$ErrorActionPreference = 'Stop'
$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

function Read-DotEnv([string]$path) {
    $h = @{}
    foreach ($line in Get-Content -LiteralPath $path) {
        if ($line -match '^\s*([A-Z0-9_]+)\s*=(.*)$') { $h[$Matches[1]] = $Matches[2].Trim().Trim('"') }
    }
    $h
}
if (-not (Test-Path -LiteralPath $Settings)) { throw "Missing $Settings - copy deploy\hosting.env.example to deploy\hosting.env and fill it in." }
$cfg = Read-DotEnv $Settings
function Setting([string]$key, [string]$fallback = $null) {
    $v = $cfg[$key]
    if ([string]::IsNullOrWhiteSpace($v)) { if ($null -ne $fallback) { return $fallback }; throw "Set $key in $Settings" }
    $v
}

$SiteOrigin = (Setting 'SITE_ORIGIN').TrimEnd('/')
$RootPath   = '/' + (Setting 'ROOT_PATH').Trim('/')
if ($RootPath -eq '/') { throw 'ROOT_PATH must be a folder, e.g. /skillsphere' }
$adminDir   = (Setting 'ADMIN_FOLDER' 'backend').Trim('/')
$apiDir     = (Setting 'API_FOLDER' 'api').Trim('/')
$BuildApi   = Setting 'BUILD_API_URL' 'http://127.0.0.1:8010/api/v1'
$corsExtra  = Setting 'CORS_ALLOWED_ORIGINS' ''
$Composer   = Setting 'COMPOSER_BIN' 'composer'
$MysqlBin   = Setting 'MYSQL_BIN'
$Scratch    = Join-Path ([IO.Path]::GetTempPath()) 'skillsphere-build-frontend'

$out = if ($Out) { $Out } else { Join-Path $Repo 'build' }
$siteUrl = "$SiteOrigin$RootPath"; $apiUrl = "$siteUrl/$apiDir"; $apiV1 = "$apiUrl/api/v1"
$rootDir = $RootPath.Trim('/')
$origins = @($SiteOrigin) + @($corsExtra -split ',' | ForEach-Object { $_.Trim().TrimEnd('/') } | Where-Object { $_ }) | Select-Object -Unique
Write-Host "Website $siteUrl/ | admin $siteUrl/dashboard/ (staff) | API $apiV1"
if ($DryRun) {
    Write-Host "Folders: public_html$RootPath/frontend, /$adminDir, /$apiDir | CORS: $($origins -join ',') | build reads $BuildApi"
    return
}

function Invoke-Checked([string]$what, [scriptblock]$cmd) { & $cmd; if ($LASTEXITCODE -ne 0) { throw "$what failed (exit $LASTEXITCODE)" } }
function Copy-Dir([string]$from, [string]$to, [string[]]$extra = @()) {
    & robocopy $from $to /E /NFL /NDL /NJH /NJS /NP @extra | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy $from failed ($LASTEXITCODE)" }
    $global:LASTEXITCODE = 0
}
function Write-Utf8([string]$path, [string]$text) {
    $dir = Split-Path $path -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
    [IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), (New-Object Text.UTF8Encoding($false)))
}
# Templates use __BASE__ (e.g. /skillsphere), __SITE__ (https://example.com/skillsphere), __ADMIN__ and __API__.
function Fill([string]$text) { $text.Replace('__BASE__', $RootPath).Replace('__SITE__', $siteUrl).Replace('__ADMIN__', $adminDir).Replace('__API__', $apiDir) }

# The build reads the class and exam pages from the local API: stop early when it is not running.
try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 "$BuildApi/public/catalog" | Out-Null }
catch { throw "The local API does not answer at $BuildApi (start it first, e.g. start.bat): $($_.Exception.Message)" }

if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force $out | Out-Null

# ---------------- 1. Website and admin panel: the same Next.js code, exported twice.
# Built in a copy, so the development server's .next folder is never touched.
$src = Join-Path $Repo 'frontend'
Write-Host "== Copying the frontend to $Scratch"
& robocopy $src $Scratch /MIR /XD "$src\.next" "$src\.next-prod" "$src\.next-check" "$src\out" "$Scratch\.next" "$Scratch\out" /XF tsconfig.tsbuildinfo .env.local .env.development.local .env.production.local /NFL /NDL /NJH /NJS /NP /MT:16 | Out-Null
if ($LASTEXITCODE -ge 8) { throw "copy frontend failed ($LASTEXITCODE)" }
$global:LASTEXITCODE = 0

# app\ as in the repo, minus middleware.ts (a static site has none: the .htaccess files do its job).
function Reset-ScratchApp {
    $app = Join-Path $Scratch 'app'
    if (Test-Path $app) { Remove-Item -Recurse -Force $app }
    Copy-Dir (Join-Path $src 'app') $app
    Remove-Item (Join-Path $Scratch 'middleware.ts') -Force -ErrorAction SilentlyContinue
    $app
}

function Invoke-NextBuild([string]$dest) {
    Remove-Item -Recurse -Force (Join-Path $Scratch '.next'), (Join-Path $Scratch 'out') -ErrorAction SilentlyContinue
    $vars = @{ STATIC_EXPORT = '1'; NEXT_PUBLIC_BASE_PATH = $RootPath; NEXT_PUBLIC_API_URL = $apiV1; NEXT_PUBLIC_SITE_URL = $siteUrl
               NEXT_PUBLIC_DEMO_MODE = 'false'; BUILD_API_URL = $BuildApi; NEXT_TELEMETRY_DISABLED = '1' }
    # One single site: the Classes / Entrance sub-domains are not used on shared hosting.
    $off = 'NEXT_PUBLIC_CLASS_ORIGIN', 'NEXT_PUBLIC_ENTRANCE_ORIGIN', 'NEXT_DIST_DIR'
    $saved = @{}; foreach ($k in $off) { $saved[$k] = [Environment]::GetEnvironmentVariable($k); Remove-Item "Env:$k" -ErrorAction SilentlyContinue }
    try {
        foreach ($k in $vars.Keys) { Set-Item "Env:$k" $vars[$k] }
        Push-Location $Scratch
        try { Invoke-Checked 'next build' { cmd /c 'npx next build 2>&1' } } finally { Pop-Location }
    }
    finally {
        foreach ($k in $vars.Keys) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue }
        foreach ($k in $off) { if ($saved[$k]) { Set-Item "Env:$k" $saved[$k] } }
    }
    Copy-Dir (Join-Path $Scratch 'out') $dest
    # Next.js on Windows writes the page-data files as folders (__next.!KHBhbmVsKQ\tests\__PAGE__.txt) while the
    # browser asks for one flat name (__next.!KHBhbmVsKQ.tests.__PAGE__.txt), as a Linux build would write. Flatten them.
    $segDirs = @(Get-ChildItem -LiteralPath $dest -Recurse -Directory -Force | Where-Object { $_.Name -like '__next.*' } | Sort-Object { $_.FullName.Length } -Descending)
    foreach ($dir in $segDirs) {
        foreach ($file in @(Get-ChildItem -LiteralPath $dir.FullName -Recurse -File -Force)) {
            $rel = $file.FullName.Substring($dir.FullName.Length + 1).Replace('\', '.')
            Move-Item -LiteralPath $file.FullName -Destination (Join-Path $dir.Parent.FullName ($dir.Name + '.' + $rel))
        }
        Remove-Item -LiteralPath $dir.FullName -Recurse -Force
    }
}

$headers = @'
<IfModule mod_headers.c>
  Header always set X-Frame-Options "DENY"
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.razorpay.com\" \"https://api.razorpay.com\")"
  Header always set Cross-Origin-Opener-Policy "same-origin-allow-popups"
__ROBOTS__
  # Next.js fingerprints everything in /_next/static, so it can be cached for a year.
  <If "%{REQUEST_URI} =~ m#/_next/static/#">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </If>
  <FilesMatch "\.(html|txt)$">
    Header set Cache-Control "no-cache, must-revalidate"
  </FilesMatch>
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/plain text/css application/javascript application/json application/manifest+json image/svg+xml text/xml
</IfModule>
'@

# ---- 1a. frontend = the website: public pages + student portal (no admin screens)
Write-Host "== Building frontend (website + student portal)"
$app = Reset-ScratchApp
Remove-Item -Recurse -Force (Join-Path $app 'super-admin')
$fe = Join-Path $out 'frontend'
Invoke-NextBuild $fe

$feRobots = @'
  # Account pages never belong in search results.
  <If "%{REQUEST_URI} =~ m#^__BASE__/(dashboard|signin|signup|forgot-password|verify-email|profile|cart|receipt|results|test|onboarding|subscription|streak|messages|notes|badges|handoff|thank-you)(/|$)#">
    Header always set X-Robots-Tag "noindex, nofollow"
  </If>
'@
Write-Utf8 (Join-Path $fe '.htaccess') ((Fill @'
# SkillSphere website (public pages + student portal): static files, shown at __SITE__/
# public_html__BASE__/.htaccess sends every address here, except the admin panel (./__ADMIN__) and the API (./__API__).
Options -Indexes
DirectoryIndex index.html

ErrorDocument 404 __BASE__/404.html

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase __BASE__/frontend/

  # This folder is shown at __BASE__/ itself (someone typed .../frontend/...).
  RewriteCond %{THE_REQUEST} \s__BASE__/frontend[/?\s]
  RewriteRule ^(.*)$ __BASE__/$1 [R=301,L]

  # Old addresses.
  RewriteRule ^skill-score/?$ __BASE__/dashboard/performance/?view=skill [R=301,L]
  RewriteRule ^mistakes/?$ __BASE__/dashboard/performance/?view=detailed [R=301,L]
  RewriteRule ^sitemap/?$ __BASE__/site-map/ [R=301,L]
  RewriteRule ^privacy-policy/?$ __BASE__/privacy/ [R=301,L]
  RewriteRule ^terms-of-use/?$ __BASE__/terms/ [R=301,L]
  # Class pages moved from /tests/class... to /classes... (only typed or linked addresses; the rewrite below never comes back here).
  RewriteCond %{THE_REQUEST} \s__BASE__/tests/class[/?\s]
  RewriteRule ^tests/class(?:/(.*))?$ __BASE__/classes/$1 [R=301,L]
  # Sign-in, sign-up, email check and password reset are the pop-up on the home page (?next=, ?ref=... go along).
  RewriteRule ^signin/?$ __BASE__/?auth=signin [R=302,QSA,L]
  RewriteRule ^signup/?$ __BASE__/?auth=signup [R=302,QSA,L]
  RewriteRule ^verify-email/?$ __BASE__/?auth=verify [R=302,QSA,L]
  RewriteRule ^forgot-password/?$ __BASE__/?auth=forgot [R=302,QSA,L]

  # A page address without its trailing slash: add it (__BASE__/results/8f3a -> __BASE__/results/8f3a/).
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^([^.]*[^/.])$ __BASE__/$1/ [R=301,L]

  # /classes... shows the class pages (built at tests/class...); the address bar keeps /classes.
  RewriteRule ^classes(/.*)?$ tests/class$1 [L]

  # Pages with an id in the address are built once, with "_" as the id: __BASE__/results/8f3a.../ is
  # answered by results/_/ and the page reads 8f3a... from the address.
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^dashboard/performance/subjects/[^/]+/topics/[^/]+/(.*)$ dashboard/performance/subjects/_/topics/_/$1 [L]

  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^(dashboard/performance/subjects|receipt|results|test)/[^/]+/(.*)$ $1/_/$2 [L]
</IfModule>

'@) + (Fill $headers.Replace('__ROBOTS__', $feRobots)))

# ---- 1b. backend = the admin panel. app\super-admin becomes app\dashboard, so its pages are at /dashboard/...
# like on the Node server; public_html<ROOT>/.htaccess serves them to staff (cookie ss_area=admin).
Write-Host "== Building backend (admin panel)"
$app = Reset-ScratchApp
Remove-Item -Recurse -Force (Join-Path $app 'dashboard')
Move-Item -LiteralPath (Join-Path $app 'super-admin') -Destination (Join-Path $app 'dashboard')
Remove-Item -Recurse -Force (Join-Path $app 'dashboard\signin')   # one sign-in page for everyone: the website's
# Only the admin screens are needed (and the root layout they sit in): the rest is the website's.
$keepApp = 'dashboard', 'layout.tsx', 'providers.tsx', 'globals.css', 'not-found.tsx', 'error.tsx', 'global-error.tsx', 'manifest.ts'
Get-ChildItem -LiteralPath $app -Force | Where-Object { $keepApp -notcontains $_.Name } | Remove-Item -Recurse -Force
$be = Join-Path $out $adminDir
Invoke-NextBuild $be
Get-ChildItem -LiteralPath $be -Force | Where-Object { @('dashboard', '_next') -notcontains $_.Name } | Remove-Item -Recurse -Force
Write-Utf8 (Join-Path $be 'index.html') (Fill @'
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow">
<meta http-equiv="refresh" content="0; url=__BASE__/dashboard/"><title>SkillSphere admin</title></head>
<body><a href="__BASE__/dashboard/">Open the admin panel</a></body></html>
'@)
Write-Utf8 (Join-Path $be '.htaccess') ((Fill @'
# SkillSphere admin panel: static files, shown to staff at __SITE__/dashboard/
# (public_html__BASE__/.htaccess sends /dashboard/... here when the browser has the cookie ss_area=admin,
# which the sign-in sets for staff; every API call is still checked by the API itself).
Options -Indexes
DirectoryIndex index.html

ErrorDocument 404 __BASE__/404.html

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase __BASE__/__ADMIN__/

  # This folder is shown at __BASE__/dashboard/ (someone typed .../__ADMIN__/...).
  RewriteCond %{THE_REQUEST} \s__BASE__/__ADMIN__[/?\s]
  RewriteRule ^(?:dashboard/?)?(.*)$ __BASE__/dashboard/$1 [R=301,L]

  # A page address without its trailing slash: add it.
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^([^.]*[^/.])$ __BASE__/$1/ [R=301,L]

  # Pages with an id in the address are built once, with "_" as the id: /dashboard/tests/8f3a.../ is
  # answered by dashboard/tests/_/ and the page reads 8f3a... from the address.
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^dashboard/courses/[^/]+/[^/]+/(.*)$ dashboard/courses/_/_/$1 [L]

  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^dashboard/(questions|results/students|revenue/payments|review|students|team|test-logs|test-results|tests-taken/students|tests-taken|tests|test-preview)/[^/]+/(.*)$ dashboard/$1/_/$2 [L]
</IfModule>

'@) + (Fill $headers.Replace('__ROBOTS__', "  # The admin panel never belongs in search results.`n  Header always set X-Robots-Tag `"noindex, nofollow`"`n")))
Remove-Item -Recurse -Force (Join-Path $Scratch 'out'), (Join-Path $Scratch '.next') -ErrorAction SilentlyContinue

# ---------------- 2. API: this folder is the web root, the Laravel app lives in ./laravel
Write-Host "== Packaging api"
$api = Join-Path $out $apiDir; $lar = Join-Path $api 'laravel'
Push-Location $Repo; $tracked = @(git ls-files --cached --others --exclude-standard -- backend/); Pop-Location
foreach ($f in $tracked) {
    if (-not (Test-Path -LiteralPath (Join-Path $Repo $f))) { continue }
    $rel = $f.Substring(8)
    if ($rel -match '^(\.gitignore|\.gitattributes|\.editorconfig|\.env(\.[a-z]+)?\.example|phpunit\.xml|composer\.lock|CLAUDE\.md|AGENTS\.md|boost\.json)$' -or $rel -match '^(tests|\.ai|\.claude|\.github)/' -or $rel -match '\.md$') { continue }
    if ($rel -eq 'public/index.php' -or $rel -eq 'public/.htaccess') { continue }
    if ($rel.StartsWith('public/')) { $dest = Join-Path $api $rel.Substring(7) } else { $dest = Join-Path $lar $rel }
    $d = Split-Path $dest -Parent
    if (-not (Test-Path $d)) { New-Item -ItemType Directory -Force $d | Out-Null }
    Copy-Item -LiteralPath (Join-Path $Repo $f) -Destination $dest
}
Copy-Item -LiteralPath (Join-Path $Repo 'backend\composer.lock') -Destination $lar
Copy-Dir (Join-Path $Repo 'backend\vendor') (Join-Path $lar 'vendor')
Push-Location $lar
try { Invoke-Checked 'composer install --no-dev' { & $Composer install --no-dev --optimize-autoloader --no-interaction --no-scripts --quiet } }
finally { Pop-Location }
Remove-Item (Join-Path $lar 'composer.lock') -Force
Get-ChildItem -Recurse -File (Join-Path $lar 'vendor') -Include *.md, *.markdown, phpunit.xml*, .editorconfig, .gitattributes | Remove-Item -Force
foreach ($d in 'storage\logs', 'storage\framework\cache\data', 'storage\framework\sessions', 'storage\framework\views', 'storage\app\private', 'storage\app\public', 'bootstrap\cache') {
    $p = Join-Path $lar $d
    if (-not (Test-Path $p)) { New-Item -ItemType Directory -Force $p | Out-Null }
    if (-not (Get-ChildItem -Force $p)) { Write-Utf8 (Join-Path $p '.gitignore') "*`n!.gitignore`n" }
}
# Uploaded pictures (question images, profile photos) live in the web root's ./storage: shared hosting
# can't make the public/storage symlink. PUBLIC_STORAGE_PATH in .env points there.
Copy-Dir (Join-Path $Repo 'backend\storage\app\public') (Join-Path $api 'storage') @('/XF', '.gitignore')
Write-Utf8 (Join-Path $api 'storage\.htaccess') @'
# Uploaded pictures only: never run a script from here, never list the folder.
Options -Indexes -ExecCGI
<FilesMatch "\.(php|phtml|phar|php\d|pl|py|cgi|sh|htaccess)$">
    Require all denied
</FilesMatch>
'@

Write-Utf8 (Join-Path $api 'index.php') @'
<?php

use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Shared-hosting layout: this folder is the web root and the Laravel app lives in ./laravel,
// which the .htaccess files keep off the web.
$laravel = __DIR__.'/laravel';

// Determine if the application is in maintenance mode...
if (file_exists($maintenance = $laravel.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

// Register the Composer autoloader...
require $laravel.'/vendor/autoload.php';

// Bootstrap Laravel and handle the request...
$app = require_once $laravel.'/bootstrap/app.php';
$app->usePublicPath(__DIR__);
$app->handleRequest(Request::capture());
'@

Write-Utf8 (Join-Path $api '.htaccess') @'
# SkillSphere API (Laravel). The app itself is in ./laravel, which is never served.
<IfModule mod_rewrite.c>
    <IfModule mod_negotiation.c>
        Options -MultiViews -Indexes
    </IfModule>

    RewriteEngine On

    # The Laravel app, its .env and private files live in ./laravel: never serve them.
    RewriteRule ^laravel(/|$) - [F,L]

    # Handle Authorization Header (the sign-in token)
    RewriteCond %{HTTP:Authorization} .
    RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

    # Handle X-XSRF-Token Header
    RewriteCond %{HTTP:x-xsrf-token} .
    RewriteRule .* - [E=HTTP_X_XSRF_TOKEN:%{HTTP:X-XSRF-Token}]

    # Redirect Trailing Slashes If Not A Folder...
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteCond %{REQUEST_URI} (.+)/$
    RewriteRule ^ %1 [L,R=301]

    # Send Requests To Front Controller...
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteCond %{REQUEST_FILENAME} !-f
    RewriteRule ^ index.php [L]
</IfModule>

<IfModule mod_headers.c>
    Header always set X-Content-Type-Options "nosniff"
    Header always set X-Robots-Tag "noindex, nofollow"
</IfModule>

# Hidden files (.env, .htaccess, .git) are never served.
<FilesMatch "^\.">
    Require all denied
</FilesMatch>
'@

Write-Utf8 (Join-Path $lar '.htaccess') @'
# Nothing in this folder is meant for the web.
<IfModule mod_authz_core.c>
    Require all denied
</IfModule>
<IfModule !mod_authz_core.c>
    Deny from all
</IfModule>
'@

# ---------------- 3. api/laravel/.env: packed in api.zip (laravel/.env) and kept as api-env-new.txt.
# Mail password and Razorpay keys come from this computer's backend\.env; the live database login from
# deploy\server.env (not in git). Without a complete server.env the .env stays OUT of api.zip, so an
# upload never replaces the server's working .env with empty database lines.
$local = Read-DotEnv (Join-Path $Repo 'backend\.env')
function L([string]$k, [string]$fallback = '') { if ($local.ContainsKey($k) -and $local[$k] -ne '') { $local[$k] } else { $fallback } }
$serverEnvPath = Join-Path $PSScriptRoot 'server.env'
$server = if (Test-Path -LiteralPath $serverEnvPath) { Read-DotEnv $serverEnvPath } else { @{} }
function S([string]$k, [string]$fallback = '') { if ($server.ContainsKey($k) -and $server[$k] -ne '') { $server[$k] } else { $fallback } }
# A value in double quotes, so # $ spaces and quotes in passwords survive.
function Q([string]$v) { if ($v -eq '') { return '' }; '"' + $v.Replace('\', '\\').Replace('"', '\"') + '"' }
$dbReady = (S 'DB_DATABASE') -ne '' -and (S 'DB_USERNAME') -ne '' -and (S 'DB_PASSWORD') -ne ''
if ($NewAppKey -or -not $local['APP_KEY']) {
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $appKey = 'base64:' + [Convert]::ToBase64String($bytes)
    $keyNote = '# A new key: two-factor sign-in of the staff accounts in database.sql must be set up again.'
}
else {
    $appKey = $local['APP_KEY']
    $keyNote = "# This computer's key, so what database.sql brings along encrypted (staff two-factor sign-in) keeps working."
}
$host_ = ([Uri]$SiteOrigin).Host
Write-Utf8 (Join-Path $out 'api-env-new.txt') @"
# SkillSphere API: production settings for $apiUrl
# Lives at public_html$RootPath/$apiDir/laravel/.env (api.zip brings it when deploy\server.env is filled in).
# Secret: never share this file.

APP_NAME=SkillSphere
APP_ENV=production
$keyNote
APP_KEY=$appKey
APP_DEBUG=false
APP_URL=$apiUrl
APP_LOCAL_TIMEZONE=$(L 'APP_LOCAL_TIMEZONE' 'Asia/Kolkata')
APP_LOCALE=en
APP_FALLBACK_LOCALE=en
APP_FAKER_LOCALE=en_US
APP_MAINTENANCE_DRIVER=file
BCRYPT_ROUNDS=12
# Record ids leave the API only as encrypted tokens.
ENCRYPT_IDS=true
ID_CIPHER_KEY=$(L 'ID_CIPHER_KEY')

# The website: links in emails and the page after paying point here.
FRONTEND_URL=$siteUrl
# Browser origins allowed to call the API (an origin has no folder: scheme + domain only).
FRONTEND_URLS=$($origins -join ',')

LOG_CHANNEL=stack
LOG_STACK=daily
LOG_DAILY_DAYS=14
LOG_DEPRECATIONS_CHANNEL=null
LOG_LEVEL=error

DB_CONNECTION=mysql
DB_HOST=$(S 'DB_HOST' 'localhost')
DB_PORT=$(S 'DB_PORT' '3306')
# The live database login (from deploy\server.env)
DB_DATABASE=$(S 'DB_DATABASE')
DB_USERNAME=$(S 'DB_USERNAME')
DB_PASSWORD=$(Q (S 'DB_PASSWORD'))

SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_ENCRYPT=true
SESSION_PATH=$RootPath
SESSION_DOMAIN=null
SESSION_SECURE_COOKIE=true
SANCTUM_STATEFUL_DOMAINS=$host_,www.$host_

BROADCAST_CONNECTION=log
FILESYSTEM_DISK=local
# Uploaded pictures go to the web root's ./storage folder (next to ./laravel).
PUBLIC_STORAGE_PATH=../storage
CACHE_STORE=database
# Jobs (a test's auto-submit when its time is up, emails) wait in the database. No worker runs all the
# time on shared hosting: the cron job below works through them every minute.
#   hPanel > Advanced > Cron Jobs, every minute:
#   /usr/bin/php /home/<user>/public_html$RootPath/$apiDir/laravel/artisan schedule:run
QUEUE_CONNECTION=database
QUEUE_WORK_IN_SCHEDULER=true

MAIL_MAILER=smtp
MAIL_SCHEME=null
MAIL_HOST=$(L 'MAIL_HOST' 'smtp.gmail.com')
MAIL_PORT=$(L 'MAIL_PORT' '587')
MAIL_USERNAME=$(L 'MAIL_USERNAME')
MAIL_PASSWORD=$(Q (L 'MAIL_PASSWORD'))
MAIL_FROM_ADDRESS=$(L 'MAIL_FROM_ADDRESS')
MAIL_FROM_NAME="`${APP_NAME}"

# Sign-up codes are emailed, never shown on the screen.
OTP_SHOW_ON_SCREEN=false

# Razorpay (from this computer's backend\.env). Empty = no online payment: students ask for a plan and
# the admin approves it. rzp_test_ keys take test payments only; rzp_live_ keys take real money.
RAZORPAY_KEY_ID=$(L 'RAZORPAY_KEY_ID')
RAZORPAY_KEY_SECRET=$(Q (L 'RAZORPAY_KEY_SECRET'))
RAZORPAY_WEBHOOK_SECRET=$(Q (L 'RAZORPAY_WEBHOOK_SECRET'))
RAZORPAY_CALLBACK_URL=
PAYMENT_RETURN_URL=$siteUrl/thank-you/
PAYMENT_CANCEL_URL=$siteUrl/cart/

DEFAULT_FREE_TESTS=$(L 'DEFAULT_FREE_TESTS' '5')
TEST_TOTAL_QUESTIONS=$(L 'TEST_TOTAL_QUESTIONS' '50')
TEST_DURATION_MINUTES=$(L 'TEST_DURATION_MINUTES' '60')
TEST_MARKS_PER_QUESTION=$(L 'TEST_MARKS_PER_QUESTION' '4')
TEST_NEGATIVE_MARKS=$(L 'TEST_NEGATIVE_MARKS' '1')
TEST_GRACE_SECONDS=$(L 'TEST_GRACE_SECONDS' '5')
ADAPTIVE_STRATEGY=$(L 'ADAPTIVE_STRATEGY' 'threshold')
"@
if ($dbReady) {
    Copy-Item -LiteralPath (Join-Path $out 'api-env-new.txt') -Destination (Join-Path $lar '.env')
    Write-Host "== api.zip has laravel/.env (database $(S 'DB_DATABASE'))"
}
else {
    Write-Warning "deploy\server.env has no complete DB_DATABASE / DB_USERNAME / DB_PASSWORD: api.zip has NO .env (the server keeps its own)."
}

# ---------------- 4. database.zip: database.sql = every table + content; no students, payments or test data
if (-not $SkipDatabase) {
    Write-Host "== Exporting database"
    $cnf = Join-Path ([IO.Path]::GetTempPath()) ("ss-" + [guid]::NewGuid().ToString('N') + '.cnf')
    $dbPass = ''; if ($local['DB_PASSWORD']) { $dbPass = $local['DB_PASSWORD'].Trim('"') }
    Write-Utf8 $cnf ("[client]`nhost=" + $local['DB_HOST'] + "`nport=" + $local['DB_PORT'] + "`nuser=" + $local['DB_USERNAME'] + "`npassword=`"" + $dbPass + "`"`n")
    $schemaSql = "$cnf.schema.sql"; $dataSql = "$cnf.data.sql"; $staffSql = "$cnf.staff.sql"
    $dump = Join-Path $MysqlBin 'mysqldump.exe'
    $common = @("--defaults-extra-file=$cnf", '--default-character-set=utf8mb4', '--skip-comments', '--no-tablespaces', '--skip-triggers', '--single-transaction')
    $contentTables = 'migrations', 'categories', 'boards', 'classes', 'entrance_exams', 'subjects', 'topics', 'subtopics', 'question_types',
                     'questions', 'question_options', 'tests', 'test_questions', 'plans', 'plan_tests', 'coupons', 'notes',
                     'difficulty_settings', 'platform_settings', 'staff_roles'
    $sqlFile = Join-Path $out 'database.sql'
    try {
        Invoke-Checked 'mysqldump schema' { & $dump @common --no-data "--result-file=$schemaSql" $local['DB_DATABASE'] }
        Invoke-Checked 'mysqldump data' { & $dump @common --no-create-info --complete-insert "--result-file=$dataSql" $local['DB_DATABASE'] @contentTables }
        Invoke-Checked 'mysqldump staff' { & $dump @common --no-create-info --complete-insert "--where=role<>'student'" "--result-file=$staffSql" $local['DB_DATABASE'] users }
        $schema = ([IO.File]::ReadAllText($schemaSql) -replace ' AUTO_INCREMENT=\d+', '') -replace 'utf8mb4_uca1400_ai_ci', 'utf8mb4_unicode_ci'
        Write-Utf8 $sqlFile ("-- SkillSphere database for $siteUrl  (built $(Get-Date -Format 'yyyy-MM-dd HH:mm'))`n" +
            "-- Every table + content: classes, exams, subjects, topics, questions, tests, plans, settings and the staff accounts.`n" +
            "-- Students, payments, test attempts, sessions and logs start empty.`n`n" +
            "SET NAMES utf8mb4;`nSET FOREIGN_KEY_CHECKS=0;`n`n" + $schema + "`n")
        # The data files are large (questions): appended as they are, not read into memory.
        $outStream = [IO.File]::Open($sqlFile, 'Append')
        try {
            foreach ($part in $dataSql, $staffSql) {
                $in = [IO.File]::OpenRead($part)
                try { $in.CopyTo($outStream) } finally { $in.Dispose() }
            }
            $tail = [Text.Encoding]::UTF8.GetBytes("`nSET FOREIGN_KEY_CHECKS=1;`n")
            $outStream.Write($tail, 0, $tail.Length)
        }
        finally { $outStream.Dispose() }
    }
    finally { Remove-Item $cnf, $schemaSql, $dataSql, $staffSql -Force -ErrorAction SilentlyContinue }
    Invoke-Checked 'zip database' { & tar.exe -a -c -f (Join-Path $out 'database.zip') -C $out database.sql }
    Remove-Item $sqlFile -Force
}

# ---------------- 5. One zip per server folder (contents at the zip root), then drop the folders
foreach ($t in 'frontend', $adminDir, $apiDir) {
    Write-Host "== Zipping $t"
    $dir = Join-Path $out $t
    $entries = @(Get-ChildItem -Force -Name $dir)
    Invoke-Checked "zip $t" { & tar.exe -a -c -f (Join-Path $out "$t.zip") -C $dir @entries }
    Remove-Item -Recurse -Force $dir
}

# ---------------- 6. public_html<ROOT>/.htaccess: the one global file, it only picks the folder that answers
Write-Utf8 (Join-Path $out "$rootDir\.htaccess") (Fill @'
# public_html__BASE__/.htaccess  (SkillSphere at __SITE__/)
#   ./frontend  website + student portal, shown at __BASE__/ itself
#   ./__ADMIN__   admin panel, shown to staff at __BASE__/dashboard/
#   ./__API__       Laravel API
# Each folder has its own .htaccess; this one only decides which folder answers an address.

Options -Indexes
DirectoryIndex index.html index.php

<IfModule mod_rewrite.c>
  RewriteEngine On

  # The API is a real folder: serve it as it is.
  RewriteRule ^__API__(/|$) - [L]

  # Already inside a folder: its own .htaccess takes over.
  RewriteRule ^(frontend|__ADMIN__)/ - [L]

  # A page's data file (index.txt) opened as a whole page: when loading a screen's data fails once, Next.js
  # reloads that file's address in the browser, which then shows raw text. Send the browser to the page itself.
  RewriteCond %{HTTP:Sec-Fetch-Dest} ^document$
  RewriteRule ^(.*/)?index\.txt$ __BASE__/$1? [R=302,L]

  # Old admin addresses: one sign-in page, and the admin panel is at /dashboard/ now.
  RewriteRule ^super-admin/signin/?$ __BASE__/signin/ [R=301,L]
  RewriteRule ^super-admin(?:/(.*))?$ __BASE__/dashboard/$1 [R=301,L]

  # A page typed without its trailing slash, e.g. __BASE__/about -> __BASE__/about/
  RewriteCond %{DOCUMENT_ROOT}__BASE__/frontend/$1 -d [OR]
  RewriteCond %{DOCUMENT_ROOT}__BASE__/__ADMIN__/$1 -d
  RewriteRule ^(.+[^/])$ __BASE__/$1/ [R=301,L]

  # Staff (the sign-in sets the cookie ss_area=admin): /dashboard... comes from the admin panel.
  RewriteCond %{HTTP_COOKIE} (^|;\s*)ss_area=admin(;|$)
  RewriteRule ^(dashboard(/.*)?)$ __ADMIN__/$1 [L]

  # The admin panel's own scripts and styles (those the website does not have).
  RewriteCond %{DOCUMENT_ROOT}__BASE__/frontend/$1 !-f
  RewriteCond %{DOCUMENT_ROOT}__BASE__/__ADMIN__/$1 -f
  RewriteRule ^(_next/.+)$ __ADMIN__/$1 [L]

  # Everything else comes from ./frontend
  RewriteRule ^(.*)$ frontend/$1 [L]
</IfModule>

ErrorDocument 404 __BASE__/404.html
'@)

Remove-Item -Recurse -Force (Join-Path $Scratch 'out') -ErrorAction SilentlyContinue
Write-Host "`nDone: $out"
Get-ChildItem -Recurse -File $out | ForEach-Object { "{0,-40} {1,10:N1} MB" -f $_.FullName.Substring($out.Length + 1), ($_.Length / 1MB) }

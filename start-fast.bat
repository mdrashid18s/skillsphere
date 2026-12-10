@echo off
REM ---------------------------------------------------------------------------
REM  SkillSphere, FAST mode: the same as start.bat, but the website runs as a
REM  production build (pages open 3-10x faster, about 1/4 of the JavaScript).
REM  It builds the latest code first (about 1-2 minutes), then starts.
REM
REM  Use start.bat instead while changing code: there, changes show at once.
REM  Here, code changes show only after closing the Website window and running
REM  start-fast.bat again (it rebuilds).
REM
REM    MySQL (XAMPP)          127.0.0.1:3306
REM    Laravel API            http://localhost:8010
REM    Next.js website        http://localhost:3000   (production build in frontend\.next-prod)
REM    phpMyAdmin             http://localhost:8080
REM    Queue worker, Scheduler
REM ---------------------------------------------------------------------------
setlocal
set ROOT=%~dp0
set PHP=C:\xampp\php\php.exe -d opcache.enable_cli=0

echo Starting SkillSphere (fast mode)...

tasklist /FI "IMAGENAME eq mysqld.exe" 2>nul | find /I "mysqld.exe" >nul
if errorlevel 1 (
  echo  - MySQL
  start "SkillSphere MySQL" /MIN C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --standalone
  timeout /t 4 /nobreak >nul
) else (
  echo  - MySQL already running
)

echo  - API (port 8010)
start "SkillSphere API" /MIN /D "%ROOT%backend\public" cmd /k "C:\xampp\php\php.exe -d opcache.revalidate_freq=2 -S 127.0.0.1:8010 "%ROOT%backend\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php""

echo  - Queue worker (emails, auto-submit, analytics)
start "SkillSphere Queue" /MIN /D "%ROOT%backend" cmd /k "%PHP% artisan queue:work --tries=3 --sleep=2 --timeout=120"

echo  - Scheduler
start "SkillSphere Scheduler" /MIN /D "%ROOT%backend" cmd /k "%PHP% artisan schedule:work"

echo  - Website (port 3000, building the latest code first...)
start "SkillSphere Website" /MIN /D "%ROOT%frontend" cmd /k "set "NEXT_DIST_DIR=.next-prod" && npx next build && npx next start -p 3000"

echo  - phpMyAdmin (port 8080)
start "SkillSphere phpMyAdmin" /MIN cmd /k "C:\xampp\php\php.exe -S 127.0.0.1:8080 -t C:\xampp\phpMyAdmin"

echo.
echo Building the website (about 1-2 minutes)...
set /a TRIES=0
:wait
timeout /t 5 /nobreak >nul
set /a TRIES+=1
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 http://localhost:3000/robots.txt) | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 goto ready
if %TRIES% lss 60 goto wait
echo The website did not come up in 5 minutes: open the "SkillSphere Website" window to see why.
goto end
:ready
start "" http://localhost:3000
echo Done. Website: http://localhost:3000   Database: http://localhost:8080
:end
endlocal

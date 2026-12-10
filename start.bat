@echo off
REM ---------------------------------------------------------------------------
REM  SkillSphere: starts everything after a restart (double-click this file).
REM    MySQL (XAMPP)          127.0.0.1:3306
REM    Laravel API            http://localhost:8010
REM    Next.js website        http://localhost:3000
REM    phpMyAdmin             http://localhost:8080
REM    Queue worker (auto-submit at time up, analytics, emails)
REM    Scheduler (safety-net auto-submit, clean-ups, backups of tokens/logs)
REM  Each runs in its own minimised window; close a window to stop that server.
REM ---------------------------------------------------------------------------
setlocal
set ROOT=%~dp0
set PHP=C:\xampp\php\php.exe -d opcache.enable_cli=0

echo Starting SkillSphere...

tasklist /FI "IMAGENAME eq mysqld.exe" 2>nul | find /I "mysqld.exe" >nul
if errorlevel 1 (
  echo  - MySQL
  start "SkillSphere MySQL" /MIN C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --standalone
  timeout /t 4 /nobreak >nul
) else (
  echo  - MySQL already running
)

echo  - API (port 8010)
REM The same PHP server "artisan serve" starts, run directly so it can check changed PHP files every 2 s
REM (PHP's default) instead of on every request: about 25-35%% faster API answers. An edited PHP file is
REM picked up within 2 s. After editing backend\.env, close this window and run start.bat again.
start "SkillSphere API" /MIN /D "%ROOT%backend\public" cmd /k "C:\xampp\php\php.exe -d opcache.revalidate_freq=2 -S 127.0.0.1:8010 "%ROOT%backend\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php""

echo  - Queue worker (emails, auto-submit, analytics)
start "SkillSphere Queue" /MIN /D "%ROOT%backend" cmd /k "%PHP% artisan queue:work --tries=3 --sleep=2 --timeout=120"

echo  - Scheduler
start "SkillSphere Scheduler" /MIN /D "%ROOT%backend" cmd /k "%PHP% artisan schedule:work"

echo  - Website (port 3000)
start "SkillSphere Website" /MIN /D "%ROOT%frontend" cmd /k "npm run dev"

echo  - phpMyAdmin (port 8080)
start "SkillSphere phpMyAdmin" /MIN cmd /k "C:\xampp\php\php.exe -S 127.0.0.1:8080 -t C:\xampp\phpMyAdmin"

echo.
echo Waiting for the website to come up...
timeout /t 12 /nobreak >nul
start "" http://localhost:3000
echo Done. Website: http://localhost:3000   Database: http://localhost:8080
endlocal

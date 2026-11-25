@echo off
REM ---------------------------------------------------------------------------
REM  SkillSphere daily backup (runs every night through Windows Task Scheduler,
REM  task "SkillSphere Backup"; double-click to run it now).
REM    1. MySQL database "skillsphere"  -> skillsphere-YYYY-MM-DD.sql
REM    2. Uploaded files (notes PDFs, question images) -> uploads-YYYY-MM-DD.zip
REM  Saved in OneDrive\SkillSphere-Backups (copied to the cloud by OneDrive),
REM  and also on D:\SkillSphere-Backups. Backups older than 30 days are deleted.
REM ---------------------------------------------------------------------------
setlocal
set ROOT=%~dp0
for /f %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set TODAY=%%d

set DEST=%OneDrive%\SkillSphere-Backups
if "%OneDrive%"=="" set DEST=%USERPROFILE%\SkillSphere-Backups
set LOCAL=D:\SkillSphere-Backups
if not exist "%DEST%" mkdir "%DEST%"
if not exist "%LOCAL%" mkdir "%LOCAL%" 2>nul

REM MySQL must be running for the dump.
tasklist /FI "IMAGENAME eq mysqld.exe" 2>nul | find /I "mysqld.exe" >nul
if errorlevel 1 (
  start "" /MIN C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --standalone
  timeout /t 6 /nobreak >nul
)

echo Backing up the database...
C:\xampp\mysql\bin\mysqldump.exe -uroot --single-transaction --routines --triggers skillsphere --result-file="%DEST%\skillsphere-%TODAY%.sql"
if errorlevel 1 (
  echo DATABASE BACKUP FAILED >> "%DEST%\backup-errors.log"
  echo %date% %time% database backup failed >> "%DEST%\backup-errors.log"
) else (
  echo  - %DEST%\skillsphere-%TODAY%.sql
)

echo Backing up uploaded files...
powershell -NoProfile -Command "$src=@('%ROOT%backend\storage\app\private','%ROOT%backend\storage\app\public') | Where-Object { Test-Path $_ }; if ($src) { Compress-Archive -Path $src -DestinationPath '%DEST%\uploads-%TODAY%.zip' -Force }"

if exist "%LOCAL%" (
  copy /Y "%DEST%\skillsphere-%TODAY%.sql" "%LOCAL%\" >nul 2>nul
  copy /Y "%DEST%\uploads-%TODAY%.zip" "%LOCAL%\" >nul 2>nul
)

REM Keep 30 days.
forfiles /P "%DEST%" /M *.sql /D -30 /C "cmd /c del @path" 2>nul
forfiles /P "%DEST%" /M *.zip /D -30 /C "cmd /c del @path" 2>nul
if exist "%LOCAL%" forfiles /P "%LOCAL%" /M *.* /D -30 /C "cmd /c del @path" 2>nul

echo Backup finished: %DEST%
endlocal

@echo off
setlocal EnableExtensions
rem Starts the database, the PHP API and the website, then shows the desktop and phone links.
rem Apache and MariaDB are this project's own (scripts\local.mjs): run from XAMPP's programs, data in .local\.
rem XAMPP itself doesn't have to run and is not changed.
cd /d "%~dp0"

rem ---- 1. Settings ----
rem No other project on this PC uses this port. APP_ID is what /api/v1/health answers as "app".
set "APP_NAME=Siddhi Vinayak"
set "APP_ID=siddhi-vinayak"
set "WEB_PORT=3030"
set "SYS=%SystemRoot%\System32"
where node >nul 2>&1 || (echo Node.js is not installed: https://nodejs.org/ & goto :fail)
rem Tailwind's loader needs require() of ES modules: built in from Node 22.12, behind a flag in some older versions.
set "NODE_FLAG="
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)" && goto :nodeok
node --experimental-require-module -e "0" >nul 2>&1 || (echo Node.js is too old. Install 22.12 or newer: https://nodejs.org/ & goto :fail)
set "NODE_FLAG=--experimental-require-module"
echo NOTE: this Node.js is older than 22.12. Starting anyway, but please update it: https://nodejs.org/
:nodeok

rem ---- 2. Port: never touch a program that belongs to another project ----
call :portstate
if "%STATE%"=="busy" (echo Port %WEB_PORT% is used by another program. Close it, or change WEB_PORT in start.bat. & goto :fail)
if "%STATE%"=="ours" (echo %APP_NAME% is already running. & goto :show)

rem ---- 3. Packages (quick when nothing changed) ----
echo Checking packages...
rem Run inside frontend\: npm 10 on Windows ignores --prefix for install. --no-save leaves package-lock.json alone.
pushd frontend || goto :fail
call npm install --no-save --no-audit --no-fund --loglevel=error || (popd & goto :fail)
popd
node scripts\local.mjs composer install --no-interaction --quiet || goto :fail

rem ---- 4. Apache and the database, then the tables and data that are still missing ----
node scripts\local.mjs start || goto :fail
node scripts\local.mjs php backend\database\migrate.php || goto :fail
node scripts\local.mjs php backend\database\seed.php || goto :fail
node scripts\local.mjs php backend\database\seed-demo.php || goto :fail

rem ---- 5. Firewall for phones on a private network (asks for admin once) ----
"%SYS%\netsh.exe" advfirewall firewall show rule name="Dev server %WEB_PORT%" >nul 2>&1
if errorlevel 1 (
  echo Opening port %WEB_PORT% in Windows Firewall for phones on this network...
  powershell -NoProfile -Command "try { Start-Process netsh -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList 'advfirewall firewall add rule name=\"Dev server %WEB_PORT%\" dir=in action=allow protocol=TCP localport=%WEB_PORT% profile=private' } catch { Write-Host 'Skipped. Phones may not be able to connect.' }"
)

rem ---- 6. The website (all interfaces; it passes /api on to PHP) ----
if defined NODE_FLAG set "NODE_OPTIONS=%NODE_OPTIONS% %NODE_FLAG%"
pushd frontend || goto :fail
start "%APP_NAME% website" /min cmd /k npm run dev -- -p %WEB_PORT%
popd
echo Waiting for %APP_NAME%...
set /a TRIES=0
:waitweb
call :portstate
if "%STATE%"=="ours" goto :show
set /a TRIES+=1
if %TRIES% geq 90 (echo The website is not answering. The error is in the minimised window. & goto :fail)
"%SYS%\ping.exe" -n 2 127.0.0.1 >nul
goto :waitweb

rem ---- 7. Links ----
:show
node scripts\lan.mjs %WEB_PORT%
echo.
echo   To stop: close the minimised window "%APP_NAME% website".
echo   Apache and the database keep running until: node scripts\local.mjs stop
start "" "http://localhost:%WEB_PORT%/crm/"
pause
exit /b 0

rem ---- Helpers ----
rem STATE = free, ours (this project answers there) or busy (something else does)
:portstate
set "STATE=free"
"%SYS%\netstat.exe" -ano | "%SYS%\findstr.exe" /r /c:":%WEB_PORT% .*LISTENING" >nul || exit /b 0
set "STATE=busy"
curl -s --max-time 60 "http://127.0.0.1:%WEB_PORT%/api/v1/health" | "%SYS%\findstr.exe" /l /c:"%APP_ID%" >nul && set "STATE=ours"
exit /b 0

:fail
echo.
echo   Not started. Fix the problem above and run start.bat again.
pause
exit /b 1

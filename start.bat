@echo off
setlocal EnableExtensions
rem Starts the storefront (port 3100), and the CRM (port 3200) with its database and PHP API. Then shows the links.
rem Apache and MariaDB are this project's own (scripts\local.mjs): run from XAMPP's programs, data in .local\.
rem XAMPP itself doesn't have to run and is not changed.
cd /d "%~dp0"

rem ---- 1. Settings ----
rem No other project on this PC uses these ports. APP_ID is what /api/v1/health answers as "app".
set "APP_NAME=Siddhi Vinayak"
set "APP_ID=siddhi-vinayak"
set "WEB_PORT=3200"
set "STORE_PORT=3100"
set "SYS=%SystemRoot%\System32"
where node >nul 2>&1 || (echo Node.js is not installed: https://nodejs.org/ & goto :fail)
rem Tailwind's loader needs require() of ES modules: built in from Node 22.12, behind a flag in some older versions.
set "NODE_FLAG="
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)" && goto :nodeok
node --experimental-require-module -e "0" >nul 2>&1 || (echo Node.js is too old. Install 22.12 or newer: https://nodejs.org/ & goto :fail)
set "NODE_FLAG=--experimental-require-module"
echo NOTE: this Node.js is older than 22.12. Starting anyway, but please update it: https://nodejs.org/
:nodeok

rem ---- 2. Storefront: shows "We'll be right back" until the API and the database of step 4 answer ----
call :portstate %STORE_PORT% / "%APP_NAME%"
if "%STATE%"=="busy" (echo Port %STORE_PORT% is used by another program. Close it and run start.bat again. & goto :fail)
if "%STATE%"=="ours" (echo The storefront is already running. & goto :crm)
echo Checking the storefront's packages...
call :packages storefront || goto :fail
pushd storefront || goto :fail
start "%APP_NAME% storefront" /min cmd /k npm run dev -- -p %STORE_PORT%
popd

rem ---- 3. CRM: never touch a program that belongs to another project ----
:crm
call :portstate %WEB_PORT% /api/v1/health "%APP_ID%"
if "%STATE%"=="busy" (echo Port %WEB_PORT% is used by another program. Close it, or change WEB_PORT in start.bat. & goto :fail)
if "%STATE%"=="ours" (echo The CRM is already running. & goto :show)
echo Checking the CRM's packages...
call :packages frontend || goto :fail
node scripts\local.mjs composer install --no-interaction --quiet || goto :fail

rem ---- 4. Apache and the database, then the tables and data that are still missing ----
node scripts\local.mjs start || goto :fail
node scripts\local.mjs php backend\database\migrate.php || goto :fail
node scripts\local.mjs grants || goto :fail
node scripts\local.mjs php backend\database\seed.php || goto :fail
node scripts\local.mjs php backend\database\seed-demo.php || goto :fail

rem ---- 5. Firewall for phones on a private network (asks for admin once) ----
"%SYS%\netsh.exe" advfirewall firewall show rule name="Dev server %WEB_PORT%" >nul 2>&1
if errorlevel 1 (
  echo Opening port %WEB_PORT% in Windows Firewall for phones on this network...
  powershell -NoProfile -Command "try { Start-Process netsh -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList 'advfirewall firewall add rule name=\"Dev server %WEB_PORT%\" dir=in action=allow protocol=TCP localport=%WEB_PORT% profile=private' } catch { Write-Host 'Skipped. Phones may not be able to connect.' }"
)

rem ---- 6. The CRM (all interfaces; it passes /api on to PHP) ----
rem Its code is in frontend\, next to store pages that are not the storefront. CRM_ONLY turns those off.
set "CRM_ONLY=1"
if defined NODE_FLAG set "NODE_OPTIONS=%NODE_OPTIONS% %NODE_FLAG%"
pushd frontend || goto :fail
start "%APP_NAME% CRM" /min cmd /k npm run dev -- -p %WEB_PORT%
popd
echo Waiting for the CRM...
set /a TRIES=0
:waitweb
call :portstate %WEB_PORT% /api/v1/health "%APP_ID%"
if "%STATE%"=="ours" goto :show
set /a TRIES+=1
if %TRIES% geq 90 (echo The CRM is not answering. The error is in the minimised window. & goto :fail)
"%SYS%\ping.exe" -n 2 127.0.0.1 >nul
goto :waitweb

rem ---- 7. Links ----
:show
node scripts\lan.mjs %WEB_PORT% %STORE_PORT%
echo.
echo   To stop: close the minimised windows "%APP_NAME% storefront" and "%APP_NAME% CRM".
echo   Apache and the database keep running until: node scripts\local.mjs stop
start "" "http://localhost:%STORE_PORT%/"
start "" "http://localhost:%WEB_PORT%/crm/"
pause
exit /b 0

rem ---- Helpers ----
rem Installs the packages of a folder when package-lock.json is newer than what is installed.
rem npm ci, not npm install: on Windows that one removes packages the tests need and rewrites package-lock.json.
:packages
node -e "const f=require('fs'),m=p=>f.statSync('%~1/'+p).mtimeMs;process.exit(m('node_modules/.package-lock.json')>=m('package-lock.json')?0:1)" 2>nul && exit /b 0
rem Run inside the folder: npm 10 on Windows ignores --prefix for installs.
pushd %~1 || exit /b 1
call npm ci --no-audit --no-fund --loglevel=error || (popd & exit /b 1)
popd
exit /b 0

rem Arguments: the port, the path to ask for, and a text that our answer contains
rem find, not findstr: the pages have lines that are too long for findstr
rem STATE = free, ours (this project answers there) or busy (something else does)
:portstate
set "STATE=free"
"%SYS%\netstat.exe" -ano | "%SYS%\findstr.exe" /r /c:":%~1 .*LISTENING" >nul || exit /b 0
set "STATE=busy"
curl -s --max-time 60 "http://127.0.0.1:%~1%~2" | "%SYS%\find.exe" "%~3" >nul && set "STATE=ours"
exit /b 0

:fail
echo.
echo   Not started. Fix the problem above and run start.bat again.
pause
exit /b 1

@echo off
setlocal

cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
    echo Node.js was not found. Install Node.js 20 or newer and run this file again.
    pause
    exit /b 1
)

if not exist "server\.env" (
    copy ".env.example" "server\.env" >nul
)

echo Installing server dependencies...
pushd "server"
call npm install
if errorlevel 1 (
    popd
    echo Server dependency installation failed.
    pause
    exit /b 1
)
popd

echo Installing client dependencies...
pushd "client"
call npm install
if errorlevel 1 (
    popd
    echo Client dependency installation failed.
    pause
    exit /b 1
)
popd

echo Migrating the database...
pushd "server"
call npm run db:migrate
if errorlevel 1 (
    popd
    echo Database migration failed. Check server\.env and confirm PostgreSQL is running.
    pause
    exit /b 1
)
popd

echo Adding demo data...
pushd "server"
call npm run seed
if errorlevel 1 (
    popd
    echo Demo data setup failed.
    pause
    exit /b 1
)
popd

start "Sweety API" cmd /k "cd /d "%~dp0server" && npm run dev"
start "Sweety Client" cmd /k "cd /d "%~dp0client" && npm run dev"

ping 127.0.0.1 -n 4 >nul
start "" "http://localhost:5173"

echo Sweety is starting. The website will open at http://localhost:5173
endlocal

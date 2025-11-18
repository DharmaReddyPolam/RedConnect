@echo off
echo ==================================================
echo    STARTING REDCONNECT FULL APPLICATION
echo ==================================================

echo.
echo [+] Starting Backend (Port 4000)...
start cmd /k "cd backend && node server.js"

echo.
echo [+] Waiting 2 seconds for backend to initialize...
timeout /t 2 >nul

echo.
echo [+] Starting Frontend (Port 3000)...
start cmd /k "cd frontend && node frontend-server.js"

echo.
echo [+] Opening Browser at http://localhost:3000 ...
start http://localhost:3000

echo.
echo ==================================================
echo    REDCONNECT IS NOW RUNNING 🎉
echo ==================================================
pause

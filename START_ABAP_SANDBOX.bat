@echo off
title SAP ABAP Offline Local Sandbox IDE (http://localhost:3456)
cd /d "%~dp0"

echo =============================================================
echo   SAP ABAP Offline Local Sandbox IDE
echo   URL: http://localhost:3456
echo =============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed on this PC.
  echo.
  echo Please download and install Node.js LTS ^(v18+ or v20+^) from:
  echo   https://nodejs.org
  echo.
  echo After installing Node.js, close this window and double-click
  echo START_ABAP_SANDBOX.bat again!
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [FIRST RUN] Installing local offline engine dependencies...
  echo This happens ONCE and takes ~20-40 seconds.
  echo.
  call npm install
  if errorlevel 1 (
    echo.
    echo [ERROR] npm install failed. Check your internet connection for first-time setup.
    pause
    exit /b 1
  )
  echo.
  echo [OK] Dependencies installed! From now on the IDE works 100%% OFFLINE.
  echo.
)

start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3456"
node server/index.mjs
pause

@echo off
cd /d "%~dp0"
title Nightcrew companion
where node >nul 2>&1 || (
  echo Node.js is not installed. Installing it now...
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  echo.
  echo Close this window and double click start.bat again.
  pause
  exit /b
)
node companion.mjs %*
pause

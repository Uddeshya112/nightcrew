@echo off
cd /d "%~dp0"
title Nightcrew setup for cutting Shorts
echo [1/2] ffmpeg
where ffmpeg >nul 2>&1 || winget install -e --id Gyan.FFmpeg --accept-package-agreements --accept-source-agreements
echo [2/2] Speech to text (about 1.3 GB with graphics card support)
set PY=
py -3 --version >nul 2>&1 && set PY=py -3
if not defined PY (python --version >nul 2>&1 && set PY=python)
if not defined PY (
  winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
  echo Close this window and double click setup.bat again.
  pause
  exit /b
)
%PY% -m pip install --user --upgrade faster-whisper
%PY% -m pip install --user --upgrade nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*" || echo Without these it still works, on the processor.
echo.
echo Done. Close the companion if it is open and double click start.bat.
pause

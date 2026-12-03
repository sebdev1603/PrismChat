@echo off
setlocal
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo Python 3 was not found in PATH. Please install Python 3.10+ from https://www.python.org/
  pause
  exit /b 1
)

echo Starting PrismChat Local App...
python local_app.py
pause

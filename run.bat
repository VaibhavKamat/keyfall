@echo off
setlocal
rem Set up and start Keyfall on Windows: Python virtual environment, packages, server, browser.
rem Usage: run.bat          (set PORT=9000 first to use another port)
cd /d "%~dp0"
if not defined PORT set "PORT=8000"

rem 1. Find Python 3.11 or newer: the "py" launcher (python.org installer) or "python" on PATH.
set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (
  where python >nul 2>nul && set "PY=python"
)
if not defined PY (
  echo Python 3.11 or newer is required. Install it from https://www.python.org/downloads/ and run run.bat again.
  exit /b 1
)
%PY% -c "import sys; sys.exit(sys.version_info < (3, 11))" || (
  echo Python 3.11 or newer is required. Install it from https://www.python.org/downloads/ and run run.bat again.
  exit /b 1
)

rem 2. Virtual environment in .venv, so packages never touch the system Python.
if not exist .venv\Scripts\python.exe (
  echo Creating virtual environment in .venv ...
  %PY% -m venv .venv || (
    if exist .venv rmdir /s /q .venv
    echo Could not create the virtual environment.
    exit /b 1
  )
)

rem 3. Packages. Fast when already installed; also repairs an interrupted install.
echo Checking packages ...
.venv\Scripts\python -m pip install --quiet --disable-pip-version-check -r requirements.txt || exit /b 1

rem 4. Open the browser as soon as the server answers (in the background, same window).
start "" /b .venv\Scripts\python open_browser.py http://localhost:%PORT%

rem 5. Start the server (the database file keyfall.db is created on first start).
echo Keyfall running at http://localhost:%PORT% (Ctrl+C to stop)
.venv\Scripts\python -m uvicorn server:app --host 127.0.0.1 --port %PORT%

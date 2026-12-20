@echo off
rem Set up and start Keyfall: Python virtual environment, packages, server, browser.
cd /d "%~dp0"

where python >nul 2>nul || (
  echo Python 3 is required. Install it from https://www.python.org/downloads/ and run run.bat again.
  exit /b 1
)
python -c "import sys; sys.exit(sys.version_info < (3, 10))" || (
  echo Python 3.10 or newer is required.
  exit /b 1
)

if not exist .venv\Scripts\python.exe (
  echo Creating virtual environment in .venv ...
  python -m venv .venv || exit /b 1
)

echo Checking packages ...
.venv\Scripts\python -m pip install --quiet --disable-pip-version-check -r requirements.txt || exit /b 1

rem Open the browser after a short wait; refresh the page if it opened before the server was ready.
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:8000"
echo Keyfall running at http://localhost:8000 (Ctrl+C to stop)
.venv\Scripts\python -m uvicorn server:app --host 127.0.0.1 --port 8000

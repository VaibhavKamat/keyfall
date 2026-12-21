@echo off
setlocal
rem Set up and start Keystream on Windows: Python (if needed), virtual environment, packages, server, browser.
rem Usage: run.bat          (set PORT=9000 first to use another port)
cd /d "%~dp0"
if not defined PORT set "PORT=8000"

rem 1. Python 3.11 or newer: the "py" launcher or "python" on PATH if new enough, otherwise Python 3.13
rem    installed into .uv\ in this folder with uv (no admin rights, nothing changed outside this folder).
set "PY="
py -3 -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul && set "PY=py -3"
if not defined PY python -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul && set "PY=python"
if not defined PY for /d %%d in (.uv\python\cpython-3.13*) do set "PY="%CD%\%%d\python.exe""
if defined PY goto venv

echo Python 3.11 or newer not found. Installing Python 3.13 into .uv\ (first run only) ...
set "UV_CACHE_DIR=%CD%\.uv\cache"
set "UV=%CD%\.uv\uv.exe"
where uv >nul 2>nul && set "UV=uv"
if "%UV%"=="uv" goto have_uv
if exist "%UV%" goto have_uv
if not exist .uv mkdir .uv
powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:UV_UNMANAGED_INSTALL='%CD%\.uv'; irm https://astral.sh/uv/install.ps1 | iex" > .uv\install.log 2>&1 || (
  type .uv\install.log
  echo Could not install uv. Check the internet connection and run run.bat again.
  exit /b 1
)
:have_uv
"%UV%" python install 3.13 --install-dir .uv\python --no-bin || exit /b 1
for /d %%d in (.uv\python\cpython-3.13*) do set "PY="%CD%\%%d\python.exe""

:venv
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
echo Keystream running at http://localhost:%PORT% (Ctrl+C to stop)
.venv\Scripts\python -m uvicorn server:app --host 127.0.0.1 --port %PORT%

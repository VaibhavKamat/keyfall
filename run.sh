#!/usr/bin/env bash
# Set up and start Keystream on macOS / Linux: Python (if needed), virtual environment, packages, server, browser.
# Usage: ./run.sh            (PORT=9000 ./run.sh to use another port)
set -eo pipefail
cd "$(dirname "$0")"

PORT="${PORT:-8000}"
URL="http://localhost:$PORT"

# 1. Python 3.11 or newer: the system python3 if it is new enough, otherwise Python 3.13
#    installed into .uv/ in this folder with uv (no admin rights, nothing changed outside this folder).
PY=python3
if ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null; then
  PY="$(ls .uv/python/cpython-3.13*/bin/python3 2>/dev/null | head -n 1 || true)"
  if [ -z "$PY" ]; then
    echo "Python 3.11 or newer not found. Installing Python 3.13 into .uv/ (first run only) ..."
    export UV_CACHE_DIR="$PWD/.uv/cache"
    UV="$(command -v uv || echo .uv/uv)"
    if [ ! -x "$UV" ]; then
      if command -v curl >/dev/null; then GET="curl -LsSf"
      elif command -v wget >/dev/null; then GET="wget -qO-"
      else
        echo "Installing Python needs curl or wget. Install one of them, or Python 3.11 or newer, and run ./run.sh again."
        exit 1
      fi
      mkdir -p .uv
      $GET https://astral.sh/uv/install.sh | UV_UNMANAGED_INSTALL="$PWD/.uv" sh > .uv/install.log 2>&1 || {
        cat .uv/install.log
        echo "Could not install uv. Check the internet connection and run ./run.sh again."
        exit 1
      }
    fi
    "$UV" python install 3.13 --install-dir .uv/python --no-bin
    PY="$(ls .uv/python/cpython-3.13*/bin/python3 | head -n 1)"
  fi
fi

# 2. Virtual environment in .venv, so packages never touch the system Python.
if [ ! -x .venv/bin/python ]; then
  echo "Creating virtual environment in .venv ..."
  "$PY" -m venv .venv || {
    rm -rf .venv
    echo "Could not create the virtual environment. On Debian/Ubuntu: sudo apt install python3-venv"
    exit 1
  }
fi

# 3. Packages. Fast when already installed; also repairs an interrupted install.
echo "Checking packages ..."
.venv/bin/python -m pip install --quiet --disable-pip-version-check -r requirements.txt

# 4. Open the browser as soon as the server answers (in the background).
.venv/bin/python open_browser.py "$URL" &

# 5. Start the server (the database file keyfall.db is created on first start).
echo "Keystream running at $URL (Ctrl+C to stop)"
exec .venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port "$PORT"

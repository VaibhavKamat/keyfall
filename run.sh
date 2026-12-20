#!/usr/bin/env bash
# Set up and start Keyfall: Python virtual environment, packages, server, browser.
# Usage: ./run.sh            (PORT=9000 ./run.sh to use another port)
set -e
cd "$(dirname "$0")"

PORT="${PORT:-8000}"
URL="http://localhost:$PORT"

# 1. Python 3.10 or newer is the only thing that must already be installed.
if ! command -v python3 >/dev/null; then
  echo "Python 3 is required. Install it from https://www.python.org/downloads/ and run ./run.sh again."
  exit 1
fi
if ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
  echo "Python 3.10 or newer is required (found $(python3 --version))."
  exit 1
fi

# 2. Virtual environment in .venv, so packages never touch the system Python.
if [ ! -x .venv/bin/python ]; then
  echo "Creating virtual environment in .venv ..."
  python3 -m venv .venv || {
    echo "Could not create the virtual environment. On Debian/Ubuntu: sudo apt install python3-venv"
    exit 1
  }
fi

# 3. Packages. Fast when already installed; also repairs an interrupted install.
echo "Checking packages ..."
.venv/bin/python -m pip install --quiet --disable-pip-version-check -r requirements.txt

# 4. Open the browser as soon as the server answers.
if command -v open >/dev/null; then OPEN=open; else OPEN=xdg-open; fi
(
  for _ in $(seq 1 50); do
    if curl -s -o /dev/null "$URL"; then "$OPEN" "$URL"; exit 0; fi
    sleep 0.2
  done
  echo "Server did not start; open $URL manually."
) &

# 5. Start the server (the database file keyfall.db is created on first start).
echo "Keyfall running at $URL (Ctrl+C to stop)"
exec .venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port "$PORT"

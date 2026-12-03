#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if command -v python3 >/dev/null 2>&1; then
  PY=python3
elif command -v python >/dev/null 2>&1; then
  PY=python
else
  echo "Python 3 was not found in PATH. Please install Python 3.10+."
  exit 1
fi

echo "Starting PrismChat Local App..."
exec "$PY" local_app.py

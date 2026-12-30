#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "============================================================="
echo "  SAP ABAP Offline Local Sandbox IDE"
echo "  URL: http://localhost:3456"
echo "============================================================="
echo

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed."
  echo "Please install Node.js LTS (v18+) from https://nodejs.org"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[FIRST RUN] Installing local offline engine dependencies..."
  npm install
  echo "[OK] Installed! From now on the IDE works 100% OFFLINE."
fi

(sleep 2 && (open "http://localhost:3456" 2>/dev/null || xdg-open "http://localhost:3456" 2>/dev/null || true)) &
node server/index.mjs

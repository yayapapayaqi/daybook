#!/bin/bash
# Double-click this file in Finder to start Daybook, then use it at http://localhost:8787
# Leave this window open while you use Daybook. Close it, or press Ctrl+C, to stop.

cd "$(dirname "$0")" || exit 1

stop() { echo; echo "$1"; echo; read -r -p "Press Enter to close this window."; exit 1; }

if ! command -v node >/dev/null 2>&1; then
  open "https://nodejs.org"
  stop "Daybook needs Node.js 24 or later. Install the LTS version from nodejs.org (opening it now), then double-click this file again."
fi

major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$major" -lt 24 ]; then
  open "https://nodejs.org"
  stop "You have Node.js $(node -v), and Daybook needs version 24 or later. Install the LTS version from nodejs.org (opening it now), then double-click this file again."
fi

if [ ! -d node_modules ] || [ package-lock.json -nt node_modules ]; then
  echo "Setting up Daybook. The first time takes a minute or two…"
  npm install --no-fund --no-audit || stop "Setup didn't finish. Copy the lines above and send them to whoever is helping you."
  touch node_modules
fi

echo "Building…"
npm run build --silent || stop "The build didn't finish. Copy the lines above and send them to whoever is helping you."

(sleep 2 && open "http://localhost:8787") &
echo
echo "Daybook is starting. Your browser will open at http://localhost:8787"
echo "Leave this window open while you use it."
echo
npm start

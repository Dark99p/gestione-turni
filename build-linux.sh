#!/usr/bin/env bash
set -euo pipefail

echo "=== Gestione Turni — Build Linux ==="

# prerequisiti
for cmd in node npm; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "ERRORE: '$cmd' non trovato. Installa Node.js 18+ prima di continuare."; exit 1; }
done

NODE_VER=$(node -e "process.exit(parseInt(process.versions.node) < 18 ? 1 : 0)" 2>/dev/null && echo ok || echo ko)
[ "$NODE_VER" = "ok" ] || { echo "ERRORE: Node.js 18+ richiesto (installato: $(node -v))"; exit 1; }

echo "Node $(node -v) / npm $(npm -v)"

# dipendenze
echo "-> npm install..."
npm install

# build
echo "-> vite build..."
npm run build

# electron-builder linux
echo "-> electron-builder --linux (AppImage + deb + pacman)..."
npx electron-builder --linux

echo ""
echo "=== Build completato ==="
echo "Output in: release/"
ls -lh release/*.AppImage release/*.deb release/*.pacman 2>/dev/null || ls -lh release/

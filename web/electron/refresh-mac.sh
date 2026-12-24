#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

npm run build
npx electron-builder --mac dmg --arm64

APP="release/mac-arm64/MiniChat Beta.app"
DEST="$HOME/Applications/MiniChat Beta.app"

if [ -d "$APP" ]; then
  osascript -e 'tell application "MiniChat Beta" to quit' >/dev/null 2>&1 || true
  pkill -x "MiniChat Beta" >/dev/null 2>&1 || true
  sleep 0.5
  mkdir -p "$HOME/Applications"
  rm -rf "$DEST"
  cp -R "$APP" "$DEST"
  open -n "$DEST"
  echo "Installed and launched: $DEST"
else
  echo "Build finished but $APP was not found." >&2
  exit 1
fi
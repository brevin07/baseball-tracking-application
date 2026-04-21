#!/usr/bin/env bash
set -euo pipefail

OUTPUT_DIR=${1:-dist}

ICON_PATH="assets/icons/app.icns"
ASSET_PATH="assets/game_dashboard_updated.html"

if [[ ! -f "$ICON_PATH" ]]; then
  echo "Icon not found at $ICON_PATH" >&2
  exit 1
fi

if [[ ! -f "$ASSET_PATH" ]]; then
  echo "Asset not found at $ASSET_PATH" >&2
  exit 1
fi

pyinstaller --windowed --name BaseballScoreKeeper \
  --icon "$ICON_PATH" \
  --add-data "$ASSET_PATH:assets" \
  --distpath "$OUTPUT_DIR" \
  main.py

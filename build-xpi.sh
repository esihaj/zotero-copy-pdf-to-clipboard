#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

OUT_FILE="copy-pdf-to-clipboard.xpi"

rm -f "$OUT_FILE"
zip -r "$OUT_FILE" \
  manifest.json \
  bootstrap.js \
  icons/copy.svg \
  README.md

echo "Built: $SCRIPT_DIR/$OUT_FILE"

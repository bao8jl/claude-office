#!/usr/bin/env bash
# Dựng "Claude Office.exe" vào thư mục cha của dự án (hay nơi ghi trong OUT). Chạy trong Git Bash.
set -e
cd "$(dirname "$0")/.."; . ./env.sh
OUT="${OUT:-../Claude Office.exe}"
npm run build
(cd src-tauri && cargo build --release --features tauri/custom-protocol)
cp "$CARGO_TARGET_DIR/release/claude-office.exe" "$OUT"
ls -la "$OUT"

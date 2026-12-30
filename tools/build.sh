#!/usr/bin/env bash
# Dựng D:\Luau\Claude Office.exe. Chạy trong Git Bash.
set -e
cd "$(dirname "$0")/.."; . ./env.sh
npm run build
(cd src-tauri && cargo build --release --features tauri/custom-protocol)
cp "$CARGO_TARGET_DIR/release/claude-office.exe" "/d/Luau/Claude Office.exe"
ls -la "/d/Luau/Claude Office.exe"

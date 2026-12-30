#!/usr/bin/env bash
# Bản thử có cổng gỡ lỗi 9333, chỉ để tools/app.mjs điều khiển. Không giao bản này.
set -e
cd "$(dirname "$0")/.."; . ./env.sh
export TAURI_CONFIG="$(node -e 'const c=JSON.parse(require("fs").readFileSync("src-tauri/tauri.conf.json"));const w=c.app.windows[0];w.additionalBrowserArgs+=" --remote-debugging-port=9333";w.title="Claude Office thử";console.log(JSON.stringify({identifier:"vn.claude-office.thu",app:{windows:[w]}}))')"
export CARGO_TARGET_DIR="D:/Luau/claude-office/.tools/target-test"
VITE_THU=1 npm run build >/dev/null
(cd src-tauri && cargo build --release --features tauri/custom-protocol 2>&1 | tail -1)
cp .tools/target-test/release/claude-office.exe ".tools/thu.exe"

#!/usr/bin/env bash
# Bản thử có cổng gỡ lỗi và tắt tiếng ra loa, chỉ để tools/app.mjs điều khiển. Không giao bản này. Cách gọi: tools/build-test.sh [tên] [cổng]
set -e
cd "$(dirname "$0")/.."; . ./env.sh
export TEN="${1:-thu}" CONG="${2:-9333}"
export TAURI_CONFIG="$(node -e 'const {TEN,CONG}=process.env,c=JSON.parse(require("fs").readFileSync("src-tauri/tauri.conf.json"));const w=c.app.windows[0];w.additionalBrowserArgs+=` --remote-debugging-port=${CONG} --mute-audio`;w.title=`Claude Office thử ${TEN}`;console.log(JSON.stringify({identifier:`vn.claude-office.${TEN}`,build:{frontendDist:`../.tools/dist-${TEN}`},app:{windows:[w]}}))')"
export CARGO_TARGET_DIR="D:/Luau/claude-office/.tools/target-$TEN"
npx tsc --noEmit
VITE_THU=1 npx vite build --outDir ".tools/dist-$TEN" --emptyOutDir >/dev/null
(cd src-tauri && cargo build --release --features tauri/custom-protocol 2>&1 | tail -1)
cp "$CARGO_TARGET_DIR/release/claude-office.exe" ".tools/$TEN.exe"

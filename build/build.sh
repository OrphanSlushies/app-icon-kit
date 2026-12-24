#!/bin/bash
# Builds "App-Icon-Kit-<version>-win-x64.zip" from ../app (Electron win32-x64 in electron.zip)
set -e
cd "$(dirname "$0")"
VER=$(node -p "require('../app/package.json').version")
OUT="out/App Icon Kit"
rm -rf out && mkdir -p "$OUT"
unzip -q electron.zip -d "$OUT"
rm -f "$OUT/resources/default_app.asar" "$OUT/LICENSES.chromium.html"
find "$OUT/locales" -name "*.pak" ! -name "en-US.pak" -delete
mv "$OUT/electron.exe" "$OUT/App Icon Kit.exe"
node tools/node_modules/@electron/asar/bin/asar.mjs pack ../app "$OUT/resources/app.asar"
node tools/patch-exe.js "$OUT/App Icon Kit.exe" icon.ico "$VER" "App Icon Kit"
cp "HOW TO INSTALL.txt" out/
(cd out && zip -qr -9 "App-Icon-Kit-$VER-win-x64.zip" "App Icon Kit" "HOW TO INSTALL.txt")
ls -la out/*.zip
# small app-only update the running app can install itself
(cd out && mkdir -p upd && cp "App Icon Kit/resources/app.asar" upd/ && cp ../../app/CHANGES.txt upd/ && cd upd && zip -q -9 "../app-icon-kit-update-v$VER.zip" app.asar CHANGES.txt) && rm -rf out/upd
ls -la out/*.zip

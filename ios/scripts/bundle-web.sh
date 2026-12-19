#!/bin/bash
# Puts the Pitlean web app (the same files pitlean.com serves) inside the iPhone app, so it opens with no internet.
# Source: WEB_SRC if set, else the newest main branch from GitHub (what pitlean.com is deployed from),
# else the repository this ios/ folder sits in (if it holds index.html).
# Big files only some screens use (ort/ background remover, data/bt/ building tiles) are left out: the app
# fetches them from pitlean.com when first needed and keeps them (ios/Pitlean/Shell/WebAssets.swift).
set -euo pipefail
OUT="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/web"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
SRC="${WEB_SRC:-}"
if [ -z "$SRC" ]; then
  if curl -fsSL --retry 3 --max-time 180 -o "$TMP/main.tgz" \
       "https://codeload.github.com/alihassan1397-netizen/barage-prototype/tar.gz/refs/heads/main"; then
    mkdir -p "$TMP/src" && tar -xzf "$TMP/main.tgz" -C "$TMP/src" --strip-components=1
    SRC="$TMP/src"
    echo "bundle-web: GitHub main"
  elif [ -f "${SRCROOT}/../index.html" ]; then
    SRC="${SRCROOT}/.."
    echo "warning: bundle-web: GitHub not reachable, using this checkout"
  else
    echo "error: bundle-web: no web app source (set WEB_SRC or allow GitHub)"; exit 1
  fi
fi
[ -f "$SRC/index.html" ] || { echo "error: bundle-web: $SRC has no index.html"; exit 1; }
rm -rf "$OUT" && mkdir -p "$OUT"
rsync -a --delete \
  --exclude '.git' --exclude '.github' --exclude 'ios' --exclude 'cloudflare' --exclude 'supabase' \
  --exclude 'site' --exclude 'ort' --exclude 'data/bt' --exclude 'sw.js' --exclude '*.md' --exclude '*.apk' \
  --exclude 'backups' --exclude 'node_modules' --exclude '.DS_Store' \
  "$SRC/" "$OUT/"
date -u +%Y-%m-%dT%H:%MZ > "$OUT/_bundled.txt"
echo "bundle-web: $(du -sh "$OUT" | cut -f1) -> $OUT"

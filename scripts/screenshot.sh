#!/usr/bin/env bash
# Saves a PNG of a screen of the app, on made-up workouts, with no phone or emulator. Works in cloud
# sessions too. Look at the PNG with the Read tool.
#
#   scripts/screenshot.sh [ROUTE] [--tap LABEL]... [--fresh] [--out FILE] [--no-build]
#
#   ROUTE        a path from app/: / (default), /history, /settings, /ai, /charts, /goals,
#                /log-workout, /streak-history, /onboarding ...
#   --tap LABEL  then tap what has this text; repeat to go deeper
#   --fresh      a new install: no account, no workouts
#   --out FILE   default: build/screenshots/ROUTE.png
#   --no-build   reuse the last build (only when the code hasn't changed since)
#
# It draws the app's own screens with react-native-web in headless Chromium, so fonts, native dialogs
# and the status bar differ a little from a phone, and home-screen widgets can't be shown.
set -euo pipefail
cd "$(dirname "$(realpath "$0")")/.."

route=/ out="" fresh=0 build=1 taps=()
while (($#)); do
  case "$1" in
    --tap) taps+=("${2:?--tap needs a label}"); shift ;;
    --out) out=$(realpath -m "${2:?--out needs a file}"); shift ;;
    --fresh) fresh=1 ;;
    --no-build) build=0 ;;
    -h|--help) sed -n '2,/^set -/{/^set -/!p}' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "unknown option: $1" >&2; exit 2 ;;
    *) route=/${1#/} ;;
  esac
  shift
done
name=${route#/}; name=${name:-home}
out=${out:-$PWD/build/screenshots/${name//\//-}.png}
((fresh)) && route="$route?fresh"
dist=$PWD/build/shot-web
mkdir -p "$(dirname "$out")"
rm -f "$out"
[ -d node_modules/playwright-core ] || { echo "dependencies are missing: run bun install" >&2; exit 1; }

if ((build)) || [ ! -f "$dist/index.html" ]; then
  # A copy, so the config that ships isn't touched: another entry point, Metro config and app.json.
  copy=$PWD/build/shot
  rm -rf "$copy" "$dist"
  mkdir -p "$copy"
  trap 'rm -rf "$copy"' EXIT
  git ls-files -z --cached --others --exclude-standard | while IFS= read -rd '' f; do [ -e "$f" ] && printf '%s\0' "$f"; done \
    | tar --null -T - -cf - | tar -xf - -C "$copy"
  cp scripts/shot/metro.config.js "$copy/metro.config.js"
  cp scripts/shot/entry.js "$copy/index.js"
  node -e '
    const fs = require("fs"), f = process.argv[1], c = JSON.parse(fs.readFileSync(f));
    c.expo.web.output = "single";
    fs.writeFileSync(f, JSON.stringify(c));' "$copy/app.json"
  # Heavy, so it takes the lock the Android builds on this machine share.
  lock=$HOME/.cache/phantom-android-gradle.lock
  mkdir -p "$(dirname "$lock")"
  if ! log=$(cd "$copy" && CI=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 EXPO_PUBLIC_API_URL=http://127.0.0.1:9 \
      flock "$lock" ../../node_modules/.bin/expo export -p web --output-dir "$dist" 2>&1) || [ ! -f "$dist/index.html" ]; then
    printf '%s\n' "$log" | tail -30
    echo "error: the web build failed" >&2
    exit 1
  fi
fi
node scripts/shot/capture.mjs "$dist" "$route" "$out" ${taps[@]+"${taps[@]}"}
echo "$out"

#!/usr/bin/env bash
# Releases the app: checks, version, GitHub release and Google Play, in one go.
#
#   scripts/release.sh [patch|minor|major|X.Y.Z] [--dry-run] [--track NAME]
#
# First write what's new for the version (it tells you where if a file is missing):
#   docs/releases/vX.Y.Z.md         the GitHub release
#   docs/releases/vX.Y.Z-play.txt   Google Play's "What's new", 500 characters at most
#
# Then it runs the Play preflight and the tests, sets the version, commits "Release X.Y.Z" and pushes
# to master. GitHub builds and signs the APK and AAB (.github/workflows/ci.yml, about 20 minutes) into
# a draft release; this publishes the draft and sends the AAB to Google Play.
# Rerun it with the same version to pick up where it stopped.
#
#   --dry-run      everything up to the push, plus a test bundle of the app; changes nothing
#   --track NAME   Google Play track: production (default) or internal
set -euo pipefail
cd "$(dirname "$(realpath "$0")")/.."

want=patch dry=0 track=production
while (($#)); do
  case "$1" in
    --dry-run) dry=1 ;;
    --track) track=${2:?--track needs a name}; shift ;;
    patch|minor|major) want=$1 ;;
    [0-9]*.[0-9]*.[0-9]*) want=$1 ;;
    -h|--help) sed -n '2,/^set -/{/^set -/!p}' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1 (see --help)" >&2; exit 2 ;;
  esac
  shift
done
say() { echo "== $*"; }
die() { echo "release: $*" >&2; exit 1; }
[[ "$track" == production || "$track" == internal ]] || die "--track takes production or internal"

# ---- Checks before anything slow ----
command -v gh >/dev/null && gh auth status >/dev/null 2>&1 || die "GitHub isn't set up here: run gh auth login"
[ -d node_modules ] || die "dependencies are missing: run bun install"
now=$(node -p 'require("./app.json").expo.version')
IFS=. read -r major minor patch <<<"$now"
case "$want" in
  major) new="$((major + 1)).0.0" ;;
  minor) new="$major.$((minor + 1)).0" ;;
  patch) new="$major.$minor.$((patch + 1))" ;;
  *) new=$want ;;
esac
notes=docs/releases/v$new.md play_notes=docs/releases/v$new-play.txt
git fetch -q origin master --tags
if ((!dry)); then
  [ "$(git branch --show-current)" = master ] || die "releases are made from master"
  [ -z "$(git status --porcelain)" ] || die "uncommitted changes: commit them first"
  [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/master)" ] || die "master and origin/master differ: pull or push first"
fi
state=$(gh release view "v$new" --json isDraft -q 'if .isDraft then "draft" else "published" end' 2>/dev/null || true)
resume=0
[ "$now" = "$new" ] && resume=1
say "version $now -> $new${state:+ (GitHub release: $state)}"

missing=()
[ -s "$notes" ] || missing+=("$notes")
[ -s "$play_notes" ] || missing+=("$play_notes")
if ((${#missing[@]})); then
  echo "Missing: ${missing[*]}"
  echo "Say there what changed for the user. Commits since the last release:"
  git log --no-merges --format='  - %s' "$(git describe --tags --abbrev=0 --match 'v*')"..HEAD
  ((dry)) || die "write and commit those files, then run this again"
elif (($(wc -m <"$play_notes") > 500)); then
  die "$play_notes is $(wc -m <"$play_notes") characters; Google Play takes 500"
fi

say "Google Play preflight"
scripts/play_preflight.sh || die "fix the above first: Google would reject this"
play() { # the keys come from the environment, or from the secrets store
  if [ -n "${GOOGLE_PRIVATE_KEY:-}" ] || ! command -v secrets >/dev/null; then node scripts/play.mjs "$@"
  else secrets run -e GOOGLE_SERVICE_ACCOUNT_EMAIL -e GOOGLE_PRIVATE_KEY -- node scripts/play.mjs "$@"; fi
}
can_upload=1
if why=$(play access 2>&1); then echo "ok    Google Play accepts uploads from here"
else
  can_upload=0
  echo "note  no upload access to Google Play yet, so the last step will be by hand. ${why%% Enable it by*}"
  echo "      To automate it: turn on the \"Google Play Android Developer API\" for the service account's Google Cloud"
  echo "      project, then invite the service account in Play Console > Users and permissions, with release rights."
fi

if ((!resume)); then
  say "typecheck, lint and tests"
  log=$(bun run typecheck 2>&1 && bun run lint 2>&1 && bun run test:tz 2>&1) || { printf '%s\n' "$log" | tail -40; die "checks failed"; }
fi

if ((dry)); then
  say "test bundle"
  out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
  lock=$HOME/.cache/phantom-android-gradle.lock # one heavy build at a time on this machine
  mkdir -p "$(dirname "$lock")"
  log=$(CI=1 EXPO_NO_TELEMETRY=1 EXPO_PUBLIC_API_URL=$(node -p 'require("./eas.json").build.production.env.EXPO_PUBLIC_API_URL') \
    flock "$lock" node_modules/.bin/expo export -p android --max-workers 2 --output-dir "$out" 2>&1) || { printf '%s\n' "$log" | tail -30; die "the app doesn't bundle"; }
  echo "ok    $(du -sh "$out" | cut -f1) of JavaScript and assets"
  echo
  echo "Dry run: nothing was changed. A real run would now set app.json to $new, commit \"Release $new\", push master,"
  echo "wait for GitHub to build and sign it, publish the GitHub release v$new, and $( ((can_upload)) && echo "send it to Google Play ($track)" || echo "give you the AAB to upload to Google Play by hand")."
  ((${#missing[@]})) && echo "Before that: write ${missing[*]}"
  exit 0
fi

# ---- Version, commit, push ----
if ((!resume)); then
  sed -i "s/^    \"version\": \"$now\",$/    \"version\": \"$new\",/" app.json
  [ "$(node -p 'require("./app.json").expo.version')" = "$new" ] || { git checkout -q -- app.json; die "couldn't set the version in app.json"; }
  git commit -q -m "Release $new" -- app.json
  git push -q origin master || die "push failed: fix that, then run scripts/release.sh $new"
fi

# ---- GitHub builds it ----
if [ "$state" != published ]; then
  sha=$(git rev-parse HEAD) run=""
  for _ in $(seq 1 30); do
    run=$(gh run list --workflow ci.yml --branch master --event push --commit "$sha" --limit 1 --json databaseId -q '.[0].databaseId // empty')
    [ -n "$run" ] && break
    sleep 4
  done
  [ -n "$run" ] || die "GitHub started no build for ${sha:0:7}; check the Actions tab, then run scripts/release.sh $new"
  say "waiting for the build (about 20 minutes): $(gh run view "$run" --json url -q .url)"
  gh run watch "$run" --exit-status --interval 30 >/dev/null || die "the build failed: gh run view $run --log-failed. Fix it, push, then run scripts/release.sh $new"
  gh release view "v$new" >/dev/null 2>&1 || die "the build made no draft release v$new; see the run above"
fi
aab_dir=$(realpath -m ../release)
mkdir -p "$aab_dir"
gh release download "v$new" --pattern '*.aab' --dir "$aab_dir" --clobber
aab=$(ls -t "$aab_dir"/*"$new"*.aab | head -1)
[ "$state" = published ] || gh release edit "v$new" --draft=false >/dev/null
echo "GitHub: $(gh release view "v$new" --json url -q .url)"

# ---- Google Play ----
if ((can_upload)) && play upload "$aab" "$play_notes" "$track" "$new"; then exit 0; fi
echo
echo "Last step, by hand: in Play Console (https://play.google.com/console) open Jumprope Tracker > $track > Create new"
echo "release, upload $aab,"
echo "and paste $play_notes as the release notes."
exit 3

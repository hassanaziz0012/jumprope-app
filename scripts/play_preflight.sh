#!/usr/bin/env bash
# Checks what Google Play rejected us for, or asked for, before a release goes out:
# - 3.0.1 was rejected because the reviewer met the sign-in screen without an account to use, so the
#   reviewer's login must work on the live server, and the screen must say what their instructions say;
# - AI answers need a way to report them, accounts a way to delete them, and the privacy policy a live page.
# Reads the login from JUMPROPE_REVIEW_LOGIN or ../release/play-review-login.txt (never printed).
set -uo pipefail
cd "$(dirname "$(realpath "$0")")/.."

failed=0
ok() { echo "ok    $1"; }
bad() { echo "FAIL  $1"; echo "      $2"; failed=1; }
api=$(node -p 'require("./eas.json").build.production.env.EXPO_PUBLIC_API_URL')
login_file=${JUMPROPE_REVIEW_LOGIN:-../release/play-review-login.txt}

if [ ! -f "$login_file" ]; then
  bad "reviewer login" "$login_file is missing. Put the login from Play Console > App content > Sign in details there, as 'email: ...' and 'password: ...'."
else
  # The body goes through a pipe, so the password never shows up in the process list.
  status=$(node -e '
      const t = require("fs").readFileSync(process.argv[1], "utf8");
      const get = (k) => (t.match(new RegExp("^" + k + ":\\s*(.+)$", "mi")) || [])[1]?.trim();
      process.stdout.write(JSON.stringify({ email: get("email"), password: get("password") }));' "$login_file" \
    | curl -s -m 30 -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' --data-binary @- "$api/auth/signin")
  if [ "$status" = 200 ]; then ok "the reviewer's login works on $api"
  else bad "reviewer login" "sign-in answered $status. Fix the account, then update Play Console > App content > Sign in details to match."; fi
fi

if rg -q 'Sign In' app/onboarding.tsx; then ok "the first screen has the Sign In tab the reviewer is told to use"
else bad "first screen" "app/onboarding.tsx has no 'Sign In': update the reviewer's instructions in Play Console, then this check."; fi

if rg -q 'captureFeedback' components/ai/ReportAIContent.tsx && rg -q '<ReportAIContent' components/ai/AIChatBubble.tsx && rg -q '<ReportAIContent' app/digest-display.tsx; then
  ok "AI replies and digests can be reported"
else bad "reporting AI content" "Play requires it: AIChatBubble.tsx and digest-display.tsx must show ReportAIContent."; fi

if rg -q '/sync/delete-user-data' lib/sync.ts; then ok "an account can be deleted in the app"
else bad "account deletion" "Play requires a way to delete the account in the app."; fi

policy=$(rg -oN 'https://[^"]+/privacy' components/settings/AboutModal.tsx | head -1)
if [ -n "$policy" ] && [ "$(curl -s -m 30 -L -o /dev/null -w '%{http_code}' "$policy")" = 200 ]; then ok "the privacy policy is up ($policy)"
else bad "privacy policy" "${policy:-no link found in AboutModal.tsx} doesn't load."; fi

# Not visible to a script: only say so when something relevant changed.
last=$(git describe --tags --abbrev=0 --match 'v*' 2>/dev/null || true)
if [ -n "$last" ]; then
  deps() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(Object.keys(JSON.parse(s).dependencies).sort().join("\n")))'; }
  new=$(comm -13 <(git show "$last:package.json" | deps) <(deps <package.json) | paste -sd' ')
  [ -z "$new" ] || echo "note  new packages since $last: $new. If one collects or sends data, update Play Console > App content > Data safety."
fi
exit $failed

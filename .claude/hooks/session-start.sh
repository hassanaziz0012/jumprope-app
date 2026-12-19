#!/bin/bash
# Installs JS dependencies so lint, type-check and tests work in Claude Code cloud sessions.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"

# The repo is locked with bun.lock
if ! command -v bun >/dev/null; then
  npm install -g bun
fi

# Reinstall only when the lockfile, manifest or this script changed
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  bun install --frozen-lockfile
  sha256sum .claude/hooks/session-start.sh package.json bun.lock > "$hashes" || rm -f "$hashes"
fi

# Jumprope Tracker (app)

Expo / React Native app (Expo Router, SQLite, offline-first). Cloud sync and the AI coach are optional and talk to the separate `jumprope-api` backend.

## Commands
- Install: `bun install`
- Typecheck: `bun run typecheck`
- Lint: `bun run lint`
- Test: `bun run test` (default time zone) and `bun run test:tz` (New York and Karachi)
- A PNG of any screen without a phone: `scripts/screenshot.sh --help`

## Releases
CI builds the APK on every push to `master`. To release (only when asked): `scripts/release.sh --help`, with `--dry-run` first.

## Layout
- `app/` – Expo Router routes only (screens, `_layout.tsx`, `widgetTaskHandler.tsx`). Do not put shared components or hooks here; every file becomes a route.
- `components/` – reusable UI (`ai/`, `form/`, `settings/`, `sync/`, `weekly-digests/`, `workout/`).
- `hooks/` – reusable React hooks.
- `lib/` – database, models, sync, AI coach client, dates, streaks, notifications.
- `__tests__/` – Jest tests.
- `docs/archive/` – old planning docs, not current.

Import with the `@/` alias (maps to the repo root).

## Conventions
- UI must follow `styleguide.md`.
- Also follow `.agents/rules/project-guidelines.md`.
- Run typecheck, lint and `test:tz` before committing.

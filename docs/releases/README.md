# Releasing

Every push to `master` that passes the checks builds a signed APK. Download it from the run's
artifacts in the Actions tab (kept for 30 days).

To cut a release, write and commit two files, then run `scripts/release.sh` (`--help` for the options,
`--dry-run` to only check):

- `docs/releases/v<version>.md`: the GitHub release text.
- `docs/releases/v<version>-play.txt`: Google Play's "What's new", 500 characters at most.

It checks what Google Play rejected before (`scripts/play_preflight.sh`), runs the tests, bumps
`expo.version` in `app.json`, pushes, waits for CI to build the APK and AAB into a draft release,
publishes that, and sends the AAB to Google Play. Without access to the Play API it stops at the last
step and says how to upload the AAB by hand.

The build needs two repository secrets: `EXPO_TOKEN` (signing key and version code come from
Expo) and `SENTRY_AUTH_TOKEN` (source map upload).

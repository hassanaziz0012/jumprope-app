# Releasing

Every push to `master` that passes the checks builds a signed APK. Download it from the run's
artifacts in the Actions tab (kept for 30 days).

To cut a release:

1. Bump `expo.version` in `app.json`.
2. Write the changelog in `docs/releases/v<version>.md`. It becomes the GitHub release text.
3. Merge to `master`. CI builds the APK and AAB and saves a **draft** release.
4. Test the APK, edit the release title if you like, and publish the draft.
5. Upload the AAB to the Play Console.

The build needs two repository secrets: `EXPO_TOKEN` (signing key and version code come from
Expo) and `SENTRY_AUTH_TOKEN` (source map upload).

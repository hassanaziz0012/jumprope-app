# ISSUES — jumprope-app

Full-codebase audit, 2026-12-19. Research only; no code was changed. Server-side issues are in `jumprope-api/ISSUES.md`. Two of them start in the app:
- **API-1:** editing the email on the profile screen overwrites the login email.
- **API-2:** signing in on a new phone overwrites cloud workouts.

Ranked by severity and return on effort. IDs are stable: say "fix APP-1 to APP-5".

Verification: I read all of `lib/`, and two helper passes read every screen and component. I re-checked every high and medium finding against the code myself. Nothing was run on a device. Findings marked **unconfirmed** are inferred from the code only.

## Status (2026-12-19 fix round, branch `claude/sleepy-cori-d8lvwn`)
- **Fixed:** APP-1 to APP-6, APP-8 to APP-18, APP-21. App side of API-1 (read-only email), API-2 (record uuids), API-6 (approve/reject sent to server) and API-8 (rotated token saved).
- **APP-7:** Sentry config left as is (decision); only logs that printed chat text and titles were removed.
- **Fixed:** APP-19 (all duplicates merged).
- **Partly fixed:** APP-20 (package `name`/`version` and `react-dom`/`react-native-web` left alone).
- **API key sync:** `/sync/user` now sends the AI API key only when it changed since the last successful sync (flag in secure store; also set on sign-in/sign-up).

---

## APP-1 — Evening (or early-morning) workouts don't count toward today's streak or calendar
- **Location:** `lib/streaks.ts:52-56, 171-175, 229-233`, `lib/notifications.ts:355`. The pattern is `getWorkoutsByDateRange(localDateStr, localDateStr + "T23:59:59")`.
- **Severity:** high
- **Plain English:** For anyone outside the UTC time zone, a workout logged in the evening (in the Americas) or early morning (in Asia, Europe or Australia) can be missing from the streak, the weekly dots and the calendar, so the app says they skipped a day they didn't.
- **Details:**
  - Workouts are saved as UTC ISO strings (`WorkoutForm.tsx:82` `toISOString()`, `models/workout.ts:46`).
  - The streak and calendar queries compare those strings with **local** date strings.
  - **Example, New York (UTC-5):** a workout at 8 pm on Dec 19 is stored as `"2026-12-20T01:00:00.000Z"`. `calculateStreak(today)` queries `date <= "2026-12-19T23:59:59"`, which excludes it, so today shows no workout and the streak looks broken until the next day.
  - **Example, UTC+5:** a 3 am Monday workout is stored as `"…-13T22:00Z"` (Sunday). The week query starts at `"…-14"`, so Monday's dot is never filled.
  - `lib/goalTracking.ts` does it correctly: it converts local midnight to an ISO string before comparing.
  - `lib/charts.ts:84, 99` buckets workouts by UTC date (`w.date.split("T")[0]`, `d.toISOString()`), so chart bars land on the wrong day near midnight for the same reason.
- **Suggested fix:** Build range bounds as `new Date(y, m, d, 0, 0, 0).toISOString()` to `new Date(y, m, d, 23, 59, 59, 999).toISOString()`, like `getStartOfDay`/`getEndOfDay`. Share one helper across `streaks.ts`, `notifications.ts` and `charts.ts`, and bucket charts with the local `toYYYYMMDD(new Date(w.date))`. Add unit tests with `TZ=America/New_York` and `TZ=Asia/Karachi`.
- **Business logic:** no (bug fix). Users' streaks may visibly change once it is fixed.

## APP-2 — A workout with 0 calories or 0 heart rate crashes the list and detail screens
- **Location:** `app/components/WorkoutCard.tsx:68`, `app/workout/WorkoutMainStats.tsx:65`, `app/workout/HeartRateCard.tsx:22, 31`
- **Severity:** high
- **Plain English:** If someone types 0 for calories or heart rate, the history screen and that workout's page crash.
- **Details:** `{workout.calories && (<View>…)}` renders a bare `0` inside a `<View>` when calories is 0. React Native throws "Text strings must be rendered within a <Text> component". The form saves 0 because `"0"` is a truthy string (`WorkoutForm.tsx:91-97`).
- **Suggested fix:** Use `workout.calories != null && workout.calories > 0 && …` (or a ternary returning `null`) in all four places. Turn on the `react-native/no-raw-text` lint rule, or an equivalent, to catch this class of bug.

## APP-3 — The workout form accepts nonsense numbers
- **Location:** `app/components/WorkoutForm.tsx:73-99`, `app/components/form/FormDurationInput.tsx:44`
- **Severity:** high
- **Plain English:** The log-workout form lets people save things like "-500 skips", "." or "1 minute 99 seconds", which then corrupt their stats and charts.
- **Details:**
  - The only check is `totalDuration <= 0 || !totalSkips`, which only rejects an empty string.
  - `parseInt("-")` gives `NaN`, and that is saved.
  - Negative values pass, because the Android numeric keyboard allows "-".
  - An avg pace of "." becomes `NaN`, and `NaN ?? calc` keeps the `NaN` (`models/workout.ts:36-40`).
  - The seconds field allows 0-99.
  - Nothing checks that max HR ≥ avg HR.
- **Suggested fix:**
  - Add `parseNonNegative()` helpers that reject `!Number.isFinite(n) || n < 0`.
  - Require skips > 0 and seconds ≤ 59.
  - Show inline errors.
  - Also validate in `createWorkout`/`updateWorkout`, so AI-proposed workouts (`useAIChat.ts:142`) get checked too.
- **Business logic:** the allowed ranges (max BPM, max duration) are a product call, so ask first.

## APP-4 — Editing a workout keeps the old pace, and cleared fields come back
- **Location:** `app/components/WorkoutForm.tsx:56-58, 87-98`, `lib/models/workout.ts:61-87`
- **Severity:** high
- **Plain English:** After editing a workout's skips or time, the "skips per minute" stays at the old number, and erasing calories, heart rate or notes doesn't remove them.
- **Details:**
  - **Stale pace:** the edit form pre-fills `avgSkipsPerMinute` from the stored value and always sends it back. `updateWorkout` uses `workout.avgSkipsPerMinute ?? recalculated`, so the old value always wins. For example, 500 skips in 5 min edited to 1000 skips still shows 100/min.
  - **Cleared fields:** blank fields are sent as `undefined`, and `updateWorkout` does `workout.calories ?? existing.calories`, so they can't be cleared.
- **Suggested fix:** Only send `avgSkipsPerMinute` if the user changed that field (or recompute when duration or skips changed). Send `null` for cleared fields, and make `updateWorkout` treat `null` as clear and `undefined` as keep.

## APP-5 — Any "not found" reply from the server wipes the local profile
- **Location:** `lib/apiClient.ts:149-156` (`anyNotFoundIsMissingAccount = true` by default), `lib/sync.ts:35-50` (`handleAccountNotFound` → `clearUserProfile`)
- **Severity:** medium
- **Plain English:** If the server ever answers "not found" for any reason (for example a bad deploy or a renamed page), the app deletes the user's profile, AI key and settings on the phone and sends them back to sign-up.
- **Details:**
  - Every `apiClient` call treats **any** 404 as "account deleted" unless it opts out. Only `/sync/deletions` opts out.
  - `clearUserProfile()` runs `DELETE FROM user_profile`, which also removes the API key, sync token and settings.
  - A misrouted Vercel deploy would log out every user at once.
- **Suggested fix:** Make the default `false`. Only clear the account when the body says `"User account not found"`/`"User not found"`, ideally a dedicated error code from the API. Never delete the API key on this path. Ask the user to sign in again instead.
- **Business logic:** no.

## APP-6 — The user's AI API key is stored in plain text on the phone
- **Location:** `lib/database.ts:17`, `lib/models/userProfile.ts:50-63`, `app/models-and-api-keys.tsx:152-163`
- **Severity:** medium
- **Plain English:** The user's paid OpenAI/Anthropic key sits unprotected in the app's database, where phone backups or a rooted device can read it.
- **Details:**
  - `api_key TEXT` lives in SQLite.
  - No `expo-secure-store` is used anywhere (checked with `rg`).
  - The key is also sent in **every** `/sync/*` request body, because `user: userProfile` includes every column, `api_key` among them (`lib/sync.ts:99-103` and others).
- **Suggested fix:**
  - Move the key to `expo-secure-store`, migrating the existing value and nulling the column.
  - Send it only via `/sync/user` when it changes.
  - Strip `api_key`, `sync_enabled`, `last_sync` and `synced` from the `user` object sent with data syncs.
- **Business logic:** no (the stored location changes, not the behaviour).

## APP-7 — Sentry is set to collect personal data and logs, and logs include chat text
- **Location:** `app/_layout.tsx:21-30`, `app/hooks/useAIChat.ts:41`, `app/components/AIHistorySidebar.tsx:124`
- **Severity:** medium
- **Plain English:** Crash reporting is set up to send users' IP addresses and app logs to Sentry, and those logs include what people type to the AI coach. That's sensitive for a fitness/health app and may not match the privacy promise.
- **Details:** `sendDefaultPii: true, enableLogs: true`. The code also calls `console.log("Starting agent stream with text:", text)` and logs conversation titles.
- **Suggested fix:** Set `sendDefaultPii: false`, remove the logs that print user content, and check the privacy policy matches.
- **Business logic:** yes, ask what should be collected.

## APP-8 — Double-tapping "Approve" on an AI suggestion saves it twice
- **Location:** `app/hooks/useAIChat.ts:137-164`, `app/components/ai/AIToolCallCard.tsx:70-75`
- **Severity:** medium
- **Plain English:** Tapping Approve twice quickly logs the AI's suggested workout twice.
- **Details:** `status: "approved"` is set only after `await createWorkout(...)`, and the button has no in-flight guard. Each tap also starts a second `startAgentStream`.
- **Suggested fix:** Set a `processing` status synchronously before awaiting (or keep a ref of in-flight ids), disable the button while it is set, and roll back on error.

## APP-9 — Switching chats while the AI is replying mixes the old reply into the new chat
- **Location:** `app/hooks/useAIChat.ts:174-179, 221-234`
- **Severity:** medium
- **Plain English:** If the user starts a new chat or opens an old one while the AI is still answering, the old answer shows up in the wrong conversation.
- **Details:** `selectConversation`, `clearChat` and `deleteConversation` never close `eventSourceRef.current`. The old stream keeps calling `setMessages(prev => [...prev, …])` and `onConversationId`, and can overwrite the new conversation id.
- **Suggested fix:** Close the stream and clear the ref in all three functions, and ignore callbacks from older streams (use a stream-id counter).

## APP-10 — Edits made during a sync can be silently skipped
- **Location:** `lib/sync.ts:88-110` (and the same pattern for goals at `:115-136` and charts at `:167-189`)
- **Severity:** medium
- **Plain English:** If someone edits a workout at the exact moment the app is syncing, that edit may never reach the cloud.
- **Details:** The code reads unsynced rows, awaits the upload, then runs `markWorkoutsAsSynced(ids)`. An `updateWorkout` (which sets `synced = 0`) that lands during the upload is overwritten back to `synced = 1`. The window is small, but sync runs automatically 1.5 s after every app launch (`app/_layout.tsx:63-65`).
- **Suggested fix:** Mark synced only rows whose `updated_at` matches what was sent, for example `UPDATE … SET synced = 1 WHERE id = ? AND updated_at = ?`. Alternatively, use a sync version counter.

## APP-11 — Startup work isn't awaited and relies on timing
- **Location:** `app/_layout.tsx:47-51, 63-65`, `app/(tabs)/_layout.tsx:14-15`
- **Severity:** medium (race **unconfirmed** on device)
- **Plain English:** On first launch the app may try to read its database before it has finished creating it, which can cause random errors for new users.
- **Details:** `initDatabase(); scheduleStreakNotification(); scheduleWeeklyDigestNotification();` run without `await` or `.catch`. The tabs layout waits a fixed 500 ms (`await new Promise(r => setTimeout(r, 500))`) "to ensure initDatabase queues first".
- **Suggested fix:** Export a single `dbReady` promise from `lib/database.ts`. Await it before scheduling and before rendering the tabs, and add `.catch` to every fire-and-forget promise.

## APP-12 — AI consent checkboxes stay ticked after closing the dialog
- **Location:** `app/components/AIConsentModal.tsx:24-25`
- **Severity:** medium
- **Plain English:** Once someone has ticked the consent boxes, they stay ticked even after cancelling or turning AI off, so consenting again takes one tap without re-reading.
- **Details:** The `useState(false)` flags are never reset, and the modal stays mounted (`<Modal visible={visible}>`).
- **Suggested fix:** Reset both flags when `visible` becomes false.

## APP-13 — The API-keys screen can save the wrong model or key and hides sync failures
- **Location:** `app/models-and-api-keys.tsx:57-111, 162-172, 232`
- **Severity:** medium
- **Plain English:** Switching AI providers quickly can save a model or key that belongs to a different provider, and if saving to the server fails the user isn't told, so the AI coach just doesn't work later.
- **Details:**
  - `loadModels` has no stale-response guard.
  - The `isInitialMount` flag is cleared by `setTimeout(…, 100)`.
  - Changing provider keeps the old key in the field.
  - The `syncUserProfile()` boolean result is ignored before `router.back()`.
- **Suggested fix:** Add a latest-request ref, clear or confirm the key on provider change, replace the timer with an explicit "initialised" state, and toast when sync fails.

## APP-14 — The AI provider type lists providers the server doesn't support
- **Location:** `lib/models/userProfile.ts:4`
- **Severity:** low
- **Plain English:** The code claims to support AI services like DeepSeek and Mistral that the server would reject.
- **Details:** `AIProvider` includes `'DeepSeek' | 'Mistral' | 'Ollama' | 'Cohere'`, but the API's `get_llm` only handles claude, chatgpt, gemini, groq and grok.
- **Suggested fix:** Generate the type from (or check it against) the API's `/models/available` keys.

## APP-15 — The AreaChart gets `-Infinity` as its max when there's no data
- **Location:** `app/components/AreaChart.tsx:45, 67` (the fallback is commented out at `:33-36`)
- **Severity:** low (visual effect **unconfirmed**)
- **Plain English:** A new user's area charts may draw blank or broken.
- **Details:** `Math.max(...[])` returns `-Infinity`. `ChartDisplay` starts with `[]`. `BarChart.tsx:30` already guards against this.
- **Suggested fix:** Use `data.length ? Math.max(...) : 0`, and delete the commented-out block.

## APP-16 — Errors are swallowed silently in many user actions
- **Location:**
  - `WorkoutForm.tsx:108-110` (save)
  - `workout/[id].tsx:61-64` and `hooks/useWorkoutDetails.ts:44-46` (delete; the modal closes even on failure and there's no double-tap guard)
  - `charts.tsx:73-76` (chart delete, no confirmation or catch)
  - `useAIChat.ts:117-135, 227-234`
  - `sync.tsx:42-54`
  - `(tabs)/index.tsx:110-122`, `hooks/useRestDay.ts:28-44`
  - `weekly-digests/WeeklyDigestHistorySidebar.tsx:49-68` (no `catch`)
- **Severity:** low
- **Plain English:** When saving, deleting or loading fails, the app usually shows nothing, so people think it worked.
- **Suggested fix:** Wrap each in try/catch, show a toast, and roll back optimistic UI.
- **Business logic:** adding a confirmation before deleting a chart is a UX change, so ask first.

## APP-17 — Small UI bugs
- **Severity:** low
- **Plain English:** Small display glitches: wrong "Today/Yesterday" labels, the history list jumping back to the top, and buttons flashing.
- **Details:**
  - `WorkoutCard.tsx:15-21`: "Today/Yesterday/N days ago" uses 24-hour blocks, not calendar days. A future time shows "-1 days ago", because the time picker has no `maximumDate` (`FormDateTimePicker.tsx:121-128`).
  - `(tabs)/history.tsx:24-41, 80-83`: every tab focus replaces the list with "Loading…", which resets scroll and pagination.
  - `ChartDisplay.tsx:27-36`: `useEffect(…, [chart])` refetches every chart whenever any chart is added or removed (the object identity changes), and has no cancel guard.
  - `goals.tsx:45-84`: the goal input writes to the DB on every keystroke and swallows a typed decimal point ("2." becomes "2").
  - `weekly-digest.tsx:25-32, 76-89`: the "Enable AI" button flashes before the profile loads.
  - `ApiToast.tsx:94-132`: the PanResponder holds a stale `toast`, so the resumed timer always uses 3000 ms.
  - `AIHistorySidebar.tsx:130-133` and `WeeklyDigestHistorySidebar.tsx:131-134`: these read the private `(slideAnim as any)._value` behind `@ts-ignore`. Use the `.start(callback)` of the animation instead.
  - `export.tsx:38, 44`: `${w.calories || ""}` blanks real zeros. `new Date(w.date).toISOString()` throws on a bad date and aborts the whole export. Notes starting with `= + - @` aren't escaped, which allows CSV formula injection.
  - `profile.tsx:101-109`: old profile images are never deleted.
  - Digest text is passed through route params (`weekly-digest.tsx:49-52`, `digest-display.tsx:12`). Long digests could exceed limits (**unconfirmed**).

## APP-18 — Screens import shared components from inside `app/`
- **Location:** `app/components/**`, `app/hooks/**`, `app/workout/HeartRateCard.tsx`, `WorkoutMainStats.tsx`, `WorkoutDetailHeader.tsx`, `WorkoutNotFound.tsx`, `ShareWorkoutModal.tsx`
- **Severity:** low
- **Plain English:** Helper files sit in the folder the router treats as app screens, so they become reachable "pages" and produce warnings.
- **Details:** Expo Router turns every file under `app/` into a route.
- **Suggested fix:** Move them to `components/` and `hooks/` at the repo root (or `src/`), and update the imports. Update `.agents/rules/project-guidelines.md`, which says to "put all reusable components in the `components` folder".

## APP-19 — Duplicated code
- **Severity:** low
- **Plain English:** The same logic is copy-pasted in several places, so a fix in one spot misses the others. The streak date bug (APP-1) is an example.
- **Details:**
  - `toYYYYMMDD` exists in both `lib/streaks.ts:4` and `lib/notifications.ts:9`.
  - `formatDuration` and `getRelativeTime` exist in both `lib/constants.ts:34-64` and `lib/dates.ts`. Every caller imports from `dates.ts`, so the `constants.ts` copies are dead.
  - `formatDate`/`formatTime` are copied in `workout/[id].tsx:38-55`, `ShareableWorkoutCard.tsx:15-23` and `WorkoutCard.tsx:12-27`.
  - The camelCase metric-label formatter is duplicated in `AddChartModal.tsx:83-92` and `ChartDisplay.tsx:39-51`.
  - Rest-day handlers in `(tabs)/index.tsx:101-131` duplicate `hooks/useRestDay.ts`.
  - The day-circle UI is duplicated in `StreakCalendar.tsx` and `WeeklyStreak.tsx`.
  - Structure and styles are duplicated in `ShareableLifetimeCard.tsx` and `ShareableWorkoutCard.tsx`, and in `AreaChart.tsx` and `BarChart.tsx`.
  - The CSV and JSON export flows are duplicated in `export.tsx`.
  - `lib/aiCoach/ask.ts` and `lib/aiCoach/weeklyDigest.ts` have near-identical SSE handling. Extract `openAgentStream(url, body, callbacks)`.
- **Suggested fix:** Consolidate into `lib/dates.ts` and shared components or hooks.

## APP-20 — Dead code and unused dependencies
- **Severity:** low
- **Plain English:** Leftover code and libraries that nothing uses make the app bigger and harder to work on.
- **Details (verified with `rg`):**
  - `lib/goalTracking.ts:35-128`: `trackGoals` only `console.log`s, yet runs up to 6 queries after every save (`WorkoutForm.tsx:101-107`).
  - `lib/streaks.ts:122-138`: `getStreakLastWeek`, `getStreakLastMonth` and `getStreakLast90Days` are unused.
  - `lib/models/userProfile.ts:2`: unused `expo-crypto` import.
  - `app/models-and-api-keys.tsx:54-55, 83-84`: `initialProviderRef` and `initialApiKeyRef` are written but never read.
  - `app/hooks/useAIChat.ts:240-241`: `conversationId` and `startAgentStream` are returned but never used.
  - `AIHistorySidebar.tsx:32, 67`: `conversations` state is set but never read.
  - `workout/[id].tsx:5-6`: unused `Modal` and `Pressable`. `RestDayModal.tsx:16-19`: unused `date` prop.
  - `(tabs)/settings.tsx:11-23`: `lib/database` is imported twice.
  - Empty `WIDGET_DELETED`/`WIDGET_CLICK` cases in `widgetTaskHandler.tsx:27-35`.
  - `package.json`:
    - `eas-cli` and `@expo/ngrok` are in `dependencies`. They are dev tools, so move them to `devDependencies` or remove them.
    - The `reset-project` script points to `scripts/reset-project.js`, which doesn't exist.
    - The name is `"expo-template-default"` and the `"version"` is the Expo template's.
    - `react-dom` and `react-native-web` are only needed if web is a target.
- **Suggested fix:** Delete them. Enable `@typescript-eslint/no-unused-vars` and `import/no-unused-modules` (or run `knip`) in `npm run lint` so this is caught automatically.

## APP-21 — Agent-facing and planning docs are stale or contradictory
- **Location:** `README.md`, `.agents/rules/project-guidelines.md`, `next-steps.md`, `jumprope-app-plan.md`, `styleguide.md`
- **Severity:** low
- **Plain English:** The project notes that AI helpers read are out of date or contradict the app, so they can mislead whoever works on it next.
- **Details:**
  - `README.md` says "No accounts, no cloud sync" while the app has accounts, cloud sync and an AI coach. It should say these are optional and off by default, as the API README does.
  - `next-steps.md` is an empty checklist (`- [ ]`). Delete it.
  - `jumprope-app-plan.md` (559 lines) is the Dec 2025 planning draft. Its stack choices are not what was built (React Navigation, Victory/Skia, Zustand/Jotai, WatermelonDB, UUID ids), and agents may follow it. Archive it, or cut it to a short "decisions" section.
  - `.agents/rules/project-guidelines.md` is fine, but it points to a `components` folder that is actually `app/components` (see APP-18). The rule "follow styleguide.md" could be partly enforced mechanically: export the palette and spacing from a `theme.ts`, and add a lint rule banning raw hex colours in `StyleSheet.create`.
  - The repo has no `CLAUDE.md`/`AGENTS.md` describing how to lint, type-check or test. There are no tests at all, so add `tsc --noEmit` and `expo lint` to a CI workflow. Several bugs above (APP-2's raw text, unused vars) are exactly what lint and type rules catch.
- **Suggested fix:** As above.

---

## Not covered
- Nothing was run on a device or emulator. There are no tests in this repo, and `tsc` is not installed in this environment, so the type and unused-import findings come from reading the code.
- Only skimmed: style blocks throughout, the lower JSX halves of `onboarding.tsx`, `profile.tsx` and `models-and-api-keys.tsx`, `AIChatHeader`, `AIPromptSuggestions`, `AIStatusMessage`, `AIErrorMessage`, `ShareLifetimeModal`, `AboutModal`.
- The Android widget runtime, notification delivery and EAS build or update configuration.
- No dependency vulnerability scan was run.

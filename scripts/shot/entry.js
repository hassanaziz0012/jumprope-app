// Entry point of the screenshot build (scripts/screenshot.sh): fills an empty database with made-up
// workouts through the app's own code, then starts the app.
import * as SQLite from "expo-sqlite";

async function seed() {
    // The app opens its database synchronously, which in a browser only works once the database's
    // worker is running. Starting it this way waits for that.
    await SQLite.openDatabaseAsync("warmup.db");
    const { addChart, createWorkout, dbReady, getWorkouts, saveAuthUserProfile, updateGoal } = require("./lib/database");
    await dbReady();
    if (new URLSearchParams(window.location.search).has("fresh") || (await getWorkouts(1)).length) return;
    await saveAuthUserProfile({ name: "Sam", email: "sam@example.com", syncToken: "sample", syncEnabled: false });
    await updateGoal("daily_skips", 1500);
    await updateGoal("weekly_workouts", 5);
    const day = 24 * 60 * 60 * 1000;
    for (let n = 20; n >= 0; n--) {
        if (n % 7 === 4) continue;
        await createWorkout({
            date: new Date(Date.now() - n * day - 60 * 60 * 1000).toISOString(),
            duration: 600 + ((n * 97) % 420),
            totalSkips: 1150 + (20 - n) * 25 + ((n * 131) % 200),
            trips: (n * 5) % 9,
            calories: 120 + ((n * 17) % 60),
            heartRateAvg: 138 + (n % 9),
            heartRateMax: 162 + (n % 11),
            notes: n % 6 === 0 ? "Felt good. Tried double unders." : null,
        });
    }
    await addChart({ metric: "totalSkips", timeRange: "7d", type: "bar" });
}

seed()
    .catch((e) => console.error("SHOT seed failed:", e))
    .finally(() => require("expo-router/entry"));

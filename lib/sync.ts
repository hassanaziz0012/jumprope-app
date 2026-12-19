import {
    getUserProfile,
    getUnsyncedWorkouts,
    markWorkoutsAsSynced,
    getUnsyncedGoals,
    markGoalAsSynced,
    getUnsyncedRestDays,
    markRestDaysAsSynced,
    getUnsyncedCharts,
    markChartsAsSynced,
    setLastSync,
    setSyncEnabled,
    clearUserProfile,
    recordUploads,
    getPendingDeletions,
    removePendingDeletions,
    forgetAccountSyncHistory,
    isApiKeyPending,
    clearApiKeyPending,
    type UserProfile,
} from "./database";
import { setSyncState } from "./syncState";
import { apiClient, authHeaders } from "./apiClient";
import { showToast } from "./toastState";
import { router } from "expo-router";

let isRedirectingToOnboarding = false;

/**
 * The `user` object sent along with data syncs. Account fields (email, login state)
 * and the API key are never part of it: the key travels only in /sync/user.
 */
export function userForDataSync(profile: UserProfile) {
    const { email, api_key, sync_enabled, last_sync, synced, ...rest } = profile;
    return rest;
}

/** Body for /sync/user: the profile without the email (read-only in the app) and local-only flags. */
export function userForProfileSync(profile: UserProfile, includeApiKey = true) {
    const { email, sync_enabled, last_sync, synced, api_key, ...rest } = profile;
    // The server writes only the fields it receives, so omitting the key keeps the stored one
    return includeApiKey ? { ...rest, api_key } : rest;
}

export function isUserNotFoundError(error: any): boolean {
    return (
        error?.status === 404 ||
        (typeof error?.message === "string" &&
            (error.message.includes("User account not found") ||
                error.message.includes("User not found")))
    );
}

export async function handleAccountNotFound() {
    if (isRedirectingToOnboarding) return;
    isRedirectingToOnboarding = true;

    try {
        // The AI key stays in secure storage, so signing in again does not lose it
        await clearUserProfile({ keepApiKey: true });
        showToast("User account not found. Please sign up or log in.", "error", 4000);
        router.replace("/onboarding" as any);
    } catch (e) {
        console.error("Error redirecting to onboarding:", e);
    } finally {
        setTimeout(() => {
            isRedirectingToOnboarding = false;
        }, 3000);
    }
}

// Each step resolves to false if its data did not reach the server. A missing
// profile counts as failure: a failed step can clear the account mid-sync.

/**
 * Remove the server copies of workouts, charts and rest days deleted on the phone.
 * Runs before the uploads, so a rest day that was re-created is added back.
 */
export async function syncDeletions(): Promise<boolean> {
    const userProfile = await getUserProfile();
    if (!userProfile?.sync_token) return false;

    const pending = await getPendingDeletions(userProfile.sync_token);
    if (pending.length === 0) return true;

    const keys = (entity: string) => pending.filter((p) => p.entity === entity).map((p) => p.key);

    const uuids = (entity: string) =>
        pending.filter((p) => p.entity === entity && p.uuid).map((p) => p.uuid as string);

    const res = await apiClient("/sync/deletions", {
        headers: authHeaders(userProfile.sync_token),
        body: {
            workouts: keys("workout").map(Number),
            charts: keys("chart").map(Number),
            workout_uuids: uuids("workout"),
            chart_uuids: uuids("chart"),
            rest_days: keys("rest_day"),
        },
        suppressToast: true,
        anyNotFoundIsMissingAccount: false,
    });

    if (res === null) return false;
    await removePendingDeletions(pending.map((p) => p.id));
    console.log("Deletions synced successfully.");
    return true;
}

/**
 * Synchronize all workouts to the backend API.
 */
export async function syncWorkouts(): Promise<boolean> {
    const userProfile = await getUserProfile();
    if (!userProfile?.sync_token) return false;

    const workouts = await getUnsyncedWorkouts();
    if (workouts.length === 0) return true;

    const workoutIds = workouts.map((w) => w.id);
    await recordUploads("workout", workoutIds, userProfile.sync_token);

    const res = await apiClient("/sync/workouts", {
        body: {
            user: userForDataSync(userProfile),
            data: workouts,
        },
        suppressToast: true,
    });

    if (res === null) return false;
    await markWorkoutsAsSynced(workouts);
    console.log("Workouts synced successfully.");
    return true;
}

/**
 * Synchronize all goals to the backend API.
 */
export async function syncGoals(): Promise<boolean> {
    const userProfile = await getUserProfile();
    if (!userProfile) return false;

    const goals = await getUnsyncedGoals();
    if (!goals) return true;

    const goalsList = [goals];

    const res = await apiClient("/sync/goals", {
        body: {
            user: userForDataSync(userProfile),
            data: goalsList,
        },
        suppressToast: true,
    });

    if (res === null) return false;
    await markGoalAsSynced(goals.id, goals.updated_at);
    console.log("Goals synced successfully.");
    return true;
}

/**
 * Synchronize rest days to the backend API.
 */
export async function syncRestDays(): Promise<boolean> {
    const userProfile = await getUserProfile();
    if (!userProfile) return false;

    const restDays = await getUnsyncedRestDays();
    if (restDays.length === 0) return true;

    const restDaysList = restDays.map((date) => ({ date }));

    const res = await apiClient("/sync/rest-days", {
        body: {
            user: userForDataSync(userProfile),
            data: restDaysList,
        },
        suppressToast: true,
    });

    if (res === null) return false;
    await markRestDaysAsSynced(restDays);
    console.log("Rest days synced successfully.");
    return true;
}

/**
 * Synchronize charts to the backend API.
 */
export async function syncCharts(): Promise<boolean> {
    const userProfile = await getUserProfile();
    if (!userProfile?.sync_token) return false;

    const charts = await getUnsyncedCharts();
    if (charts.length === 0) return true;

    const chartIds = charts.map((c) => c.id);
    await recordUploads("chart", chartIds, userProfile.sync_token);

    const res = await apiClient("/sync/charts", {
        body: {
            user: userForDataSync(userProfile),
            data: charts,
        },
        suppressToast: true,
    });

    if (res === null) return false;
    await markChartsAsSynced(chartIds);
    console.log("Charts synced successfully.");
    return true;
}

/**
 * Synchronize user profile settings to the backend API.
 */
export async function syncUserProfile(): Promise<boolean> {
    const userProfile = await getUserProfile();
    if (!userProfile) return false;

    const sendKey = await isApiKeyPending();
    const res = await apiClient("/sync/user", {
        body: userForProfileSync(userProfile, sendKey),
        suppressToast: true,
    });

    if (res === null) return false;
    if (sendKey) await clearApiKeyPending();
    console.log("User profile synced successfully.");
    return true;
}

let activeSync: Promise<void> | null = null;
let syncAgain = false;
let clearMessageTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Run all synchronization operations. Only one runs at a time, so an upload
 * cannot land after the deletion of the same record. A call made during a run
 * makes it run once more.
 */
export function runSync(): Promise<void> {
    if (activeSync) {
        syncAgain = true;
        return activeSync;
    }
    activeSync = (async () => {
        do {
            syncAgain = false;
            await performSync();
        } while (syncAgain);
    })().finally(() => {
        activeSync = null;
    });
    return activeSync;
}

async function performSync() {
    console.log("Starting full sync...");
    const userProfile = await getUserProfile();
    if (!userProfile || !userProfile.sync_enabled) {
        console.log("Sync disabled or no user profile.");
        return;
    }

    clearTimeout(clearMessageTimer);
    setSyncState(true, "SYNCING...");

    let succeeded = true;
    const steps = [syncUserProfile, syncDeletions, syncWorkouts, syncGoals, syncRestDays, syncCharts];
    for (const step of steps) {
        try {
            // Keep going after a failure so the other data still syncs
            if (!(await step())) succeeded = false;
        } catch (e) {
            console.error("Sync step failed:", e);
            succeeded = false;
        }
    }

    if (succeeded) {
        await setLastSync(new Date().toISOString());
    }
    const message = succeeded ? "Sync Completed!" : "Sync failed. Will retry next sync.";
    console.log(message);
    setSyncState(false, message);
    clearMessageTimer = setTimeout(() => setSyncState(false, ""), succeeded ? 2000 : 4000);
}

/**
 * Delete all user data from the backend API.
 */
export async function deleteUserData(): Promise<any> {
    const userProfile = await getUserProfile();
    if (!userProfile || !userProfile.sync_token) {
        return null;
    }

    // Throws on failure, so the caller never clears local data for a deletion that did not happen
    const result = await apiClient("/sync/delete-user-data", {
        method: "DELETE",
        headers: authHeaders(userProfile.sync_token),
        suppressToast: true,
        throwOnError: true,
        timeoutMs: 30000,
    });
    await forgetAccountSyncHistory(userProfile.sync_token);
    return result;
}

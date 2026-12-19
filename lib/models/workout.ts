import { db } from "../database";
import * as Crypto from "expo-crypto";
import { scheduleStreakNotification } from "../notifications";
import { validateWorkoutNumbers } from "../workoutValidation";

export interface Workout {
    id: number;
    uuid: string | null;
    date: string;
    duration: number; // in seconds
    total_skips: number;
    avg_skips_per_minute: number;
    trips: number;
    calories: number | null;
    heart_rate_avg: number | null;
    heart_rate_max: number | null;
    notes: string | null;
    synced: number;
    updated_at: string;
    created_at: string;
}

/**
 * Optional fields accept null as well as undefined. On create both mean "not set".
 * On update, undefined keeps the stored value and null clears it.
 */
export interface CreateWorkoutInput {
    date?: string;
    duration: number; // in seconds
    totalSkips: number;
    avgSkipsPerMinute?: number | null; // auto-calculated if not provided
    trips?: number | null;
    calories?: number | null;
    heartRateAvg?: number | null;
    heartRateMax?: number | null;
    notes?: string | null;
}

export type UpdateWorkoutInput = Partial<CreateWorkoutInput>;

/** Picks the new value: undefined keeps the existing one, null clears it. */
function pick<T>(next: T | null | undefined, existing: T | null): T | null {
    return next === undefined ? existing : next;
}

export async function createWorkout(
    workout: CreateWorkoutInput
): Promise<number> {
    const problem = validateWorkoutNumbers(workout);
    if (problem) throw new Error(problem);

    // Auto-calculate avgSkipsPerMinute if not provided
    const avgSkipsPerMinute =
        workout.avgSkipsPerMinute ??
        (workout.duration > 0
            ? (workout.totalSkips / workout.duration) * 60
            : 0);

    const result = await db.runAsync(
        `INSERT INTO workout (uuid, date, duration, total_skips, avg_skips_per_minute, trips, calories, heart_rate_avg, heart_rate_max, notes) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            Crypto.randomUUID(),
            workout.date ?? new Date().toISOString(),
            workout.duration,
            workout.totalSkips,
            avgSkipsPerMinute,
            workout.trips ?? 0,
            workout.calories ?? null,
            workout.heartRateAvg ?? null,
            workout.heartRateMax ?? null,
            workout.notes ?? null,
        ]
    );
    await scheduleStreakNotification();
    return result.lastInsertRowId;
}

export async function updateWorkout(
    id: number,
    workout: UpdateWorkoutInput
): Promise<void> {
    const existing = await getWorkout(id);
    if (!existing) {
        throw new Error(`Workout with id ${id} not found`);
    }

    // Merge existing with updates: undefined keeps, null clears (where optional)
    const updated = {
        date: workout.date ?? existing.date,
        duration: workout.duration ?? existing.duration,
        totalSkips: workout.totalSkips ?? existing.total_skips,
        trips: workout.trips ?? existing.trips,
        calories: pick(workout.calories, existing.calories),
        heartRateAvg: pick(workout.heartRateAvg, existing.heart_rate_avg),
        heartRateMax: pick(workout.heartRateMax, existing.heart_rate_max),
        notes: pick(workout.notes, existing.notes),
    };

    // Keep the stored pace unless a new one is given, or the duration or skips changed
    const recalculated =
        updated.duration > 0 ? (updated.totalSkips / updated.duration) * 60 : 0;
    const paceInputsChanged =
        updated.duration !== existing.duration ||
        updated.totalSkips !== existing.total_skips;
    const avgSkipsPerMinute =
        workout.avgSkipsPerMinute ??
        (paceInputsChanged || workout.avgSkipsPerMinute === null
            ? recalculated
            : existing.avg_skips_per_minute ?? recalculated);

    const problem = validateWorkoutNumbers({
        ...updated,
        avgSkipsPerMinute,
    });
    if (problem) throw new Error(problem);

    await db.runAsync(
        `UPDATE workout SET 
            date = ?, duration = ?, total_skips = ?, avg_skips_per_minute = ?, 
            trips = ?, calories = ?, heart_rate_avg = ?, heart_rate_max = ?, notes = ?, synced = 0, updated_at = ?
         WHERE id = ?`,
        [
            updated.date,
            updated.duration,
            updated.totalSkips,
            avgSkipsPerMinute,
            updated.trips,
            updated.calories,
            updated.heartRateAvg,
            updated.heartRateMax,
            updated.notes,
            new Date().toISOString(),
            id,
        ]
    );
    await scheduleStreakNotification();
}

export async function deleteWorkout(id: number): Promise<void> {
    await db.runAsync("DELETE FROM workout WHERE id = ?", [id]);
    await scheduleStreakNotification();
}

// Used for export
export async function getAllWorkouts(): Promise<Workout[]> {
    return await db.getAllAsync<Workout>(
        "SELECT * FROM workout ORDER BY date DESC"
    );
}

export async function getWorkouts(limit = 50, offset = 0): Promise<Workout[]> {
    return await db.getAllAsync<Workout>(
        "SELECT * FROM workout ORDER BY date DESC LIMIT ? OFFSET ?",
        [limit, offset]
    );
}

export async function getWorkout(id: number): Promise<Workout | null> {
    const result = await db.getFirstAsync<Workout>(
        "SELECT * FROM workout WHERE id = ?",
        [id]
    );
    return result ?? null;
}

export async function getRecentWorkouts(days = 7): Promise<Workout[]> {
    return await db.getAllAsync<Workout>(
        `SELECT * FROM workout 
         WHERE date >= datetime('now', '-' || ? || ' days') 
         ORDER BY date DESC`,
        [days]
    );
}

export async function getWorkoutsByDateRange(
    startDate: string,
    endDate: string
): Promise<Workout[]> {
    return await db.getAllAsync<Workout>(
        `SELECT * FROM workout 
         WHERE date >= ? AND date <= ? 
         ORDER BY date DESC`,
        [startDate, endDate]
    );
}

export async function getUnsyncedWorkouts(): Promise<Workout[]> {
    return await db.getAllAsync<Workout>(
        "SELECT * FROM workout WHERE synced = 0 ORDER BY date DESC"
    );
}

/**
 * Marks uploaded rows as synced, but only if they were not edited since they were read,
 * so an edit made during the upload stays queued for the next sync.
 */
export async function markWorkoutsAsSynced(
    sent: { id: number; updated_at: string | null }[]
): Promise<void> {
    for (const w of sent) {
        await db.runAsync(
            "UPDATE workout SET synced = 1 WHERE id = ? AND updated_at IS ?",
            [w.id, w.updated_at ?? null]
        );
    }
}

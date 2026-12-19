import { db } from "../database";

export interface PendingDeletion {
    id: number;
    entity: "workout" | "chart" | "rest_day";
    key: string; // local id, or the date for a rest day
    uuid: string | null; // record uuid (workouts and charts), when it had one
}

/** Call before uploading: a request that times out may still have been saved. */
export async function recordUploads(
    entity: "workout" | "chart",
    ids: number[],
    syncToken: string
): Promise<void> {
    for (const id of ids) {
        await db.runAsync(
            "INSERT OR REPLACE INTO sync_uploads (entity, key, sync_token) VALUES (?, ?, ?)",
            [entity, String(id), syncToken]
        );
    }
}

export async function getPendingDeletions(syncToken: string): Promise<PendingDeletion[]> {
    return await db.getAllAsync<PendingDeletion>(
        "SELECT id, entity, key, uuid FROM pending_deletions WHERE sync_token = ? ORDER BY id",
        [syncToken]
    );
}

export async function removePendingDeletions(ids: number[]): Promise<void> {
    if (ids.length === 0) return;
    const placeholders = ids.map(() => "?").join(",");
    await db.runAsync(`DELETE FROM pending_deletions WHERE id IN (${placeholders})`, ids);
}

/** For when the account and its server data no longer exist. */
export async function forgetAccountSyncHistory(syncToken: string): Promise<void> {
    await db.runAsync("DELETE FROM pending_deletions WHERE sync_token = ?", [syncToken]);
    await db.runAsync("DELETE FROM sync_uploads WHERE sync_token = ?", [syncToken]);
}

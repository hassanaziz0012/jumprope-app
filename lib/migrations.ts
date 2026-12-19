import * as SQLite from "expo-sqlite";
import * as Crypto from "expo-crypto";

// Array of migration functions. Index in the array corresponds to the database version
// it targets.
// e.g., index 0 = Version 1 migration (moving from Version 0 to Version 1)
const MIGRATIONS = [
    // Version 1: Add ai_enabled to user_profile
    async (db: SQLite.SQLiteDatabase) => {
        const userInfo = await db.getAllAsync<{ name: string }>(
            "PRAGMA table_info(user_profile)"
        );
        if (!userInfo.some((col) => col.name === "ai_enabled")) {
            await db.execAsync(
                "ALTER TABLE user_profile ADD COLUMN ai_enabled INTEGER DEFAULT 0;"
            );
        }
    },
    // Version 2: Add synced to all tables
    async (db: SQLite.SQLiteDatabase) => {
        const tables = ["user_profile", "workout", "goals", "rest_days", "charts"];
        for (const table of tables) {
            const tableInfo = await db.getAllAsync<{ name: string }>(
                `PRAGMA table_info(${table})`
            );
            if (!tableInfo.some((col) => col.name === "synced")) {
                await db.execAsync(
                    `ALTER TABLE ${table} ADD COLUMN synced INTEGER DEFAULT 0;`
                );
            }
        }
    },
    // Version 3: Add sync settings to user_profile
    async (db: SQLite.SQLiteDatabase) => {
        const userInfo = await db.getAllAsync<{ name: string }>(
            "PRAGMA table_info(user_profile)"
        );
        if (!userInfo.some((col) => col.name === "sync_enabled")) {
            await db.execAsync(
                "ALTER TABLE user_profile ADD COLUMN sync_enabled INTEGER DEFAULT 0;"
            );
        }
        if (!userInfo.some((col) => col.name === "last_sync")) {
            await db.execAsync(
                "ALTER TABLE user_profile ADD COLUMN last_sync TEXT;"
            );
        }
    },
    // Version 4: Add sync_token to user_profile
    async (db: SQLite.SQLiteDatabase) => {
        const userInfo = await db.getAllAsync<{ name: string }>(
            "PRAGMA table_info(user_profile)"
        );
        if (!userInfo.some((col) => col.name === "sync_token")) {
            await db.execAsync(
                "ALTER TABLE user_profile ADD COLUMN sync_token TEXT;"
            );
            // Populate sync_token for existing profiles
            const users = await db.getAllAsync<{ id: number }>(
                "SELECT id FROM user_profile WHERE sync_token IS NULL"
            );
            for (const user of users) {
                await db.runAsync(
                    "UPDATE user_profile SET sync_token = ? WHERE id = ?",
                    [Crypto.randomUUID(), user.id]
                );
            }
            // Create a unique index instead of adding UNIQUE constraint to column directly
            await db.execAsync(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profile_sync_token ON user_profile(sync_token);"
            );
        }
    },
    // Version 5: Add updated_at to workout
    async (db: SQLite.SQLiteDatabase) => {
        const tableInfo = await db.getAllAsync<{ name: string }>(
            "PRAGMA table_info(workout)"
        );
        if (!tableInfo.some((col) => col.name === "updated_at")) {
            await db.execAsync(
                "ALTER TABLE workout ADD COLUMN updated_at TEXT;"
            );
            await db.execAsync(
                "UPDATE workout SET updated_at = date;"
            );
        }
    },
    // Version 6: Add notification_settings table
    async (db: SQLite.SQLiteDatabase) => {
        await db.execAsync(`
            CREATE TABLE IF NOT EXISTS notification_settings (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              user_id INTEGER NOT NULL,
              streaks INTEGER DEFAULT 1,
              motivation INTEGER DEFAULT 1,
              weekly_summary_digest INTEGER DEFAULT 1,
              updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
        `);
        // Create default notification settings for existing users
        const users = await db.getAllAsync<{ id: number }>(
            "SELECT id FROM user_profile"
        );
        for (const user of users) {
             const existing = await db.getFirstAsync(
                 "SELECT id FROM notification_settings WHERE user_id = ?",
                 [user.id]
             );
             if (!existing) {
                 await db.runAsync(
                     "INSERT INTO notification_settings (user_id) VALUES (?)",
                     [user.id]
                 );
             }
        }
    },
    // Version 7: Add ai_provider and api_key to user_profile
    async (db: SQLite.SQLiteDatabase) => {
        const userInfo = await db.getAllAsync<{ name: string }>(
            "PRAGMA table_info(user_profile)"
        );
        if (!userInfo.some((col) => col.name === "ai_provider")) {
            await db.execAsync(
                "ALTER TABLE user_profile ADD COLUMN ai_provider TEXT;"
            );
        }
        if (!userInfo.some((col) => col.name === "api_key")) {
            await db.execAsync(
                "ALTER TABLE user_profile ADD COLUMN api_key TEXT;"
            );
        }
    },
    // Version 8: Add ai_model to user_profile
    async (db: SQLite.SQLiteDatabase) => {
        const userInfo = await db.getAllAsync<{ name: string }>(
            "PRAGMA table_info(user_profile)"
        );
        if (!userInfo.some((col) => col.name === "ai_model")) {
            await db.execAsync(
                "ALTER TABLE user_profile ADD COLUMN ai_model TEXT;"
            );
        }
    },
    // Version 9: Queue deletions so sync can remove the server copies.
    // sync_uploads records which account each workout and chart was sent to, so
    // deleting a row that never left the phone cannot remove a server record that
    // happens to have the same local id. Triggers cover every delete path.
    async (db: SQLite.SQLiteDatabase) => {
        await db.execAsync(`
            CREATE TABLE IF NOT EXISTS sync_uploads (
              entity TEXT NOT NULL,
              key TEXT NOT NULL,
              sync_token TEXT NOT NULL,
              PRIMARY KEY (entity, key)
            );

            CREATE TABLE IF NOT EXISTS pending_deletions (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              entity TEXT NOT NULL,
              key TEXT NOT NULL,
              sync_token TEXT NOT NULL,
              UNIQUE (entity, key, sync_token)
            );

            CREATE TRIGGER IF NOT EXISTS queue_workout_deletion AFTER DELETE ON workout
            BEGIN
              INSERT OR IGNORE INTO pending_deletions (entity, key, sync_token)
                SELECT entity, key, sync_token FROM sync_uploads
                WHERE entity = 'workout' AND key = CAST(OLD.id AS TEXT);
              DELETE FROM sync_uploads WHERE entity = 'workout' AND key = CAST(OLD.id AS TEXT);
            END;

            CREATE TRIGGER IF NOT EXISTS queue_chart_deletion AFTER DELETE ON charts
            BEGIN
              INSERT OR IGNORE INTO pending_deletions (entity, key, sync_token)
                SELECT entity, key, sync_token FROM sync_uploads
                WHERE entity = 'chart' AND key = CAST(OLD.id AS TEXT);
              DELETE FROM sync_uploads WHERE entity = 'chart' AND key = CAST(OLD.id AS TEXT);
            END;

            -- A rest day is identified by its date on the server
            CREATE TRIGGER IF NOT EXISTS queue_rest_day_deletion AFTER DELETE ON rest_days
            BEGIN
              INSERT OR IGNORE INTO pending_deletions (entity, key, sync_token)
                SELECT 'rest_day', OLD.date, sync_token FROM user_profile
                WHERE sync_token IS NOT NULL LIMIT 1;
            END;

            CREATE TRIGGER IF NOT EXISTS cancel_rest_day_deletion AFTER INSERT ON rest_days
            BEGIN
              DELETE FROM pending_deletions WHERE entity = 'rest_day' AND key = NEW.date;
            END;

            -- Rows from before this version may already be on the server if they are
            -- marked synced or a sync has ever run
            INSERT OR IGNORE INTO sync_uploads (entity, key, sync_token)
              SELECT 'workout', CAST(w.id AS TEXT), u.sync_token FROM workout w, user_profile u
              WHERE u.sync_token IS NOT NULL AND (w.synced = 1 OR u.last_sync IS NOT NULL);

            INSERT OR IGNORE INTO sync_uploads (entity, key, sync_token)
              SELECT 'chart', CAST(c.id AS TEXT), u.sync_token FROM charts c, user_profile u
              WHERE u.sync_token IS NOT NULL AND (c.synced = 1 OR u.last_sync IS NOT NULL);
        `);
    },
    // Version 10: Client-generated uuid for workouts, goals and charts, so a new install
    // can never be mistaken for another one's rows on the server. Existing rows get random
    // uuids; the app keeps sending the local id too, so the server can link rows that were
    // synced before under the legacy id-based identity.
    async (db: SQLite.SQLiteDatabase) => {
        for (const table of ["workout", "goals", "charts"]) {
            const info = await db.getAllAsync<{ name: string }>(
                `PRAGMA table_info(${table})`
            );
            if (!info.some((col) => col.name === "uuid")) {
                await db.execAsync(`ALTER TABLE ${table} ADD COLUMN uuid TEXT;`);
            }
            const rows = await db.getAllAsync<{ id: number }>(
                `SELECT id FROM ${table} WHERE uuid IS NULL`
            );
            for (const row of rows) {
                await db.runAsync(`UPDATE ${table} SET uuid = ? WHERE id = ?`, [
                    Crypto.randomUUID(),
                    row.id,
                ]);
            }
            await db.execAsync(
                `CREATE UNIQUE INDEX IF NOT EXISTS idx_${table}_uuid ON ${table}(uuid);`
            );
        }
    },
    // Version 11: Remember the uuid of deleted workouts and charts, so the server copy is
    // found by uuid (local ids can collide across installs).
    async (db: SQLite.SQLiteDatabase) => {
        const info = await db.getAllAsync<{ name: string }>(
            "PRAGMA table_info(pending_deletions)"
        );
        if (!info.some((col) => col.name === "uuid")) {
            await db.execAsync("ALTER TABLE pending_deletions ADD COLUMN uuid TEXT;");
        }
        await db.execAsync(`
            DROP TRIGGER IF EXISTS queue_workout_deletion;
            DROP TRIGGER IF EXISTS queue_chart_deletion;

            CREATE TRIGGER queue_workout_deletion AFTER DELETE ON workout
            BEGIN
              INSERT OR IGNORE INTO pending_deletions (entity, key, sync_token, uuid)
                SELECT entity, key, sync_token, OLD.uuid FROM sync_uploads
                WHERE entity = 'workout' AND key = CAST(OLD.id AS TEXT);
              DELETE FROM sync_uploads WHERE entity = 'workout' AND key = CAST(OLD.id AS TEXT);
            END;

            CREATE TRIGGER queue_chart_deletion AFTER DELETE ON charts
            BEGIN
              INSERT OR IGNORE INTO pending_deletions (entity, key, sync_token, uuid)
                SELECT entity, key, sync_token, OLD.uuid FROM sync_uploads
                WHERE entity = 'chart' AND key = CAST(OLD.id AS TEXT);
              DELETE FROM sync_uploads WHERE entity = 'chart' AND key = CAST(OLD.id AS TEXT);
            END;
        `);
    },
];

export async function runMigrations(db: SQLite.SQLiteDatabase) {
    let currentMigrationIndex = -1;
    try {
        let response = await db.getFirstAsync<{ user_version: number }>(
            "PRAGMA user_version"
        );
        let currentDbVersion = response?.user_version ?? 0;

        if (currentDbVersion >= MIGRATIONS.length) {
            console.log("Database is up to date");
            return;
        }

        console.log(
            `Running database migrations from version ${currentDbVersion} to ${MIGRATIONS.length}...`
        );

        // Run all pending migrations sequentially
        for (let i = currentDbVersion; i < MIGRATIONS.length; i++) {
            currentMigrationIndex = i;
            console.log(`Applying migration ${i + 1}...`);
            await MIGRATIONS[i](db);
        }

        // Update the database version to match the number of migrations applied
        await db.execAsync(`PRAGMA user_version = ${MIGRATIONS.length}`);
        console.log("Database migrations completed successfully");
    } catch (e) {
        if (currentMigrationIndex >= 0) {
            console.error(`Error migrating database on migration ${currentMigrationIndex + 1}:`, e);
        } else {
            console.error("Error migrating database:", e);
        }
        throw e;
    }
}

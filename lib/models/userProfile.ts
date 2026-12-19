import { db } from "../database";
import * as SecureStore from "expo-secure-store";

// Providers the server supports (its get_llm handles claude, chatgpt, gemini, groq, grok)
export type AIProvider = 'Claude' | 'ChatGPT' | 'Gemini' | 'Groq' | 'Grok';

// The user's AI API key lives in the device keychain/keystore, not in SQLite
const API_KEY_STORE_KEY = "jumprope_ai_api_key";

// "1" while the stored key (or its removal) has not yet reached /sync/user
const API_KEY_PENDING_STORE_KEY = "jumprope_ai_api_key_pending";

/** True when the API key changed since the last successful /sync/user. */
export async function isApiKeyPending(): Promise<boolean> {
    try {
        return (await SecureStore.getItemAsync(API_KEY_PENDING_STORE_KEY)) === "1";
    } catch (e) {
        console.error("Failed to read API key sync flag:", e);
        return true; // fail safe: send the key rather than risk losing a change
    }
}

export async function markApiKeyPending(): Promise<void> {
    try {
        await SecureStore.setItemAsync(API_KEY_PENDING_STORE_KEY, "1");
    } catch (e) {
        console.error("Failed to set API key sync flag:", e);
    }
}

export async function clearApiKeyPending(): Promise<void> {
    try {
        await SecureStore.deleteItemAsync(API_KEY_PENDING_STORE_KEY);
    } catch (e) {
        console.error("Failed to clear API key sync flag:", e);
    }
}

async function readStoredApiKey(): Promise<string | null> {
    try {
        return await SecureStore.getItemAsync(API_KEY_STORE_KEY);
    } catch (e) {
        console.error("Failed to read API key from secure storage:", e);
        return null;
    }
}

/** Returns true if the key was stored (or removed) in secure storage. */
async function writeStoredApiKey(key: string | null): Promise<boolean> {
    try {
        if (key) await SecureStore.setItemAsync(API_KEY_STORE_KEY, key);
        else await SecureStore.deleteItemAsync(API_KEY_STORE_KEY);
        return true;
    } catch (e) {
        console.error("Failed to write API key to secure storage:", e);
        return false;
    }
}

/**
 * Moves an API key left in the SQLite column by older versions into secure storage
 * and nulls the column. Safe to run on every launch.
 */
export async function migrateApiKeyToSecureStore(): Promise<void> {
    const row = await db.getFirstAsync<{ id: number; api_key: string | null }>(
        "SELECT id, api_key FROM user_profile WHERE api_key IS NOT NULL AND api_key != '' LIMIT 1"
    );
    if (!row?.api_key) {
        await db.runAsync("UPDATE user_profile SET api_key = NULL WHERE api_key = ''");
        return;
    }
    // Keep a key that is already in secure storage (a newer value) over the old column
    const existing = await readStoredApiKey();
    if (existing || (await writeStoredApiKey(row.api_key))) {
        if (!existing) await markApiKeyPending();
        await db.runAsync("UPDATE user_profile SET api_key = NULL");
    }
}

export interface UserProfile {
    id: number;
    name: string;
    email: string | null;
    image: string | null;
    ai_enabled: boolean;
    ai_provider: AIProvider | null;
    api_key: string | null;
    ai_model: string | null;
    synced: number;
    sync_enabled: boolean;
    last_sync: string | null;
    sync_token: string | null;
    created_at: string;
}

export async function getUserProfile(): Promise<UserProfile | null> {
    const result = await db.getFirstAsync<any>(
        "SELECT * FROM user_profile LIMIT 1"
    );
    if (!result) return null;
    // Fall back to the column if the key has not been migrated (or secure storage failed)
    const apiKey = (await readStoredApiKey()) ?? result.api_key ?? null;
    return {
        ...result,
        api_key: apiKey,
        ai_enabled: Boolean(result.ai_enabled),
        sync_enabled: Boolean(result.sync_enabled),
    } as UserProfile;
}

export async function clearUserProfile(
    options: { keepApiKey?: boolean } = {}
): Promise<void> {
    await db.runAsync("DELETE FROM user_profile");
    if (!options.keepApiKey) await writeStoredApiKey(null);
}

export async function saveUserProfile(
    name: string,
    email?: string,
    image?: string,
    aiEnabled?: boolean,
    aiProvider?: AIProvider | null,
    apiKey?: string | null,
    aiModel?: string | null
): Promise<void> {
    const existing = await getUserProfile();
    if (existing) {
        // The key goes to secure storage; the SQLite column is kept empty
        let columnKey: string | null = (await readStoredApiKey()) ? null : existing.api_key;
        if (apiKey !== undefined) {
            if ((apiKey || null) !== (existing.api_key || null)) await markApiKeyPending();
            columnKey = (await writeStoredApiKey(apiKey || null)) ? null : apiKey || null;
        }
        await db.runAsync(
            "UPDATE user_profile SET name = ?, email = ?, image = ?, ai_enabled = ?, ai_provider = ?, api_key = ?, ai_model = ?, synced = 0 WHERE id = ?",
            [
                name,
                email !== undefined ? email : existing.email,
                image ?? null,
                aiEnabled !== undefined
                    ? aiEnabled
                        ? 1
                        : 0
                    : existing.ai_enabled
                    ? 1
                    : 0,
                aiProvider !== undefined ? aiProvider : existing.ai_provider,
                columnKey,
                aiModel !== undefined ? aiModel : existing.ai_model,
                existing.id,
            ]
        );
    }
}

export async function setSyncEnabled(enabled: boolean): Promise<void> {
    const existing = await getUserProfile();
    if (existing) {
        await db.runAsync(
            "UPDATE user_profile SET sync_enabled = ?, synced = 0 WHERE id = ?",
            [enabled ? 1 : 0, existing.id]
        );
    }
}

export async function setLastSync(dateStr: string): Promise<void> {
    const existing = await getUserProfile();
    if (existing) {
        await db.runAsync(
            "UPDATE user_profile SET last_sync = ?, synced = 0 WHERE id = ?",
            [dateStr, existing.id]
        );
    }
}

export async function saveAuthUserProfile(params: {
    name: string;
    email: string;
    syncToken: string;
    aiEnabled?: boolean;
    syncEnabled?: boolean;
}): Promise<void> {
    const existing = await getUserProfile();
    // A key already on this device must reach the (possibly different) account
    if ((await readStoredApiKey()) || existing?.api_key) await markApiKeyPending();
    if (existing) {
        await db.runAsync(
            "UPDATE user_profile SET name = ?, email = ?, sync_token = ?, ai_enabled = ?, sync_enabled = ?, synced = 1 WHERE id = ?",
            [
                params.name,
                params.email,
                params.syncToken,
                params.aiEnabled !== undefined ? (params.aiEnabled ? 1 : 0) : existing.ai_enabled ? 1 : 0,
                params.syncEnabled !== undefined ? (params.syncEnabled ? 1 : 0) : existing.sync_enabled ? 1 : 0,
                existing.id,
            ]
        );
    } else {
        await db.runAsync(
            "INSERT INTO user_profile (name, email, sync_token, ai_enabled, sync_enabled, synced) VALUES (?, ?, ?, ?, ?, 1)",
            [
                params.name,
                params.email,
                params.syncToken,
                params.aiEnabled ? 1 : 0,
                params.syncEnabled ? 1 : 0,
            ]
        );
    }
}

// /sync/user sends api_key only when it changed since the last successful sync.
import { syncUserProfile, userForProfileSync } from "../lib/sync";

const mockApiClient = jest.fn();
const mockPending = jest.fn();
const mockClear = jest.fn();
const profile: any = {
    id: 1, name: "A", email: "a@b.c", api_key: "sk-secret", ai_model: "m",
    sync_enabled: true, last_sync: null, synced: 0,
};

jest.mock("../lib/database", () => ({
    getUserProfile: async () => profile,
    isApiKeyPending: () => mockPending(),
    clearApiKeyPending: () => mockClear(),
}));
jest.mock("../lib/apiClient", () => ({ apiClient: (...a: any[]) => mockApiClient(...a), authHeaders: jest.fn() }));
jest.mock("../lib/syncState", () => ({ setSyncState: jest.fn() }));
jest.mock("../lib/toastState", () => ({ showToast: jest.fn() }));
jest.mock("expo-router", () => ({ router: {} }));

beforeEach(() => {
    jest.clearAllMocks();
    mockApiClient.mockResolvedValue({ ok: true });
});

test("userForProfileSync omits api_key unless asked", () => {
    expect(userForProfileSync(profile, false)).not.toHaveProperty("api_key");
    expect((userForProfileSync(profile, true) as any).api_key).toBe("sk-secret");
    expect(userForProfileSync(profile)).toHaveProperty("api_key");
});

test("sends the key when changed, then clears the flag", async () => {
    mockPending.mockResolvedValue(true);
    expect(await syncUserProfile()).toBe(true);
    expect(mockApiClient.mock.calls[0][1].body.api_key).toBe("sk-secret");
    expect(mockClear).toHaveBeenCalled();
});

test("omits the key when unchanged", async () => {
    mockPending.mockResolvedValue(false);
    await syncUserProfile();
    expect(mockApiClient.mock.calls[0][1].body).not.toHaveProperty("api_key");
    expect(mockClear).not.toHaveBeenCalled();
});

test("keeps the flag when the sync fails", async () => {
    mockPending.mockResolvedValue(true);
    mockApiClient.mockResolvedValue(null);
    expect(await syncUserProfile()).toBe(false);
    expect(mockClear).not.toHaveBeenCalled();
});

// updateWorkout: undefined keeps a stored value, null clears it.
import { createWorkout, updateWorkout } from "../lib/models/workout";

const mockRun = jest.fn();
let mockExisting: any;

jest.mock("../lib/database", () => ({
    db: {
        runAsync: (...a: any[]) => mockRun(...a),
        getFirstAsync: async () => mockExisting,
    },
}));
jest.mock("../lib/notifications", () => ({ scheduleStreakNotification: async () => {} }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "uuid-1" }));

beforeEach(() => {
    mockRun.mockReset();
    mockRun.mockResolvedValue({ lastInsertRowId: 1 });
    mockExisting = {
        id: 1, date: "2026-03-12T10:00:00.000Z", duration: 300, total_skips: 500,
        avg_skips_per_minute: 100, trips: 2, calories: 150, heart_rate_avg: 130,
        heart_rate_max: 160, notes: "hi",
    };
});

// params: date, duration, skips, avg, trips, calories, hrAvg, hrMax, notes, updated_at, id
const params = () => mockRun.mock.calls[0][1];

describe("updateWorkout", () => {
    it("keeps everything when fields are undefined", async () => {
        await updateWorkout(1, { date: mockExisting.date });
        expect(params().slice(1, 9)).toEqual([300, 500, 100, 2, 150, 130, 160, "hi"].slice(0, 8));
    });
    it("clears optional fields with null", async () => {
        await updateWorkout(1, { calories: null, heartRateAvg: null, heartRateMax: null, notes: null });
        const p = params();
        expect(p.slice(5, 9)).toEqual([null, null, null, null]);
        expect(p[3]).toBe(100); // pace untouched
    });
    it("recalculates pace when skips change", async () => {
        await updateWorkout(1, { totalSkips: 1000 });
        expect(params()[3]).toBeCloseTo(200);
    });
    it("recalculates pace when it is cleared with null", async () => {
        await updateWorkout(1, { avgSkipsPerMinute: null });
        expect(params()[3]).toBeCloseTo(100);
    });
    it("uses an explicit pace", async () => {
        await updateWorkout(1, { avgSkipsPerMinute: 77 });
        expect(params()[3]).toBe(77);
    });
    it("rejects invalid values and does not write", async () => {
        await expect(updateWorkout(1, { calories: -5 })).rejects.toThrow();
        await expect(updateWorkout(1, { heartRateMax: 100 })).rejects.toThrow(); // below stored avg 130
        expect(mockRun).not.toHaveBeenCalled();
    });
});

describe("createWorkout", () => {
    it("rejects invalid input and stores a uuid for valid input", async () => {
        await expect(createWorkout({ duration: 60, totalSkips: -1 })).rejects.toThrow();
        await createWorkout({ duration: 60, totalSkips: 100 });
        expect(mockRun.mock.calls[0][1][0]).toBe("uuid-1");
    });
});

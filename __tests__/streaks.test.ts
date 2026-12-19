// Streak tests run against an in-memory stand-in for SQLite that compares
// dates as strings, exactly like the real `date >= ? AND date <= ?` queries.
// Run a test in a given time zone with `TZ=America/New_York npm test`.
import { calculateStreak } from "../lib/streaks";

type Row = { date: string };
let mockWorkouts: Row[] = [];
let mockRestDays: string[] = [];

jest.mock("../lib/database", () => ({
    getWorkoutsByDateRange: async (start: string, end: string) =>
        mockWorkouts.filter((w) => w.date >= start && w.date <= end),
    getRestDays: async (start?: string, end?: string) =>
        mockRestDays.filter((d) => (!start || d >= start) && (!end || d <= end)),
}));

/** A workout at a local wall-clock time, stored as UTC ISO like the app does. */
const workoutAt = (y: number, m: number, d: number, h = 12) => ({
    date: new Date(y, m - 1, d, h).toISOString(),
});

beforeEach(() => {
    mockWorkouts = [];
    mockRestDays = [];
});

describe("calculateStreak", () => {
    it("counts consecutive days, with rest days filling gaps", async () => {
        mockWorkouts = [workoutAt(2026, 3, 10), workoutAt(2026, 3, 12)];
        mockRestDays = ["2026-03-11"];
        expect(await calculateStreak(new Date(2026, 2, 12, 18))).toBe(3);
    });

    it("stops at a day with neither a workout nor a rest day", async () => {
        mockWorkouts = [workoutAt(2026, 3, 9), workoutAt(2026, 3, 11), workoutAt(2026, 3, 12)];
        expect(await calculateStreak(new Date(2026, 2, 12, 18))).toBe(2);
    });

    it("counts an evening workout on its local day (APP-1)", async () => {
        mockWorkouts = [workoutAt(2026, 3, 12, 21)];
        expect(await calculateStreak(new Date(2026, 2, 12, 22))).toBe(1);
    });

    it("counts an early-morning workout on its local day (APP-1)", async () => {
        mockWorkouts = [workoutAt(2026, 3, 12, 1)];
        expect(await calculateStreak(new Date(2026, 2, 12, 22))).toBe(1);
    });

    it("does not count a workout from the next local day", async () => {
        mockWorkouts = [workoutAt(2026, 3, 13, 0)];
        expect(await calculateStreak(new Date(2026, 2, 12, 22))).toBe(0);
    });
});

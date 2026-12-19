import { formatDuration } from "../lib/dates";
import { getDaysFromTimeRange } from "../lib/charts";
import { formatToolArgs } from "../lib/aiCoach/ask";

jest.mock("../lib/database", () => ({}));

describe("formatDuration", () => {
    it("formats seconds, whole minutes and mixed values", () => {
        expect(formatDuration(45)).toBe("45 seconds");
        expect(formatDuration(60)).toBe("1 minute");
        expect(formatDuration(120)).toBe("2 minutes");
        expect(formatDuration(125)).toBe("2m 5s");
    });
});

describe("getDaysFromTimeRange", () => {
    it("maps ranges to day counts", () => {
        expect(getDaysFromTimeRange("7d" as any)).toBe(7);
        expect(getDaysFromTimeRange("30d" as any)).toBe(30);
        expect(getDaysFromTimeRange("90d" as any)).toBe(90);
    });
});

describe("formatToolArgs", () => {
    it("labels a set_goal call", () => {
        expect(formatToolArgs("set_goal", { name: "weekly_duration", value: 90 })).toEqual([
            { label: "Target Goal", value: "Weekly Duration" },
            { label: "Target Value", value: "90 mins" },
        ]);
    });

    it("returns null for no arguments", () => {
        expect(formatToolArgs("get_goals", {})).toBeNull();
    });
});

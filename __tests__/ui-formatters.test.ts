import { csvText, formatMetricLabel, formatRelativeDay } from "../lib/formatters";

describe("formatMetricLabel", () => {
    test("splits camelCase", () => {
        expect(formatMetricLabel("totalSkips")).toBe("Total Skips");
    });
});

describe("formatRelativeDay", () => {
    const now = new Date(2026, 11, 19, 10, 0, 0);
    test("same calendar day is Today", () => {
        expect(formatRelativeDay(new Date(2026, 11, 19, 0, 5).toISOString(), now)).toBe("Today");
    });
    test("late last night is Yesterday", () => {
        expect(formatRelativeDay(new Date(2026, 11, 18, 23, 30).toISOString(), now)).toBe("Yesterday");
    });
    test("future time never shows negative days", () => {
        expect(formatRelativeDay(new Date(2026, 11, 20, 8).toISOString(), now)).toBe("Today");
    });
    test("older dates", () => {
        expect(formatRelativeDay(new Date(2026, 11, 15, 8).toISOString(), now)).toBe("4 days ago");
    });
});

describe("csvText", () => {
    test("escapes quotes and formulas", () => {
        expect(csvText('say "hi"')).toBe('"say ""hi"""');
        expect(csvText("=SUM(A1)")).toBe(`"'=SUM(A1)"`);
        expect(csvText(null)).toBe("");
    });
});

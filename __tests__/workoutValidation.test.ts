import {
    parseDecimal,
    parseWholeNumber,
    validateWorkoutForm,
    validateWorkoutNumbers,
} from "../lib/workoutValidation";

const base = {
    minutes: "5",
    seconds: "0",
    totalSkips: "500",
    trips: "",
    avgSkipsPerMinute: "",
    calories: "",
    avgHeartRate: "",
    maxHeartRate: "",
};

describe("parsers", () => {
    it("rejects junk", () => {
        for (const t of ["", "-", ".", "-5", "1e3", "abc", "1.5"]) {
            expect(parseWholeNumber(t)).toBeNull();
        }
        for (const t of ["", "-", ".", "-5", "abc"]) {
            expect(parseDecimal(t)).toBeNull();
        }
        expect(parseWholeNumber("12")).toBe(12);
        expect(parseDecimal("12.5")).toBe(12.5);
    });
});

describe("validateWorkoutForm", () => {
    it("accepts a normal workout and gives null for blank optionals", () => {
        const { errors, values } = validateWorkoutForm(base);
        expect(errors).toEqual({});
        expect(values).toMatchObject({ duration: 300, totalSkips: 500, trips: 0, calories: null });
    });
    it("rejects seconds above 59, zero duration, zero/negative skips", () => {
        expect(validateWorkoutForm({ ...base, seconds: "99" }).errors.seconds).toBeTruthy();
        expect(validateWorkoutForm({ ...base, minutes: "", seconds: "" }).errors.duration).toBeTruthy();
        expect(validateWorkoutForm({ ...base, totalSkips: "0" }).errors.totalSkips).toBeTruthy();
        expect(validateWorkoutForm({ ...base, totalSkips: "-500" }).errors.totalSkips).toBeTruthy();
        expect(validateWorkoutForm({ ...base, totalSkips: "-" }).errors.totalSkips).toBeTruthy();
    });
    it("rejects over-24h durations and huge skips", () => {
        expect(validateWorkoutForm({ ...base, minutes: "1441" }).errors.duration).toBeTruthy();
        expect(validateWorkoutForm({ ...base, totalSkips: "100001" }).errors.totalSkips).toBeTruthy();
    });
    it("checks heart rate range and max >= avg", () => {
        expect(validateWorkoutForm({ ...base, avgHeartRate: "20" }).errors.avgHeartRate).toBeTruthy();
        expect(validateWorkoutForm({ ...base, maxHeartRate: "300" }).errors.maxHeartRate).toBeTruthy();
        expect(validateWorkoutForm({ ...base, avgHeartRate: "150", maxHeartRate: "140" }).errors.maxHeartRate).toBeTruthy();
        expect(validateWorkoutForm({ ...base, avgHeartRate: "140", maxHeartRate: "150" }).values).not.toBeNull();
    });
    it("rejects bad pace and calories", () => {
        expect(validateWorkoutForm({ ...base, avgSkipsPerMinute: "." }).errors.avgSkipsPerMinute).toBeTruthy();
        expect(validateWorkoutForm({ ...base, calories: "10001" }).errors.calories).toBeTruthy();
        expect(validateWorkoutForm({ ...base, calories: "0" }).values?.calories).toBe(0);
    });
});

describe("validateWorkoutNumbers", () => {
    it("flags NaN and out-of-range values", () => {
        expect(validateWorkoutNumbers({ duration: 60, totalSkips: 10 })).toBeNull();
        expect(validateWorkoutNumbers({ duration: NaN, totalSkips: 10 })).toBeTruthy();
        expect(validateWorkoutNumbers({ duration: 60, totalSkips: 10, calories: -1 })).toBeTruthy();
        expect(validateWorkoutNumbers({ duration: 60, totalSkips: 10, avgSkipsPerMinute: NaN })).toBeTruthy();
        expect(validateWorkoutNumbers({ duration: 60, totalSkips: 10, heartRateAvg: 150, heartRateMax: 120 })).toBeTruthy();
    });
});

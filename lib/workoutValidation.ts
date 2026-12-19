// Shared limits and checks for workout numbers. Used by the workout form (inline
// errors) and by createWorkout/updateWorkout, so AI-proposed workouts are checked too.

export const WORKOUT_LIMITS = {
    MAX_DURATION_SECONDS: 24 * 60 * 60,
    MAX_SECONDS_FIELD: 59,
    MAX_SKIPS: 100_000,
    MAX_TRIPS: 100_000,
    MAX_SKIPS_PER_MINUTE: 1000,
    MIN_HEART_RATE: 30,
    MAX_HEART_RATE: 250,
    MAX_CALORIES: 10_000,
} as const;

/** Parses a non-negative whole number. Returns null for blank, "-", ".", NaN, negatives, decimals. */
export function parseWholeNumber(text: string): number | null {
    const t = text.trim();
    if (!/^\d+$/.test(t)) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
}

/** Parses a non-negative decimal number. Returns null for blank, "-", ".", NaN, negatives. */
export function parseDecimal(text: string): number | null {
    const t = text.trim();
    if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
}

export interface WorkoutNumbers {
    duration: number;
    totalSkips: number;
    avgSkipsPerMinute?: number | null;
    trips?: number | null;
    calories?: number | null;
    heartRateAvg?: number | null;
    heartRateMax?: number | null;
}

const isNum = (v: unknown): v is number => typeof v === "number";

/** Returns the first problem with a complete set of workout numbers, or null if valid. */
export function validateWorkoutNumbers(w: WorkoutNumbers): string | null {
    const L = WORKOUT_LIMITS;
    if (!Number.isFinite(w.duration) || w.duration <= 0) return "Duration must be greater than 0.";
    if (w.duration > L.MAX_DURATION_SECONDS) return "Duration can't be more than 24 hours.";
    if (!Number.isFinite(w.totalSkips) || w.totalSkips <= 0) return "Total skips must be greater than 0.";
    if (w.totalSkips > L.MAX_SKIPS) return `Total skips can't be more than ${L.MAX_SKIPS.toLocaleString("en-US")}.`;
    if (isNum(w.trips) && (!Number.isFinite(w.trips) || w.trips < 0 || w.trips > L.MAX_TRIPS)) {
        return "Trips must be a valid number.";
    }
    if (isNum(w.avgSkipsPerMinute) &&
        (!Number.isFinite(w.avgSkipsPerMinute) || w.avgSkipsPerMinute < 0 || w.avgSkipsPerMinute > L.MAX_SKIPS_PER_MINUTE)) {
        return `Avg skips/min must be between 0 and ${L.MAX_SKIPS_PER_MINUTE}.`;
    }
    if (isNum(w.calories) && (!Number.isFinite(w.calories) || w.calories < 0 || w.calories > L.MAX_CALORIES)) {
        return `Calories must be between 0 and ${L.MAX_CALORIES.toLocaleString("en-US")}.`;
    }
    for (const hr of [w.heartRateAvg, w.heartRateMax]) {
        if (isNum(hr) && (!Number.isFinite(hr) || hr < L.MIN_HEART_RATE || hr > L.MAX_HEART_RATE)) {
            return `Heart rate must be between ${L.MIN_HEART_RATE} and ${L.MAX_HEART_RATE} bpm.`;
        }
    }
    if (isNum(w.heartRateAvg) && isNum(w.heartRateMax) && w.heartRateMax < w.heartRateAvg) {
        return "Max heart rate can't be lower than avg heart rate.";
    }
    return null;
}

export interface WorkoutFormFields {
    minutes: string;
    seconds: string;
    totalSkips: string;
    trips: string;
    avgSkipsPerMinute: string;
    calories: string;
    avgHeartRate: string;
    maxHeartRate: string;
}

export type WorkoutFormErrors = Partial<Record<keyof WorkoutFormFields | "duration", string>>;

export interface WorkoutFormValues {
    duration: number;
    totalSkips: number;
    trips: number;
    avgSkipsPerMinute: number | null;
    calories: number | null;
    heartRateAvg: number | null;
    heartRateMax: number | null;
}

/** Validates the form's text fields. Blank optional fields give null values. */
export function validateWorkoutForm(
    f: WorkoutFormFields
): { errors: WorkoutFormErrors; values: WorkoutFormValues | null } {
    const L = WORKOUT_LIMITS;
    const errors: WorkoutFormErrors = {};

    const optional = (
        key: keyof WorkoutFormFields,
        text: string,
        parse: (t: string) => number | null,
        min: number,
        max: number,
        msg: string
    ): number | null => {
        if (!text.trim()) return null;
        const n = parse(text);
        if (n === null || n < min || n > max) {
            errors[key] = msg;
            return null;
        }
        return n;
    };

    // Duration
    let minutes = 0;
    let seconds = 0;
    if (f.minutes.trim()) {
        const n = parseWholeNumber(f.minutes);
        if (n === null) errors.minutes = "Enter whole minutes.";
        else minutes = n;
    }
    if (f.seconds.trim()) {
        const n = parseWholeNumber(f.seconds);
        if (n === null || n > L.MAX_SECONDS_FIELD) errors.seconds = "Seconds must be 0-59.";
        else seconds = n;
    }
    const duration = minutes * 60 + seconds;
    if (!errors.minutes && !errors.seconds) {
        if (duration <= 0) errors.duration = "Enter a duration greater than 0.";
        else if (duration > L.MAX_DURATION_SECONDS) errors.duration = "Duration can't be more than 24 hours.";
    }

    // Skips
    let totalSkips = 0;
    const skips = parseWholeNumber(f.totalSkips);
    if (skips === null || skips <= 0 || skips > L.MAX_SKIPS) {
        errors.totalSkips = `Enter skips between 1 and ${L.MAX_SKIPS.toLocaleString("en-US")}.`;
    } else totalSkips = skips;

    const trips = optional("trips", f.trips, parseWholeNumber, 0, L.MAX_TRIPS, "Enter a whole number of trips.");
    const avg = optional("avgSkipsPerMinute", f.avgSkipsPerMinute, parseDecimal, 0, L.MAX_SKIPS_PER_MINUTE,
        `Enter a number between 0 and ${L.MAX_SKIPS_PER_MINUTE}.`);
    const calories = optional("calories", f.calories, parseDecimal, 0, L.MAX_CALORIES,
        `Enter calories between 0 and ${L.MAX_CALORIES.toLocaleString("en-US")}.`);
    const hrMsg = `Enter ${L.MIN_HEART_RATE}-${L.MAX_HEART_RATE} bpm.`;
    const hrAvg = optional("avgHeartRate", f.avgHeartRate, parseWholeNumber, L.MIN_HEART_RATE, L.MAX_HEART_RATE, hrMsg);
    const hrMax = optional("maxHeartRate", f.maxHeartRate, parseWholeNumber, L.MIN_HEART_RATE, L.MAX_HEART_RATE, hrMsg);
    if (hrAvg !== null && hrMax !== null && hrMax < hrAvg) {
        errors.maxHeartRate = "Max heart rate can't be lower than avg.";
    }

    if (Object.keys(errors).length > 0) return { errors, values: null };
    return {
        errors,
        values: {
            duration,
            totalSkips,
            trips: trips ?? 0,
            avgSkipsPerMinute: avg,
            calories,
            heartRateAvg: hrAvg,
            heartRateMax: hrMax,
        },
    };
}

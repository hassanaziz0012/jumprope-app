/** Shared UI formatters (long date, time, metric labels, relative day labels). */

export const formatLongDate = (dateString: string): string => {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
    });
};

export const formatTimeOfDay = (dateString: string): string => {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
};

/** "totalSkips" -> "Total Skips" */
export const formatMetricLabel = (str: string): string =>
    str.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase());

/** Calendar-day based label: Today / Yesterday / N days ago / "Dec 3". */
export const formatRelativeDay = (dateString: string, now: Date = new Date()): string => {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "";
    const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((startOf(now) - startOf(date)) / 86400000);

    if (diffDays <= 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays} days ago`;

    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/** Quotes a text field and neutralises spreadsheet formulas (= + - @). */
export const csvText = (value: string | null | undefined): string => {
    if (!value) return "";
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
};

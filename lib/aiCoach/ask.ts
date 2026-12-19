export const getToolDisplayInfo = (toolName: string) => {
    switch (toolName) {
        case "get_workouts":
            return { title: "Fetching Workouts", icon: "calendar" as const };
        case "get_workout_details":
            return { title: "Fetching Workout Details", icon: "barbell" as const };
        case "get_streaks":
            return { title: "Checking Streaks", icon: "flame" as const };
        case "get_goals":
            return { title: "Checking Goals", icon: "trophy" as const };
        case "get_chart_data":
            return { title: "Generating Chart Data", icon: "bar-chart" as const };
        case "create_workout":
            return { title: "Logging Workout", icon: "barbell" as const };
        case "mark_rest_day":
            return { title: "Marking Rest Day", icon: "bed" as const };
        case "set_goal":
            return { title: "Setting Goal", icon: "flag" as const };
        default:
            return { title: `Using tool: ${toolName}`, icon: "build" as const };
    }
};

export const formatToolArgs = (toolName: string, args: Record<string, any> | undefined): { label: string; value: string }[] | null => {
    if (!args || Object.keys(args).length === 0) return null;

    if (toolName === "set_goal" && args.name && args.value !== undefined) {
        const goalLabels: Record<string, string> = {
            daily_skips: "Daily Skips",
            weekly_skips: "Weekly Skips",
            weekly_workouts: "Weekly Workouts",
            daily_calories: "Daily Calories",
            weekly_calories: "Weekly Calories",
            weekly_duration: "Weekly Duration",
            skip_rate_goal: "Skip Rate",
        };

        const label = goalLabels[args.name] || args.name.replace(/_/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase());
        let valueStr = String(args.value);
        if (args.name.includes("duration")) {
            valueStr = `${args.value} mins`;
        } else if (args.name.includes("calories")) {
            valueStr = `${args.value} kcal`;
        } else if (args.name === "skip_rate_goal") {
            valueStr = `${Math.round(Number(args.value))} jumps/min`;
        }

        return [{ label: "Target Goal", value: label }, { label: "Target Value", value: valueStr }];
    }

    if (toolName === "create_workout") {
        const formatted: { label: string; value: string }[] = [];
        if (args.date) {
            try {
                const date = new Date(args.date);
                if (!isNaN(date.getTime())) {
                    formatted.push({ label: "Date", value: date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) });
                }
            } catch (e) { }
        }
        if (args.duration !== undefined) {
            const m = Math.floor(args.duration / 60);
            const s = args.duration % 60;
            formatted.push({ label: "Duration", value: `${m}m ${s}s` });
        }
        if (args.total_skips !== undefined) formatted.push({ label: "Total Skips", value: String(args.total_skips) });
        if (args.calories !== undefined) formatted.push({ label: "Calories", value: `${args.calories} kcal` });
        if (args.avg_skips_per_minute !== undefined) formatted.push({ label: "Skip Rate", value: `${Math.round(args.avg_skips_per_minute)}/min` });
        return formatted.length > 0 ? formatted : null;
    }

    const formattedArgs: { label: string; value: string }[] = [];

    for (const [key, value] of Object.entries(args)) {
        let displayValue = String(value);
        let displayKey = key.replace(/_/g, " ");
        displayKey = displayKey.charAt(0).toUpperCase() + displayKey.slice(1);

        if ((key === "date_from" || key === "date_to" || key === "date") && typeof value === "string") {
            try {
                const date = new Date(value);
                if (!isNaN(date.getTime())) {
                    displayValue = date.toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric"
                    });
                }
            } catch (e) { }
        }

        if (key === "metric" && typeof value === "string") {
            displayValue = displayValue.replace(/([A-Z])/g, ' $1').replace(/^./, (str: string) => str.toUpperCase());
        }

        formattedArgs.push({ label: displayKey, value: displayValue });
    }

    return formattedArgs;
};

import { getUserProfile } from "../models/userProfile";
import { getDeviceTimeZone, openAgentStream, type AskAgentCallbacks } from "./stream";

export type { AskAgentCallbacks } from "./stream";

export interface ToolDecision {
    tool_call_id: string;
    approved: boolean;
}

export const askAgent = async (
    text: string,
    conversation_id: string | null,
    callbacks: AskAgentCallbacks,
    continue_conversation: boolean = false,
    tool_decisions?: ToolDecision[]
) => {
    const profile = await getUserProfile();
    return openAgentStream(
        "/ask-agent",
        {
            message: text,
            sync_token: profile?.sync_token || null,
            conversation_id,
            continue_conversation,
            timezone: getDeviceTimeZone(),
            ...(tool_decisions && tool_decisions.length > 0 ? { tool_decisions } : {}),
        },
        callbacks,
        {
            defaultError: "An error occurred during communication.",
            networkError: "Sorry, I encountered an error communicating with the server.",
        }
    );
};

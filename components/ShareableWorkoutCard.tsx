import { formatLongDate } from "../lib/formatters";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { type Workout } from "../lib/database";
import { formatDuration } from "../lib/dates";
import {
    ShareableCardFooter,
    ShareableCardFrame,
    ShareableHeroStat,
    ShareableStatsGrid,
} from "./ShareableCardBase";

interface ShareableWorkoutCardProps {
    workout: Workout;
}

export default function ShareableWorkoutCard({
    workout,
}: ShareableWorkoutCardProps) {
    const stats = [
        {
            label: "Duration",
            value: formatDuration(workout.duration),
            icon: "time-outline" as const,
        },
        {
            label: "Avg Skips/Min",
            value: Math.round(workout.avg_skips_per_minute).toString(),
            icon: "speedometer-outline" as const,
        },
        {
            label: "Trips",
            value: workout.trips.toString(),
            icon: "alert-circle-outline" as const,
        },
        {
            label: "Calories",
            value: workout.calories
                ? Math.round(workout.calories).toString()
                : null,
            icon: "flame-outline" as const,
        },
        {
            label: "Avg HR",
            value: workout.heart_rate_avg
                ? workout.heart_rate_avg.toString()
                : null,
            icon: "heart-outline" as const,
        },
        {
            label: "Max HR",
            value: workout.heart_rate_max
                ? workout.heart_rate_max.toString()
                : null,
            icon: "pulse-outline" as const,
        },
    ].filter((stat) => stat.value !== null);

    return (
        <ShareableCardFrame>
            {/* Header / Date */}
            <View style={styles.header}>
                <Text style={styles.date}>{formatLongDate(workout.date)}</Text>
                {workout.trips === 0 && (
                    <View style={styles.perfectBadge}>
                        <Ionicons name="star" size={14} color="#ccfa53" />
                        <Text style={styles.perfectText}>Perfect!</Text>
                    </View>
                )}
            </View>

            {/* Total Skips - Hero Stat */}
            <ShareableHeroStat
                value={workout.total_skips.toLocaleString()}
                label="Total Skips"
                labelStyle={styles.statLabel}
            />

            {/* Stats Grid */}
            <ShareableStatsGrid>
                {stats.map((stat) => (
                    <View key={stat.label} style={styles.statItem}>
                        <View style={styles.iconValueRow}>
                            <Ionicons
                                name={stat.icon}
                                size={18}
                                color="#ff5526"
                            />
                            <Text style={styles.statValue}>{stat.value}</Text>
                        </View>
                        <Text style={styles.statLabel}>{stat.label}</Text>
                    </View>
                ))}
            </ShareableStatsGrid>

            {/* Footer / Branding */}
            <ShareableCardFooter />
        </ShareableCardFrame>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 24,
    },
    date: {
        fontSize: 18,
        fontWeight: "600",
        color: "#ffffff",
        opacity: 0.9,
    },
    perfectBadge: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "rgba(204, 250, 83, 0.15)",
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
        gap: 4,
    },
    perfectText: {
        fontSize: 12,
        fontWeight: "600",
        color: "#ccfa53",
    },
    statItem: {
        width: "48%",
        alignItems: "center",
    },
    statLabel: {
        fontSize: 10,
        color: "#a0a0a0",
        textTransform: "uppercase",
        letterSpacing: 1,
        marginTop: 4,
        fontWeight: "500",
    },
    iconValueRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 2,
    },
    statValue: {
        fontSize: 18,
        fontWeight: "700",
        color: "#ffffff",
    },
});

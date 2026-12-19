import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { formatDuration } from "../lib/dates";
import {
    ShareableCardFooter,
    ShareableCardFrame,
    ShareableHeroStat,
    ShareableStatsGrid,
} from "./ShareableCardBase";

export interface LifetimeStats {
    totalWorkouts: number;
    maxSkips: number;
    maxAvgSkips: number;
    maxDuration: number;
}

interface ShareableLifetimeCardProps {
    stats: LifetimeStats;
}

export default function ShareableLifetimeCard({
    stats,
}: ShareableLifetimeCardProps) {
    const statItems = [
        {
            label: "Best Skips",
            value: stats.maxSkips.toLocaleString(),
            icon: "trophy-outline" as const,
        },
        {
            label: "Best Avg Skips/Min",
            value: Math.round(stats.maxAvgSkips).toString(),
            icon: "speedometer-outline" as const,
        },
        {
            label: "Longest Workout",
            value: formatDuration(stats.maxDuration),
            icon: "timer-outline" as const,
        },
    ];

    return (
        <ShareableCardFrame>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Lifetime Stats</Text>
            </View>

            {/* Total Workouts - Hero Stat */}
            <ShareableHeroStat
                value={stats.totalWorkouts.toLocaleString()}
                label="Total Workouts"
                labelStyle={styles.statLabel}
            />

            {/* Stats Grid */}
            <ShareableStatsGrid>
                {statItems.map((stat, index) => (
                    <View
                        key={stat.label}
                        style={[
                            styles.statItem,
                            index === 2 && styles.statItemFullWidth,
                        ]}
                    >
                        <View style={styles.iconValueRow}>
                            <Ionicons
                                name={stat.icon}
                                size={20}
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
        alignItems: "center",
        marginBottom: 24,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: "600",
        color: "#ffffff",
        opacity: 0.9,
        textTransform: "uppercase",
        letterSpacing: 1,
    },
    statItem: {
        width: "48%",
        alignItems: "center",
    },
    statItemFullWidth: {
        width: "100%",
        alignItems: "center",
    },
    statLabel: {
        fontSize: 12,
        color: "#a0a0a0",
        textTransform: "uppercase",
        letterSpacing: 1,
        marginTop: 4,
        fontWeight: "500",
    },
    iconValueRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 2,
    },
    statValue: {
        fontSize: 20,
        fontWeight: "700",
        color: "#ffffff",
    },
});

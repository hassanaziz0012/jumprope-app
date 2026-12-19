import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { DayStreakData } from "../lib/streaks";

interface DayCircleProps {
    day: DayStreakData;
    /** Extra base style (e.g. background colour) applied before the state styles */
    style?: StyleProp<ViewStyle>;
    iconSize: number;
    /** Content shown when the day is not completed (checkmark otherwise) */
    children?: ReactNode;
}

export const isDayCompleted = (day: DayStreakData) =>
    day.hasWorkout || day.isRestDay;

/** The circle shared by the weekly strip and the monthly calendar. */
export default function DayCircle({ day, style, iconSize, children }: DayCircleProps) {
    const completed = isDayCompleted(day);
    return (
        <View
            style={[
                styles.circle,
                style,
                completed && styles.circleCompleted,
                day.isToday && !completed && styles.circleToday,
            ]}
        >
            {completed ? (
                <Ionicons name="checkmark" size={iconSize} color="#ffffff" />
            ) : (
                children
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    circle: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: "center",
        alignItems: "center",
    },
    circleCompleted: {
        backgroundColor: "#ff5526",
    },
    circleToday: {
        borderWidth: 2,
        borderColor: "#ff5526",
    },
});

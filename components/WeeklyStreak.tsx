import { Pressable, StyleSheet, Text, View } from "react-native";
import type { DayStreakData } from "../lib/streaks";
import DayCircle from "./DayCircle";

interface WeeklyStreakProps {
    data: DayStreakData[];
    onDayPress: (day: DayStreakData) => void;
}

export default function WeeklyStreak({ data, onDayPress }: WeeklyStreakProps) {
    return (
        <View style={styles.container}>
            {data.map((day) => (
                <Pressable
                    key={day.dateStr}
                    style={styles.dayContainer}
                    onPress={() => onDayPress(day)}
                >
                    <DayCircle day={day} style={styles.circle} iconSize={18} />
                    <Text
                        style={[
                            styles.dayLabel,
                            day.isToday && styles.dayLabelToday,
                        ]}
                    >
                        {day.dayLabel}
                    </Text>
                </Pressable>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingHorizontal: 4,
    },
    dayContainer: {
        alignItems: "center",
        gap: 8,
    },
    circle: {
        backgroundColor: "#2a2a2a",
    },
    dayLabel: {
        fontSize: 12,
        color: "#a0a0a0",
        fontWeight: "500",
    },
    dayLabelToday: {
        color: "#ffffff",
        fontWeight: "600",
    },
});

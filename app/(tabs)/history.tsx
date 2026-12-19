import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getWorkouts, type Workout } from "../../lib/database";
import WorkoutCard from "../../components/WorkoutCard";

const pageSize = 50;

export default function HistoryScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [workouts, setWorkouts] = useState<Workout[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isFetchingMore, setIsFetchingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const loadedCountRef = useRef(0);
    const hasLoadedRef = useRef(false);

    useFocusEffect(
        useCallback(() => {
            loadWorkouts();
        }, [])
    );

    const loadWorkouts = async () => {
        try {
            // Only show the full-screen loader the first time; on later focuses
            // refresh in place so scroll position and loaded pages are kept.
            if (!hasLoadedRef.current) setIsLoading(true);
            const count = Math.max(pageSize, loadedCountRef.current);
            const data = await getWorkouts(count, 0);
            loadedCountRef.current = data.length;
            hasLoadedRef.current = true;
            setWorkouts(data);
            setHasMore(data.length === count);
        } catch (error) {
            console.error("Failed to load workouts:", error);
        } finally {
            setIsLoading(false);
        }
    };

    const loadMoreWorkouts = async () => {
        if (!hasMore || isFetchingMore || isLoading) return;

        try {
            setIsFetchingMore(true);
            const currentCount = workouts.length;
            const data = await getWorkouts(pageSize, currentCount);

            if (data.length < pageSize) {
                setHasMore(false);
            }

            loadedCountRef.current = currentCount + data.length;
            setWorkouts((prev) => [...prev, ...data]);
        } catch (error) {
            console.error("Failed to load more workouts:", error);
        } finally {
            setIsFetchingMore(false);
        }
    };

    const handleWorkoutPress = (workoutId: number) => {
        router.push(`/workout/${workoutId}`);
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
            <View style={styles.header}>
                <Text style={styles.title}>Workout History</Text>
                <Text style={styles.subtitle}>
                    {workouts.length > 0
                        ? `${workouts.length} workout${
                              workouts.length !== 1 ? "s" : ""
                          } logged`
                        : "Your workout history will appear here"}
                </Text>
            </View>

            {isLoading ? (
                <View style={styles.emptyState}>
                    <Text style={styles.emptyText}>Loading...</Text>
                </View>
            ) : workouts.length === 0 ? (
                <View style={styles.emptyState}>
                    <Text style={styles.emptyText}>No workouts yet</Text>
                    <Text style={styles.emptySubtext}>
                        Log your first workout to get started!
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={workouts}
                    keyExtractor={(item) => item.id.toString()}
                    renderItem={({ item }) => (
                        <WorkoutCard
                            workout={item}
                            onPress={() => handleWorkoutPress(item.id)}
                        />
                    )}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    onEndReached={loadMoreWorkouts}
                    onEndReachedThreshold={0.5}
                    ListFooterComponent={
                        isFetchingMore ? (
                            <View style={styles.loaderFooter}>
                                <ActivityIndicator
                                    size="small"
                                    color="#ffffff"
                                />
                            </View>
                        ) : null
                    }
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#0a0a0a",
    },
    header: {
        paddingHorizontal: 20,
        marginBottom: 24,
    },
    title: {
        fontSize: 32,
        fontWeight: "700",
        color: "#ffffff",
        marginBottom: 4,
    },
    subtitle: {
        fontSize: 16,
        color: "#a0a0a0",
    },
    listContent: {
        paddingHorizontal: 20,
        paddingBottom: 100,
    },
    emptyState: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 40,
    },
    emptyText: {
        fontSize: 18,
        fontWeight: "600",
        color: "#a0a0a0",
        marginBottom: 8,
    },
    emptySubtext: {
        fontSize: 14,
        color: "#666666",
        textAlign: "center",
    },
    loaderFooter: {
        paddingVertical: 20,
        alignItems: "center",
    },
});

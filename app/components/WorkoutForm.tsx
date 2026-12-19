import { useEffect, useState } from "react";
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CreateWorkoutInput, Workout } from "../../lib/database";
import {
    validateWorkoutForm,
    type WorkoutFormErrors,
} from "../../lib/workoutValidation";
import Button from "./Button";
import FormInput from "./form/FormInput";
import FormTextArea from "./form/FormTextArea";
import FormDurationInput from "./form/FormDurationInput";
import FormDateTimePicker from "./form/FormDateTimePicker";

interface WorkoutFormProps {
    initialData?: Workout;
    onSubmit: (data: CreateWorkoutInput) => Promise<void>;
    onCancel: () => void;
    submitLabel?: string;
    title?: string;
}

export default function WorkoutForm({
    initialData,
    onSubmit,
    onCancel,
    submitLabel = "Save",
    title = "Log Workout",
}: WorkoutFormProps) {
    const insets = useSafeAreaInsets();
    const [workoutDate, setWorkoutDate] = useState<Date | null>(null);
    const [durationMinutes, setDurationMinutes] = useState("");
    const [durationSeconds, setDurationSeconds] = useState("");
    const [totalSkips, setTotalSkips] = useState("");
    const [avgSkipsPerMinute, setAvgSkipsPerMinute] = useState("");
    const [trips, setTrips] = useState("");
    const [calories, setCalories] = useState("");
    const [avgHeartRate, setAvgHeartRate] = useState("");
    const [maxHeartRate, setMaxHeartRate] = useState("");
    const [notes, setNotes] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [errors, setErrors] = useState<WorkoutFormErrors>({});

    // Pre-fill form data when initialData is provided
    useEffect(() => {
        if (initialData) {
            setWorkoutDate(new Date(initialData.date));
            setDurationMinutes(
                Math.floor(initialData.duration / 60).toString()
            );
            setDurationSeconds((initialData.duration % 60).toString());
            setTotalSkips(initialData.total_skips.toString());
            setAvgSkipsPerMinute(
                initialData.avg_skips_per_minute?.toString() || ""
            );
            setTrips(initialData.trips.toString());
            setCalories(initialData.calories?.toString() || "");
            setAvgHeartRate(initialData.heart_rate_avg?.toString() || "");
            setMaxHeartRate(initialData.heart_rate_max?.toString() || "");
            setNotes(initialData.notes || "");
        }
    }, [initialData]);

    const currentFields = () => ({
        minutes: durationMinutes,
        seconds: durationSeconds,
        totalSkips,
        trips,
        avgSkipsPerMinute,
        calories,
        avgHeartRate,
        maxHeartRate,
    });

    const handleSave = async () => {
        const { errors: found, values } = validateWorkoutForm(currentFields());
        setErrors(found);
        if (!values) return;

        setIsSaving(true);
        try {
            const dateToSave =
                workoutDate?.toISOString() ?? new Date().toISOString();

            // Pace: send it only if the user changed that field. When editing, a cleared field
            // asks for recalculation (null); an unchanged one is left out so the model keeps it
            // (or recalculates it if duration or skips changed).
            const initialAvg = initialData?.avg_skips_per_minute?.toString() || "";
            const avgChanged = !initialData || avgSkipsPerMinute !== initialAvg;
            const avgToSend = avgChanged
                ? values.avgSkipsPerMinute ?? (initialData ? null : undefined)
                : undefined;

            // When editing, a cleared optional field is sent as null so it is removed
            const clearable = <T,>(v: T | null): T | null | undefined =>
                v ?? (initialData ? null : undefined);

            await onSubmit({
                date: dateToSave,
                duration: values.duration,
                totalSkips: values.totalSkips,
                avgSkipsPerMinute: avgToSend,
                trips: values.trips,
                calories: clearable(values.calories),
                heartRateAvg: clearable(values.heartRateAvg),
                heartRateMax: clearable(values.heartRateMax),
                notes: notes.trim() ? notes : initialData ? null : undefined,
            });
        } catch (error) {
            console.error("Failed to save workout:", error);
            setErrors({
                duration:
                    error instanceof Error
                        ? error.message
                        : "Could not save the workout.",
            });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
            <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                style={styles.keyboardView}
            >
                {/* Header */}
                <View style={styles.header}>
                    <Button title="Cancel" onPress={onCancel} variant="ghost" />
                    <Text style={styles.title}>{title}</Text>
                    <Button
                        title={submitLabel}
                        onPress={handleSave}
                        variant="ghost"
                        disabled={isSaving}
                    />
                </View>

                <ScrollView
                    style={styles.form}
                    contentContainerStyle={styles.formContent}
                >
                    {/* Date & Time */}
                    <FormDateTimePicker
                        workoutDate={workoutDate}
                        setWorkoutDate={setWorkoutDate}
                    />

                    {/* Duration */}
                    <FormDurationInput
                        durationMinutes={durationMinutes}
                        setDurationMinutes={setDurationMinutes}
                        durationSeconds={durationSeconds}
                        setDurationSeconds={setDurationSeconds}
                        error={errors.duration ?? errors.minutes ?? errors.seconds}
                    />

                    {/* Total Skips */}
                    <FormInput
                        icon="fitness-outline"
                        label="Total Skips"
                        value={totalSkips}
                        onChangeText={setTotalSkips}
                        error={errors.totalSkips}
                        placeholder="e.g. 500"
                        keyboardType="numeric"
                    />

                    {/* Trips */}
                    <FormInput
                        icon="alert-circle-outline"
                        label="Trips (interruptions)"
                        value={trips}
                        onChangeText={setTrips}
                        error={errors.trips}
                        placeholder="e.g. 3"
                        keyboardType="numeric"
                    />

                    {/* Avg Skips per Minute */}
                    <FormInput
                        icon="speedometer-outline"
                        label="Avg Skips/min (optional)"
                        value={avgSkipsPerMinute}
                        onChangeText={setAvgSkipsPerMinute}
                        error={errors.avgSkipsPerMinute}
                        placeholder="Auto-calculated if blank"
                        keyboardType="decimal-pad"
                    />

                    {/* Calories */}
                    <FormInput
                        icon="flame-outline"
                        label="Calories (optional)"
                        value={calories}
                        onChangeText={setCalories}
                        error={errors.calories}
                        placeholder="e.g. 150"
                        keyboardType="decimal-pad"
                    />

                    {/* Avg Heart Rate */}
                    <FormInput
                        icon="heart-outline"
                        label="Avg Heart Rate - BPM (optional)"
                        value={avgHeartRate}
                        onChangeText={setAvgHeartRate}
                        error={errors.avgHeartRate}
                        placeholder="e.g. 130"
                        keyboardType="numeric"
                    />

                    {/* Max Heart Rate */}
                    <FormInput
                        icon="heart"
                        label="Max Heart Rate - BPM (optional)"
                        value={maxHeartRate}
                        onChangeText={setMaxHeartRate}
                        error={errors.maxHeartRate}
                        placeholder="e.g. 165"
                        keyboardType="numeric"
                    />

                    {/* Notes */}
                    <FormTextArea
                        icon="document-text-outline"
                        label="Notes (optional)"
                        value={notes}
                        onChangeText={setNotes}
                        maxLength={500}
                        placeholder="How was your workout?"
                    />
                </ScrollView>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#0a0a0a",
    },
    keyboardView: {
        flex: 1,
    },
    header: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingHorizontal: 8,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: "#1a1a1a",
    },
    title: {
        fontSize: 18,
        fontWeight: "600",
        color: "#ffffff",
    },
    form: {
        flex: 1,
    },
    formContent: {
        padding: 20,
    },
});

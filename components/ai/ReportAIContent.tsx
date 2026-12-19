import React, { useState } from "react";
import {
    KeyboardAvoidingView,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Sentry from "@sentry/react-native";
import Button from "../Button";

const REASONS = [
    "Offensive",
    "Harmful or unsafe advice",
    "Inaccurate",
    "Other",
];

// Sentry limits feedback messages to 4096 characters
const MAX_MESSAGE_LENGTH = 4096;

interface ReportAIContentProps {
    text: string;
    source: "ai_coach_chat" | "weekly_digest";
}

export default function ReportAIContent({ text, source }: ReportAIContentProps) {
    const [visible, setVisible] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [reason, setReason] = useState<string | null>(null);
    const [comment, setComment] = useState("");

    const open = () => {
        setSubmitted(false);
        setReason(null);
        setComment("");
        setVisible(true);
    };

    const close = () => setVisible(false);

    const submit = () => {
        if (!reason) return;

        const message = `AI content report: ${reason}\nComment: ${comment.trim() || "-"}\n\nReported text:\n${text}`;

        Sentry.captureFeedback(
            {
                message: message.slice(0, MAX_MESSAGE_LENGTH),
                source,
                tags: { ai_report_reason: reason, ai_report_source: source },
            },
            {
                // Full text, in case the message above was truncated
                attachments: [
                    { filename: "reported-text.txt", data: text, contentType: "text/plain" },
                ],
            }
        );
        setSubmitted(true);
    };

    return (
        <>
            <Pressable
                style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
                onPress={open}
                accessibilityRole="button"
                accessibilityLabel="Report this AI response"
            >
                <Ionicons name="flag-outline" size={14} color="#a0a0a0" />
                <Text style={styles.triggerText}>Report</Text>
            </Pressable>

            <Modal
                visible={visible}
                transparent
                animationType="fade"
                onRequestClose={close}
            >
                <KeyboardAvoidingView style={styles.flex} behavior="padding">
                    <Pressable style={styles.overlay} onPress={close}>
                        <Pressable
                            style={styles.modal}
                            onPress={(e) => e.stopPropagation()}
                        >
                            <View style={styles.iconContainer}>
                                <Ionicons
                                    name={submitted ? "checkmark" : "flag-outline"}
                                    size={32}
                                    color="#ccfa53"
                                />
                            </View>
                            <Text style={styles.title}>
                                {submitted ? "Report Sent" : "Report AI Response"}
                            </Text>

                            {submitted ? (
                                <>
                                    <Text style={styles.message}>
                                        Thank you. Your report has been sent to the developer for review.
                                    </Text>
                                    <View style={styles.buttons}>
                                        <Button title="Done" onPress={close} style={styles.button} />
                                    </View>
                                </>
                            ) : (
                                <>
                                    <ScrollView
                                        style={styles.scroll}
                                        keyboardShouldPersistTaps="handled"
                                    >
                                        <Text style={styles.message}>
                                            The reported AI response, your reason and your comment will be sent to the developer.
                                        </Text>
                                        {REASONS.map((option) => (
                                            <Pressable
                                                key={option}
                                                style={styles.option}
                                                onPress={() => setReason(option)}
                                                accessibilityRole="radio"
                                                accessibilityState={{ checked: reason === option }}
                                            >
                                                <Ionicons
                                                    name={reason === option ? "radio-button-on" : "radio-button-off"}
                                                    size={22}
                                                    color={reason === option ? "#ccfa53" : "#a0a0a0"}
                                                />
                                                <Text style={styles.optionLabel}>{option}</Text>
                                            </Pressable>
                                        ))}
                                        <TextInput
                                            style={styles.input}
                                            value={comment}
                                            onChangeText={setComment}
                                            placeholder="Add a comment (optional)"
                                            placeholderTextColor="#666666"
                                            multiline
                                            maxLength={500}
                                        />
                                    </ScrollView>
                                    <View style={styles.buttons}>
                                        <Button
                                            title="Cancel"
                                            onPress={close}
                                            variant="secondary"
                                            style={styles.button}
                                        />
                                        <Button
                                            title="Submit"
                                            onPress={submit}
                                            style={styles.button}
                                            disabled={!reason}
                                        />
                                    </View>
                                </>
                            )}
                        </Pressable>
                    </Pressable>
                </KeyboardAvoidingView>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    trigger: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 6,
        minHeight: 44,
        minWidth: 44,
    },
    pressed: {
        opacity: 0.7,
    },
    triggerText: {
        color: "#a0a0a0",
        fontSize: 13,
    },
    flex: {
        flex: 1,
    },
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0, 0, 0, 0.7)",
        justifyContent: "center",
        alignItems: "center",
        padding: 24,
    },
    modal: {
        backgroundColor: "#1a1a1a",
        borderRadius: 20,
        padding: 24,
        width: "100%",
        maxWidth: 340,
        maxHeight: "100%",
        alignItems: "center",
    },
    iconContainer: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: "rgba(204, 250, 83, 0.1)",
        justifyContent: "center",
        alignItems: "center",
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: "700",
        color: "#ffffff",
        marginBottom: 16,
        textAlign: "center",
    },
    scroll: {
        alignSelf: "stretch",
        flexGrow: 0,
        flexShrink: 1,
        marginBottom: 24,
    },
    message: {
        fontSize: 15,
        color: "#a0a0a0",
        textAlign: "center",
        lineHeight: 22,
        marginBottom: 12,
    },
    option: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 44,
    },
    optionLabel: {
        fontSize: 14,
        color: "#E0E0E0",
        flex: 1,
    },
    input: {
        backgroundColor: "#2a2a2a",
        borderRadius: 12,
        padding: 12,
        minHeight: 80,
        marginTop: 8,
        color: "#ffffff",
        fontSize: 14,
        textAlignVertical: "top",
    },
    buttons: {
        flexDirection: "row",
        gap: 12,
        width: "100%",
    },
    button: {
        flex: 1,
    },
});

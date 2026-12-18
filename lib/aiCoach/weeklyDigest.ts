import EventSource from "react-native-sse";
import { getUserProfile } from "../models/userProfile";
import type { AskAgentCallbacks } from "./ask";
import { API_URL } from "../constants";
import { showToast } from "../toastState";

export const generateWeeklyDigest = async (callbacks: AskAgentCallbacks) => {
    const profile = await getUserProfile();
    // Nothing may reach the AI provider while AI is off
    if (!profile?.ai_enabled) {
        callbacks.onError("Turn on AI features to generate a weekly digest.");
        return null;
    }
    const es = new EventSource(`${API_URL}/generate-weekly-digest`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            sync_token: profile.sync_token,
        })
    });

    es.addEventListener("message", (event: any) => {
        if (!event.data) return;

        try {
            const data = JSON.parse(event.data);

            if (data.type === "conversation_id") {
                callbacks.onConversationId(data.id, data.title);
                return;
            }

            if (data.type === "status") {
                callbacks.onStatus(data.message);
            } else if (data.type === "tool_call") {
                callbacks.onToolCall(data.tool, data.args);
            } else if (data.type === "tool_result") {
                callbacks.onToolResult(data.tool, data.result);
            } else if (data.type === "final_response") {
                callbacks.onFinalResponse(data.text);
                es.close();
            } else if (data.type === "error") {
                const errMsg = data.message || "An error occurred generating weekly digest.";
                showToast(errMsg, "error");
                callbacks.onError(errMsg);
                es.close();
            } else if (data.type === "close") {
                es.close();
            }
        } catch (err) {
            console.error("Failed to parse SSE event data:", err);
        }
    });

    es.addEventListener("error", (error: any) => {
        console.error("SSE error:", error);
        if (error && error.type === "error" && error.message && error.message.includes("closed")) {
            return;
        }

        const errMsg = "Sorry, I encountered an error generating your weekly digest.";
        showToast(errMsg, "error");
        callbacks.onError(errMsg);
        es.close();
    });

    return es;
};

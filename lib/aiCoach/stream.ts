import EventSource from "react-native-sse";
import { API_URL } from "../constants";
import { showToast } from "../toastState";

export interface AskAgentCallbacks {
    onConversationId: (id?: string | null, title?: string | null) => void;
    onStatus: (message: string) => void;
    onToolCall: (tool: string, args?: Record<string, any>, toolCallId?: string) => void;
    onToolResult: (tool: string, result?: any, toolCallId?: string) => void;
    onFinalResponse: (text: string) => void;
    onError: (message?: string) => void;
}

/** IANA time zone of the device, e.g. "America/New_York". */
export const getDeviceTimeZone = (): string | undefined => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    } catch {
        return undefined;
    }
};

/** Pulls the `detail` message out of a JSON HTTP error body, if any. */
const extractHttpDetail = (error: any): string | null => {
    const status = error?.xhrStatus;
    if (typeof status !== "number" || status < 400) return null;
    try {
        const parsed = JSON.parse(error.message);
        if (typeof parsed?.detail === "string") return parsed.detail;
    } catch {
        // not JSON
    }
    return null;
};

interface StreamOptions {
    defaultError: string;
    networkError: string;
}

/**
 * Opens a POST server-sent-events stream to the agent API and dispatches
 * the typed events to `callbacks`. Shared by the AI coach and weekly digest.
 */
export const openAgentStream = (
    path: string,
    body: Record<string, any>,
    callbacks: AskAgentCallbacks,
    options: StreamOptions
): EventSource => {
    const es = new EventSource(`${API_URL}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });

    let finished = false;
    const fail = (message: string) => {
        if (finished) return;
        finished = true;
        showToast(message, "error");
        callbacks.onError(message);
        es.close();
    };

    es.addEventListener("message", (event: any) => {
        if (!event.data || finished) return;

        try {
            const data = JSON.parse(event.data);

            if (data.type === "conversation_id") {
                callbacks.onConversationId(data.id, data.title);
            } else if (data.type === "status") {
                callbacks.onStatus(data.message);
            } else if (data.type === "tool_call") {
                callbacks.onToolCall(data.tool, data.args, data.tool_call_id);
            } else if (data.type === "tool_result") {
                callbacks.onToolResult(data.tool, data.result, data.tool_call_id);
            } else if (data.type === "final_response") {
                finished = true;
                callbacks.onFinalResponse(data.text);
                es.close();
            } else if (data.type === "error") {
                fail(data.message || options.defaultError);
            } else if (data.type === "close") {
                es.close();
            }
        } catch (err) {
            console.error("Failed to parse SSE event data:", err);
        }
    });

    es.addEventListener("error", (error: any) => {
        console.error("SSE error:", error?.xhrStatus ?? error?.type);
        // Ignore connection close events disguised as errors during normal operations
        if (error && error.type === "error" && error.message && typeof error.message === "string" && error.message.includes("closed")) {
            return;
        }
        fail(extractHttpDetail(error) || options.networkError);
    });

    return es;
};

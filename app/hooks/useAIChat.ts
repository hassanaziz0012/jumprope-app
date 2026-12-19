import { useState, useRef, useEffect } from "react";
import EventSource from "react-native-sse";
import { askAgent, type ToolDecision } from "../../lib/aiCoach/ask";
import { fetchConversationHistory, deleteConversation as deleteConversationApi } from "../../lib/aiCoach/chats";
import { createWorkout } from "../../lib/models/workout";
import { addRestDay } from "../../lib/models/restDays";
import { updateGoal } from "../../lib/models/goals";
import { LIMITS } from "../../lib/constants";
import { showToast } from "../../lib/toastState";

export interface Message {
    id: string;
    type: "user_message" | "ai_message" | "status" | "tool_call" | "error";
    text?: string;
    tool?: string;
    args?: Record<string, any>;
    result?: any;
    toolCallId?: string;
    status?: "pending" | "processing" | "approved" | "rejected";
    completed?: boolean;
}

export function useAIChat() {
    const [messages, setMessages] = useState<Message[]>([]);
    const [conversationTitle, setConversationTitle] = useState("");
    const [, setConversationId] = useState<string | null>(null);
    const eventSourceRef = useRef<EventSource | null>(null);
    // Identifies the current stream so callbacks from older streams are ignored
    const streamIdRef = useRef(0);
    const conversationIdRef = useRef<string | null>(null);
    const messagesRef = useRef<Message[]>([]);
    messagesRef.current = messages;
    // Tool messages being applied right now (guards double taps)
    const inFlightRef = useRef<Set<string>>(new Set());
    // Decisions made by the user, waiting to be sent when the last pending tool is resolved
    const decisionsRef = useRef<Map<string, ToolDecision | null>>(new Map());

    const updateConversationId = (id: string | null) => {
        conversationIdRef.current = id;
        setConversationId(id);
    };

    const stopStream = () => {
        streamIdRef.current += 1;
        if (eventSourceRef.current) {
            eventSourceRef.current.close();
            eventSourceRef.current = null;
        }
    };

    // Clean up EventSource on unmount
    useEffect(() => {
        return () => {
            if (eventSourceRef.current) {
                eventSourceRef.current.close();
            }
        };
    }, []);

    const startAgentStream = async (
        text: string,
        continueConversation: boolean = false,
        toolDecisions?: ToolDecision[]
    ) => {
        stopStream();
        const streamId = streamIdRef.current;
        const isCurrent = () => streamId === streamIdRef.current;

        const es = await askAgent(text, conversationIdRef.current, {
            onConversationId: (id, title) => {
                if (!isCurrent()) return;
                if (title) setConversationTitle(title);
                if (id) updateConversationId(id);
            },
            onStatus: (message) => {
                if (!isCurrent()) return;
                setMessages(prev => [
                    ...prev,
                    {
                        id: Date.now().toString() + Math.random(),
                        type: "status",
                        text: message
                    }
                ]);
            },
            onToolCall: (tool, args, toolCallId) => {
                if (!isCurrent()) return;
                setMessages(prev => [
                    ...prev,
                    {
                        id: Date.now().toString() + Math.random(),
                        type: "tool_call",
                        tool,
                        args,
                        toolCallId,
                        completed: false
                    }
                ]);
            },
            onToolResult: (tool, result, toolCallId) => {
                if (!isCurrent()) return;
                const isWriteTool = ["create_workout", "mark_rest_day", "set_goal"].includes(tool);
                setMessages(prev => {
                    const newMessages = [...prev];
                    for (let i = newMessages.length - 1; i >= 0; i--) {
                        const m = newMessages[i];
                        const matches = toolCallId && m.toolCallId ? m.toolCallId === toolCallId : m.tool === tool;
                        if (m.type === "tool_call" && matches && !m.completed) {
                            newMessages[i] = { 
                                ...newMessages[i], 
                                completed: true,
                                result,
                                status: isWriteTool ? "pending" : undefined 
                            };
                            break;
                        }
                    }
                    return newMessages;
                });
            },
            onFinalResponse: (text) => {
                if (!isCurrent()) return;
                setMessages(prev => [
                    ...prev,
                    {
                        id: Date.now().toString() + Math.random(),
                        type: "ai_message",
                        text
                    }
                ]);
                eventSourceRef.current = null;
            },
            onError: (message) => {
                if (!isCurrent()) return;
                setMessages(prev => [
                    ...prev,
                    {
                        id: Date.now().toString() + Math.random(),
                        type: "error",
                        text: message || "An error occurred."
                    }
                ]);
                eventSourceRef.current = null;
            }
        }, continueConversation, toolDecisions);

        if (!isCurrent()) {
            // The user switched chats while the request was starting
            es.close();
            return;
        }
        eventSourceRef.current = es;
    };

    const userMessageCount = messages.filter(m => m.type === "user_message").length;

    const sendMessage = async (text: string) => {
        if (userMessageCount >= LIMITS.AI_CHAT_MESSAGES) return;

        // Add message to state
        const newMessage: Message = {
            id: Date.now().toString(),
            text,
            type: "user_message"
        };
        
        setMessages(prev => [...prev, newMessage]);
        
        // If it's the first message, set the title
        if (messages.length === 0) {
            setConversationTitle("New Conversation"); // Would realistically be generated by AI
        }
        
        await startAgentStream(text, false);
    };

    const setToolStatus = (msgId: string, status: Message["status"]) => {
        setMessages(prev => prev.map(m => m.id === msgId ? { ...m, status } : m));
    };

    // Once every pending tool call is decided, tell the server and let the agent continue
    const continueAfterDecision = async (msgId: string, decision: ToolDecision | null) => {
        decisionsRef.current.set(msgId, decision);
        const stillWaiting = messagesRef.current.some(
            m => m.type === "tool_call" && m.id !== msgId && (m.status === "pending" || m.status === "processing")
                && !decisionsRef.current.has(m.id)
        );
        if (stillWaiting) return;

        const decisions = Array.from(decisionsRef.current.values()).filter((d): d is ToolDecision => d !== null);
        decisionsRef.current.clear();
        await startAgentStream("", true, decisions);
    };

    const approveTool = async (msgId: string) => {
        const msg = messagesRef.current.find(m => m.id === msgId);
        if (!msg || !msg.tool || !msg.result || msg.status !== "pending") return;
        if (inFlightRef.current.has(msgId)) return;
        inFlightRef.current.add(msgId);
        // Mark as processing synchronously so a second tap does nothing
        setToolStatus(msgId, "processing");

        try {
            if (msg.tool === "create_workout") {
                await createWorkout({
                    date: msg.result.date,
                    duration: msg.result.duration,
                    totalSkips: msg.result.total_skips,
                    avgSkipsPerMinute: msg.result.avg_skips_per_minute,
                    trips: msg.result.trips,
                    calories: msg.result.calories,
                    heartRateAvg: msg.result.heart_rate_avg,
                    heartRateMax: msg.result.heart_rate_max,
                    notes: msg.result.notes
                });
            } else if (msg.tool === "mark_rest_day") {
                await addRestDay(msg.result.date);
            } else if (msg.tool === "set_goal") {
                await updateGoal(msg.result.updated_goal, msg.result.new_value);
            }
        } catch (err) {
            console.error("Failed to apply changes to local database:", err);
            // Roll back so the user can try again
            setToolStatus(msgId, "pending");
            showToast("Couldn't save that change. Please try again.", "error");
            inFlightRef.current.delete(msgId);
            return;
        }

        setToolStatus(msgId, "approved");
        try {
            await continueAfterDecision(
                msgId,
                msg.toolCallId ? { tool_call_id: msg.toolCallId, approved: true } : null
            );
        } finally {
            inFlightRef.current.delete(msgId);
        }
    };

    const rejectTool = async (msgId: string) => {
        const msg = messagesRef.current.find(m => m.id === msgId);
        if (!msg || msg.status !== "pending" || inFlightRef.current.has(msgId)) return;
        inFlightRef.current.add(msgId);
        setToolStatus(msgId, "rejected");
        try {
            await continueAfterDecision(
                msgId,
                msg.toolCallId ? { tool_call_id: msg.toolCallId, approved: false } : null
            );
        } finally {
            inFlightRef.current.delete(msgId);
        }
    };

    const selectConversation = async (id: string, title: string) => {
        stopStream();
        decisionsRef.current.clear();
        updateConversationId(id);
        setConversationTitle(title);
        // Clear messages while we load the new ones
        setMessages([]);

        try {
            const history = await fetchConversationHistory(id);
            // Ignore the result if the user already switched to another chat
            if (!history || conversationIdRef.current !== id) return;
            const formattedMessages: Message[] = history.messages.reduce((acc: Message[], msg, index) => {
                if (msg.role === "tool" || msg.role === "function") {
                    return acc;
                }

                if (msg.tool_calls && Array.isArray(msg.tool_calls)) {
                    msg.tool_calls.forEach((tc, tcIndex) => {
                        acc.push({
                            id: `tc-${msg.id || Date.now()}-${index}-${tcIndex}`,
                            type: "tool_call",
                            tool: tc.name,
                            args: tc.args,
                            completed: true
                        });
                    });
                }

                if (msg.content) {
                    acc.push({
                        id: `msg-${msg.id || Date.now()}-${index}`,
                        type: msg.role === "user" ? "user_message" : "ai_message",
                        text: msg.content,
                    });
                }

                return acc;
            }, []);

            setMessages(formattedMessages);
        } catch {
            if (conversationIdRef.current !== id) return;
            setMessages([{
                id: Date.now().toString(),
                type: "error",
                text: "Failed to load conversation history."
            }]);
        }
    };

    const clearChat = () => {
        stopStream();
        decisionsRef.current.clear();
        setMessages([]);
        setConversationTitle("");
        updateConversationId(null);
    };

    const deleteConversation = async () => {
        stopStream();
        const id = conversationIdRef.current;
        if (id) {
            try {
                await deleteConversationApi(id);
            } catch (err) {
                console.error("Failed to delete conversation:", err);
                showToast("Couldn't delete the conversation. Please try again.", "error");
                return;
            }
        }
        decisionsRef.current.clear();
        setMessages([]);
        setConversationTitle("");
        updateConversationId(null);
    };

    return {
        messages,
        userMessageCount,
        conversationTitle,
        sendMessage,
        approveTool,
        rejectTool,
        selectConversation,
        clearChat,
        deleteConversation
    };
}

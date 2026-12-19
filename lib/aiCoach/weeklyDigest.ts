import { getUserProfile } from "../models/userProfile";
import { getDeviceTimeZone, openAgentStream, type AskAgentCallbacks } from "./stream";

export const generateWeeklyDigest = async (callbacks: AskAgentCallbacks) => {
    const profile = await getUserProfile();
    // Nothing may reach the AI provider while AI is off
    if (!profile?.ai_enabled) {
        callbacks.onError("Turn on AI features to generate a weekly digest.");
        return null;
    }
    return openAgentStream(
        "/generate-weekly-digest",
        {
            sync_token: profile.sync_token,
            timezone: getDeviceTimeZone(),
        },
        callbacks,
        {
            defaultError: "An error occurred generating weekly digest.",
            networkError: "Sorry, I encountered an error generating your weekly digest.",
        }
    );
};

import { Image } from "expo-image";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

/** Outer frame shared by the shareable cards. */
export function ShareableCardFrame({ children }: { children: ReactNode }) {
    return <View style={styles.container}>{children}</View>;
}

/** Big centred stat under the header. */
export function ShareableHeroStat({ value, label, labelStyle }: { value: string; label: string; labelStyle: object }) {
    return (
        <View style={styles.heroStat}>
            <Text style={styles.heroValue}>{value}</Text>
            <Text style={labelStyle}>{label}</Text>
        </View>
    );
}

/** Wrapping grid that holds the stat items. */
export function ShareableStatsGrid({ children }: { children: ReactNode }) {
    return <View style={styles.statsGrid}>{children}</View>;
}

/** Branding footer shared by the shareable cards. */
export function ShareableCardFooter() {
    return (
        <View style={styles.footer}>
            <View style={styles.brandingRow}>
                <Image
                    source={require("../assets/images/icon.png")}
                    style={styles.logo}
                    contentFit="contain"
                />
                <Text style={styles.appName}>Jumprope Tracker</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: "#1a1a1a",
        padding: 24,
        borderRadius: 20,
        width: "100%",
        maxWidth: 360,
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 10,
        },
        shadowOpacity: 0.3,
        shadowRadius: 20,
        elevation: 10,
    },
    heroStat: {
        alignItems: "center",
        marginBottom: 24,
        borderBottomWidth: 1,
        borderBottomColor: "#2a2a2a",
        paddingBottom: 24,
    },
    heroValue: {
        fontSize: 56,
        fontWeight: "700",
        color: "#ffffff",
        lineHeight: 64,
        letterSpacing: -1,
    },
    statsGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        rowGap: 24,
        marginBottom: 32,
    },
    footer: {
        flexDirection: "row",
        justifyContent: "flex-end",
        alignItems: "center",
        paddingTop: 20,
        borderTopWidth: 1,
        borderTopColor: "#2a2a2a",
    },
    brandingRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    logo: {
        width: 24,
        height: 24,
        borderRadius: 6,
    },
    appName: {
        fontSize: 14,
        fontWeight: "700",
        color: "#ffffff",
        opacity: 0.8,
    },
});

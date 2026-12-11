import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

export const palette = {
  background: "#0B1016",
  surface: "#151D26",
  surfaceRaised: "#1A2530",
  border: "#283441",
  text: "#F5F7FA",
  muted: "#98A6B5",
  amber: "#F3C65F",
  amberDeep: "#D8A93D",
  teal: "#42CCA5",
  coral: "#FF7A83",
  blue: "#7FB5FF",
};

export function ScreenFrame({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <SafeAreaView edges={["top"]} style={[styles.frame, style]}>{children}</SafeAreaView>;
}

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function Eyebrow({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[styles.eyebrow, style]}>{children}</Text>;
}

export function SectionHeading({
  title,
  action,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={10}>
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon = "sparkles-outline",
  title,
  message,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
}) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={22} color={palette.amber} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMessage}>{message}</Text>
    </View>
  );
}

export function InlineNotice({ children, tone = "success" }: { children: ReactNode; tone?: "success" | "error" }) {
  return (
    <View style={[styles.notice, tone === "error" ? styles.noticeError : styles.noticeSuccess]}>
      <Ionicons
        name={tone === "error" ? "alert-circle-outline" : "checkmark-circle-outline"}
        size={17}
        color={tone === "error" ? palette.coral : palette.teal}
      />
      <Text style={[styles.noticeText, tone === "error" && { color: palette.coral }]}>{children}</Text>
    </View>
  );
}

export const baseStyles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 18 },
  body: { color: palette.text, fontSize: 14, lineHeight: 21 },
  muted: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  label: { color: palette.muted, fontSize: 12, fontWeight: "600", letterSpacing: 0.3 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    backgroundColor: palette.surfaceRaised,
    paddingHorizontal: 15,
    color: palette.text,
    fontSize: 16,
  },
});

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: palette.background },
  panel: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
  },
  eyebrow: { color: palette.muted, fontSize: 10, fontWeight: "700", letterSpacing: 1.15 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 15 },
  sectionTitle: { color: palette.text, fontSize: 16, fontWeight: "700", letterSpacing: -0.2 },
  actionText: { color: palette.amber, fontWeight: "700", fontSize: 12 },
  emptyState: { alignItems: "center", paddingVertical: 22, paddingHorizontal: 14 },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: "rgba(243,198,95,0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyTitle: { color: palette.text, fontWeight: "700", fontSize: 14, marginBottom: 5 },
  emptyMessage: { color: palette.muted, fontSize: 12, lineHeight: 18, textAlign: "center", maxWidth: 240 },
  notice: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 8 },
  noticeSuccess: { backgroundColor: "rgba(66,204,165,0.10)", borderColor: "rgba(66,204,165,0.2)", borderWidth: 1 },
  noticeError: { backgroundColor: "rgba(255,122,131,0.10)", borderColor: "rgba(255,122,131,0.2)", borderWidth: 1 },
  noticeText: { color: palette.teal, fontSize: 12, fontWeight: "600", flex: 1 },
});

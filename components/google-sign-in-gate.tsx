import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenFrame, palette } from "@/components/ledger-ui";
import { useExpenseStore } from "@/lib/expense-store";

export function GoogleSignInGate({ children }: { children: ReactNode }) {
  const { authStatus, connectGoogle, hydrated, pendingGoogleMerge } = useExpenseStore();
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isAndroid = Platform.OS === "android";

  useEffect(() => {
    if (!isAndroid || authStatus !== "signed-in" || !pendingGoogleMerge) return;
    if (!pathname.endsWith("/settings")) router.replace("/(tabs)/settings");
  }, [authStatus, isAndroid, pathname, pendingGoogleMerge, router]);

  if (!isAndroid) return <>{children}</>;

  if (!hydrated || authStatus === "checking") {
    return (
      <ScreenFrame style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={palette.amber} />
        <Text style={styles.loadingText}>Loading your on-device records…</Text>
      </ScreenFrame>
    );
  }

  if (authStatus === "signed-in") return <>{children}</>;

  const signIn = async () => {
    setBusy(true);
    setError("");
    try {
      await connectGoogle();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Google sign-in could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenFrame>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.brandMark}>
          <Ionicons name="wallet-outline" size={30} color={palette.amber} />
        </View>
        <Text style={styles.eyebrow}>EXPENSE TRACKER</Text>
        <Text style={styles.title}>Your money story, kept for the long run.</Text>
        <Text style={styles.subtitle}>
          Sign in with Google to continue. Keep records on this phone and bring them back on another device with the same account.
        </Text>

        <View style={styles.storageCard}>
          <View style={styles.storageRow}>
            <View style={styles.storageIcon}><Ionicons name="phone-portrait-outline" size={18} color={palette.teal} /></View>
            <View style={styles.storageCopy}>
              <Text style={styles.storageTitle}>Saved on your phone</Text>
              <Text style={styles.storageText}>Your records stay available offline on a device you have signed in on before.</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.storageRow}>
            <View style={styles.storageIcon}><Ionicons name="cloud-done-outline" size={18} color={palette.blue} /></View>
            <View style={styles.storageCopy}>
              <Text style={styles.storageTitle}>Backed up to your account</Text>
              <Text style={styles.storageText}>Changes sync automatically to the app’s private cloud when you’re online.</Text>
            </View>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
          onPress={signIn}
          disabled={busy || !hydrated}
          style={({ pressed }) => [styles.googleButton, pressed && styles.pressed, busy && styles.disabled]}
        >
          {busy ? <ActivityIndicator size="small" color={palette.background} /> : <Ionicons name="logo-google" size={19} color="#202124" />}
          <Text style={styles.googleButtonText}>{busy ? "Signing in…" : "Continue with Google"}</Text>
        </Pressable>

        {error ? (
          <View accessibilityRole="alert" style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={palette.coral} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Text style={styles.privacyText}>
          Google is used only to verify your identity. Expense records are not saved in Gmail or Google Drive. A new device needs an internet connection for sign-in and its first restore.
        </Text>
      </ScrollView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  loadingScreen: { alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  loadingText: { color: palette.muted, fontSize: 13, fontWeight: "600" },
  scroll: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 32, alignItems: "center" },
  brandMark: { width: 66, height: 66, borderRadius: 22, backgroundColor: "rgba(243,198,95,0.12)", borderColor: "rgba(243,198,95,0.24)", borderWidth: 1, alignItems: "center", justifyContent: "center", marginBottom: 18 },
  eyebrow: { color: palette.amber, fontSize: 10, fontWeight: "800", letterSpacing: 1.8, marginBottom: 11 },
  title: { color: palette.text, fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.7, textAlign: "center", maxWidth: 340 },
  subtitle: { color: palette.muted, fontSize: 13, lineHeight: 20, textAlign: "center", marginTop: 12, maxWidth: 340 },
  storageCard: { width: "100%", maxWidth: 380, paddingHorizontal: 15, paddingVertical: 4, borderRadius: 18, backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1, marginTop: 25 },
  storageRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  storageIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: palette.surfaceRaised, alignItems: "center", justifyContent: "center" },
  storageCopy: { flex: 1, gap: 3 },
  storageTitle: { color: palette.text, fontSize: 12, fontWeight: "800" },
  storageText: { color: palette.muted, fontSize: 10, lineHeight: 15 },
  divider: { height: 1, backgroundColor: palette.border },
  googleButton: { width: "100%", maxWidth: 380, minHeight: 52, borderRadius: 14, backgroundColor: "#FFFFFF", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 11, marginTop: 20 },
  googleButtonText: { color: "#202124", fontSize: 14, fontWeight: "800" },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.65 },
  errorBox: { width: "100%", maxWidth: 380, flexDirection: "row", alignItems: "flex-start", gap: 9, borderWidth: 1, borderColor: "rgba(255,122,131,0.28)", backgroundColor: "rgba(255,122,131,0.09)", borderRadius: 12, padding: 12, marginTop: 14 },
  errorText: { flex: 1, color: palette.coral, fontSize: 11, lineHeight: 16 },
  privacyText: { maxWidth: 360, color: "#8291A0", fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 20 },
});

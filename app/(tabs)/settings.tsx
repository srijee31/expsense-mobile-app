import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { InlineNotice, Panel, palette, ScreenFrame, SectionHeading } from "@/components/ledger-ui";
import { buildExpensesCsv, monthKey } from "@/lib/expense-domain";
import { useExpenseStore } from "@/lib/expense-store";

export default function SettingsScreen() {
  const router = useRouter();
  const { categories, expenses, incomes, addCategory, setIncome, hydrated, googleEmail, syncStatus, pendingGoogleMerge, connectGoogle, confirmGoogleMerge: finishGoogleMerge, cancelGoogleMerge: cancelGoogleMergeStore, disconnectGoogle, syncNow } = useExpenseStore();
  const [incomeMonth, setIncomeMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [incomeDraft, setIncomeDraft] = useState<{ key: string; value: string } | null>(null);
  const [categoryText, setCategoryText] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"success" | "error">("success");
  const [exporting, setExporting] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const incomeKey = monthKey(incomeMonth);
  const incomeText = incomeDraft?.key === incomeKey
    ? incomeDraft.value
    : incomes[incomeKey]
      ? String(incomes[incomeKey])
      : "";
  const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(incomeMonth);

  const showNotice = (message: string, tone: "success" | "error" = "success") => {
    setNotice(message);
    setNoticeTone(tone);
  };

  const changeMonth = (delta: number) => {
    setIncomeMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
    setNotice("");
  };

  const saveIncome = async () => {
    const value = incomeText.trim() === "" ? 0 : Number(incomeText);
    if (!Number.isFinite(value) || value < 0) {
      showNotice("Enter a valid income amount of zero or more.", "error");
      return;
    }
    const saved = await setIncome(incomeMonth, value);
    if (saved) setIncomeDraft(null);
    showNotice(saved ? `Income saved for ${monthLabel}.` : "Could not save this change on the device.", saved ? "success" : "error");
  };

  const saveCategory = async () => {
    const result = await addCategory(categoryText);
    if (result === "added") {
      setCategoryText("");
      showNotice("Category added and ready for future expenses.");
    } else if (result === "duplicate") {
      showNotice("That category already exists.", "error");
    } else if (result === "invalid") {
      showNotice("Enter a category name up to 24 characters.", "error");
    } else {
      showNotice("Could not save this category on the device.", "error");
    }
  };

  const exportCsv = async () => {
    if (!expenses.length) {
      showNotice("Add an expense before exporting your CSV.", "error");
      return;
    }
    setExporting(true);
    setNotice("");
    const fileName = `expense-report-${new Date().toISOString().slice(0, 10)}.csv`;
    const csv = buildExpensesCsv(expenses);
    try {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        URL.revokeObjectURL(url);
        showNotice("CSV downloaded. Your records remain on this device.");
        return;
      }

      const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
      if (!directory) throw new Error("A local export folder is not available.");
      const fileUri = `${directory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: FileSystem.EncodingType.UTF8 });
      if (!(await Sharing.isAvailableAsync())) {
        showNotice("The CSV file was created, but sharing is unavailable on this device.", "error");
        return;
      }
      await Sharing.shareAsync(fileUri, {
        mimeType: "text/csv",
        dialogTitle: "Export your expenses",
        UTI: "public.comma-separated-values-text",
      });
      showNotice("CSV ready to share.");
    } catch {
      showNotice("Could not create the CSV file. Please try again.", "error");
    } finally {
      setExporting(false);
    }
  };

  const linkGoogle = async () => {
    setAccountBusy(true);
    setNotice("");
    try {
      await connectGoogle();
      showNotice("Google account connected. Your records are backed up to the app cloud.");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Could not connect your Google account.", "error");
    } finally {
      setAccountBusy(false);
    }
  };

  const unlinkGoogle = async () => {
    setAccountBusy(true);
    try {
      await disconnectGoogle();
      showNotice("Signed out. Your on-device records and cloud backup are kept.");
    } catch {
      showNotice("Could not sign out of Google. Your local records are unchanged.", "error");
    } finally {
      setAccountBusy(false);
    }
  };

  const confirmGoogleMerge = async () => {
    setAccountBusy(true);
    try {
      await finishGoogleMerge();
      showNotice("Records merged and the combined backup was saved.");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Could not merge these records.", "error");
    } finally {
      setAccountBusy(false);
    }
  };

  const cancelGoogleMerge = async () => {
    setAccountBusy(true);
    try {
      await cancelGoogleMergeStore();
      showNotice("Merge cancelled. Both copies are unchanged; backup sync is paused until you retry.");
    } catch {
      showNotice("Could not finish cancelling the merge. Your local records are unchanged.", "error");
    } finally {
      setAccountBusy(false);
    }
  };

  const retryGoogleSync = async () => {
    setAccountBusy(true);
    try {
      await syncNow();
      showNotice("Backup is up to date.");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Could not sync right now.", "error");
    } finally {
      setAccountBusy(false);
    }
  };

  return (
    <ScreenFrame>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.eyebrow}>MAKE IT YOURS</Text>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.subtitle}>Your budget and categories, kept simple.</Text>
        </View>

        {notice ? <InlineNotice tone={noticeTone}>{notice}</InlineNotice> : null}

        <Panel>
          <SectionHeading title="Monthly income" />
          <View style={styles.monthRow}>
            <Pressable accessibilityLabel="Previous month" onPress={() => changeMonth(-1)} style={styles.monthArrow}>
              <Ionicons name="chevron-back" size={18} color={palette.text} />
            </Pressable>
            <Text style={styles.monthLabel}>{monthLabel}</Text>
            <Pressable accessibilityLabel="Next month" onPress={() => changeMonth(1)} style={styles.monthArrow}>
              <Ionicons name="chevron-forward" size={18} color={palette.text} />
            </Pressable>
          </View>
          <Text style={styles.fieldLabel}>INCOME AMOUNT (INR)</Text>
          <View style={styles.inputWrap}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              accessibilityLabel="Monthly income amount"
              value={incomeText}
              onChangeText={(value) => setIncomeDraft({ key: incomeKey, value })}
              keyboardType="decimal-pad"
              placeholder="e.g. 50,000"
              placeholderTextColor="#738191"
              style={styles.incomeInput}
              maxLength={14}
            />
          </View>
          <Text style={styles.help}>Saved separately for each month. Leave blank if you do not want a budget for this month.</Text>
          <Pressable onPress={saveIncome} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
            <Text style={styles.primaryButtonText}>Save monthly income</Text>
          </Pressable>
        </Panel>

        <Panel>
          <SectionHeading title="Expense categories" />
          <Text style={styles.helpTop}>Add categories that match the way you spend. They’ll stay available for future entries.</Text>
          <View style={styles.categoryInputRow}>
            <TextInput
              accessibilityLabel="New expense category"
              value={categoryText}
              onChangeText={setCategoryText}
              placeholder="e.g. Pet care"
              placeholderTextColor="#738191"
              maxLength={24}
              returnKeyType="done"
              onSubmitEditing={saveCategory}
              style={styles.categoryInput}
            />
            <Pressable accessibilityLabel="Add category" onPress={saveCategory} style={styles.addCategoryButton}>
              <Ionicons name="add" size={21} color={palette.background} />
            </Pressable>
          </View>
          <View style={styles.chips}>
            {categories.map((category) => (
              <View key={category} style={styles.categoryChip}>
                <Text style={styles.categoryChipText}>{category}</Text>
              </View>
            ))}
          </View>
        </Panel>

        <Panel>
          <SectionHeading title="Import historical expenses" />
          <Text style={styles.helpTop}>Choose a CSV saved on your phone. Review its rows before adding them; existing records are never replaced.</Text>
          <Pressable onPress={() => router.push("/import-history")} style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
            <Ionicons name="download-outline" size={18} color={palette.amber} />
            <Text style={styles.secondaryButtonText}>Review a CSV import</Text>
          </Pressable>
        </Panel>

        <Panel>
          <SectionHeading title="Export your records" />
          <Text style={styles.helpTop}>Create a CSV of all your expense entries, then save it or send it using your phone’s share menu.</Text>
          <View style={styles.exportMeta}>
            <Ionicons name="document-text-outline" size={19} color={palette.amber} />
            <Text style={styles.exportMetaText}>{expenses.length} {expenses.length === 1 ? "expense" : "expenses"} · CSV format</Text>
          </View>
          <Pressable onPress={exportCsv} disabled={exporting} style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed, exporting && { opacity: 0.6 }]}>
            <Ionicons name="share-outline" size={18} color={palette.amber} />
            <Text style={styles.secondaryButtonText}>{exporting ? "Preparing file…" : "Export CSV"}</Text>
          </Pressable>
        </Panel>

        <Panel>
          <SectionHeading title="Google sign-in & backup" />
          <Text style={styles.helpTop}>Your records are saved on this phone and automatically backed up to the app’s private cloud under your Google identity. Use the same account on another device to restore them. The backup is not stored in Gmail or Google Drive.</Text>
          {googleEmail ? (
            <>
              <Text style={styles.accountEmail}>{googleEmail}</Text>
              <Text style={styles.help}>Sync status: {syncStatus === "syncing" ? "Syncing…" : syncStatus === "synced" ? "Backed up" : syncStatus === "error" ? "Backup needs attention" : "Ready"}</Text>
              {syncStatus === "error" ? (
                <Pressable onPress={retryGoogleSync} disabled={accountBusy} style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed, accountBusy && { opacity: 0.6 }]}>
                  <Text style={styles.secondaryButtonText}>{accountBusy ? "Trying…" : "Retry backup"}</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={unlinkGoogle} disabled={accountBusy} style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed, accountBusy && { opacity: 0.6 }]}>
                <Text style={styles.secondaryButtonText}>{accountBusy ? "Please wait…" : "Sign out"}</Text>
              </Pressable>
            </>
          ) : (
            <Pressable onPress={linkGoogle} disabled={accountBusy || !hydrated} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, (accountBusy || !hydrated) && { opacity: 0.6 }]}>
              <Text style={styles.primaryButtonText}>{!hydrated ? "Loading your records…" : accountBusy ? "Connecting…" : "Sign in with Google"}</Text>
            </Pressable>
          )}
        </Panel>

        <Modal visible={!!pendingGoogleMerge} transparent animationType="fade" onRequestClose={cancelGoogleMerge}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Merge existing records?</Text>
              <Text style={styles.modalText}>
                Combine the current device and cloud copies of your expenses, monthly income, and categories. Matching expense IDs keep the device version; the combined data replaces the cloud copy only after you confirm.
              </Text>
              <Text style={styles.modalCounts}>This device: {pendingGoogleMerge?.localExpenseCount ?? 0} expenses · Cloud: {pendingGoogleMerge?.cloudExpenseCount ?? 0} expenses</Text>
              <Pressable onPress={confirmGoogleMerge} disabled={accountBusy} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, accountBusy && { opacity: 0.6 }]}>
                <Text style={styles.primaryButtonText}>{accountBusy ? "Merging…" : "Merge and back up"}</Text>
              </Pressable>
              <Pressable onPress={cancelGoogleMerge} disabled={accountBusy} style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed, accountBusy && { opacity: 0.6 }]}>
                <Text style={styles.cancelButtonText}>Cancel — keep both copies unchanged</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        <View style={styles.privacyCard}>
          <View style={styles.privacyIcon}><Ionicons name="lock-closed-outline" size={17} color={palette.teal} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.privacyTitle}>{googleEmail ? "Private app cloud backup" : "Stored on this device"}</Text>
            <Text style={styles.privacyText}>{googleEmail ? "Your records stay on this device and sync to the app’s private cloud under your Google account. Google is used only for identity; no Gmail or Drive access is requested. Signing out requires sign-in again to use the Android app, but keeps both copies." : "The installed Android app requires Google sign-in before use. Records stay on the phone for offline use and sync to the app’s private cloud when online. No Gmail or Google Drive access is requested."}</Text>
          </View>
        </View>
        <Text style={styles.version}>Expense Tracker · INR</Text>
      </ScrollView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32, gap: 15 },
  header: { gap: 5, marginBottom: 3 },
  eyebrow: { color: palette.amber, fontWeight: "800", fontSize: 9, letterSpacing: 1.2 },
  title: { color: palette.text, fontSize: 30, fontWeight: "800", letterSpacing: -0.8 },
  subtitle: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  monthRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 17 },
  monthArrow: { width: 36, height: 36, borderRadius: 12, backgroundColor: palette.surfaceRaised, alignItems: "center", justifyContent: "center" },
  monthLabel: { color: palette.text, fontWeight: "700", fontSize: 15 },
  fieldLabel: { color: palette.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.9, marginBottom: 8 },
  inputWrap: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: palette.border, borderRadius: 14, backgroundColor: palette.surfaceRaised, paddingHorizontal: 14 },
  rupee: { color: palette.amber, fontSize: 18, fontWeight: "800", paddingRight: 7 },
  incomeInput: { flex: 1, color: palette.text, fontSize: 17, fontWeight: "700", minHeight: 52 },
  help: { color: palette.muted, fontSize: 10, lineHeight: 16, marginTop: 9 },
  helpTop: { color: palette.muted, fontSize: 11, lineHeight: 17, marginTop: -7, marginBottom: 12 },
  primaryButton: { minHeight: 46, borderRadius: 13, backgroundColor: palette.amber, alignItems: "center", justifyContent: "center", marginTop: 15 },
  primaryButtonText: { color: palette.background, fontWeight: "800", fontSize: 13 },
  pressed: { opacity: 0.78 },
  categoryInputRow: { flexDirection: "row", gap: 8 },
  categoryInput: { flex: 1, minHeight: 48, borderWidth: 1, borderColor: palette.border, borderRadius: 13, backgroundColor: palette.surfaceRaised, color: palette.text, paddingHorizontal: 13, fontSize: 14 },
  addCategoryButton: { width: 48, height: 48, borderRadius: 13, backgroundColor: palette.amber, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 14 },
  categoryChip: { backgroundColor: palette.surfaceRaised, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20 },
  categoryChipText: { color: palette.text, fontSize: 10, fontWeight: "600" },
  exportMeta: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12, borderBottomColor: palette.border, borderBottomWidth: 1 },
  exportMetaText: { color: palette.text, fontSize: 12, fontWeight: "600" },
  secondaryButton: { minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: "rgba(243,198,95,0.45)", backgroundColor: "rgba(243,198,95,0.08)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 13 },
  secondaryButtonText: { color: palette.amber, fontWeight: "800", fontSize: 13 },
  privacyCard: { flexDirection: "row", alignItems: "flex-start", gap: 11, padding: 15, backgroundColor: "rgba(66,204,165,0.06)", borderColor: "rgba(66,204,165,0.18)", borderWidth: 1, borderRadius: 17 },
  privacyIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: "rgba(66,204,165,0.12)", alignItems: "center", justifyContent: "center" },
  privacyTitle: { color: palette.teal, fontSize: 12, fontWeight: "800", marginBottom: 4 },
  privacyText: { color: palette.muted, fontSize: 10, lineHeight: 16 },
  version: { textAlign: "center", color: "#718090", fontSize: 10 },
  accountEmail: { color: palette.text, fontSize: 13, fontWeight: "700", marginTop: 2 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "center", padding: 22 },
  modalCard: { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1, borderRadius: 20, padding: 20 },
  modalTitle: { color: palette.text, fontSize: 18, fontWeight: "800", marginBottom: 10 },
  modalText: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  modalCounts: { color: palette.text, fontSize: 11, fontWeight: "700", marginTop: 13 },
  cancelButton: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 7 },
  cancelButtonText: { color: palette.muted, fontSize: 11, fontWeight: "700", textAlign: "center" },
});

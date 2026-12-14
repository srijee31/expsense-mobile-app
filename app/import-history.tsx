import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { InlineNotice, Panel, palette, ScreenFrame, SectionHeading } from "@/components/ledger-ui";
import { formatCurrency, type ExpenseRecord } from "@/lib/expense-domain";
import { parseExpenseImportCsv, planExpenseImport } from "@/lib/expense-import";
import { useExpenseStore, type ExpenseImportStoreResult } from "@/lib/expense-store";

export default function ImportHistoryScreen() {
  const router = useRouter();
  const { expenses, importExpenseRecords, pendingGoogleMerge, authStatus, googleEmail, syncStatus } = useExpenseStore();
  const [rows, setRows] = useState<ExpenseRecord[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [skipExactMatches, setSkipExactMatches] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"success" | "error">("success");
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<ExpenseImportStoreResult | null>(null);

  const fullPlan = useMemo(
    () => rows ? planExpenseImport(expenses, rows) : null,
    [expenses, rows],
  );
  const selectedPlan = useMemo(
    () => rows ? planExpenseImport(expenses, rows, { skipExactMatches }) : null,
    [expenses, rows, skipExactMatches],
  );
  const categoryCounts = useMemo(() => {
    if (!rows) return [];
    const counts = rows.reduce<Record<string, number>>((result, row) => {
      result[row.category] = (result[row.category] ?? 0) + 1;
      return result;
    }, {});
    return Object.entries(counts).sort(([left], [right]) => left.localeCompare(right));
  }, [rows]);

  const showNotice = (message: string, tone: "success" | "error" = "success") => {
    setNotice(message);
    setNoticeTone(tone);
  };

  const readSelectedFile = async (uri: string) => {
    if (Platform.OS === "web") {
      const response = await fetch(uri);
      if (!response.ok) throw new Error("The selected CSV could not be read.");
      return response.text();
    }
    return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
  };

  const chooseCsv = async () => {
    if (pendingGoogleMerge) {
      showNotice("Resolve the existing local/cloud merge in Settings before importing.", "error");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const selection = await DocumentPicker.getDocumentAsync({
        type: ["text/csv", "text/*", "application/csv", "application/vnd.ms-excel"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (selection.canceled) return;

      const asset = selection.assets[0];
      if (!asset) throw new Error("No file was selected.");
      setRows(null);
      setLastResult(null);
      setFileName(asset.name || "Selected CSV");
      const csv = await readSelectedFile(asset.uri);
      const parsed = parseExpenseImportCsv(csv);
      setRows(parsed);
      setSkipExactMatches(false);
      showNotice(`Validated ${parsed.length.toLocaleString("en-IN")} expense rows.`);
    } catch (error) {
      setRows(null);
      setFileName("");
      setLastResult(null);
      showNotice(error instanceof Error ? error.message : "Could not read this CSV. Please choose another file.", "error");
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async () => {
    if (!rows || !selectedPlan || !selectedPlan.rowsToAdd.length || busy) return;
    if (Platform.OS === "android" && authStatus !== "signed-in") {
      showNotice("Sign in with Google before importing expenses.", "error");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const result = await importExpenseRecords(rows, { skipExactMatches });
      setLastResult(result);
      if (!result.saved) {
        showNotice(result.error ?? "The import was not saved.", "error");
        return;
      }
      const parts = [`Added ${result.added.toLocaleString("en-IN")} ${result.added === 1 ? "expense" : "expenses"}`];
      if (result.skippedExistingIds) parts.push(`skipped ${result.skippedExistingIds} already-imported ID${result.skippedExistingIds === 1 ? "" : "s"}`);
      if (result.skippedExactMatches) parts.push(`skipped ${result.skippedExactMatches} exact match${result.skippedExactMatches === 1 ? "" : "es"}`);
      showNotice(`${parts.join("; ")}. Existing records were kept.`);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Could not save the import on this device.", "error");
    } finally {
      setBusy(false);
    }
  };

  const statusText = googleEmail
    ? syncStatus === "synced"
      ? `Backed up under ${googleEmail}.`
      : syncStatus === "syncing"
        ? `Saved locally; syncing to ${googleEmail}…`
        : syncStatus === "error"
          ? "Saved locally; backup needs attention. Retry it from Settings when ready."
          : "Saved locally; the normal account backup will run when available."
    : "The import is saved on this device. Sign in with Google to enable account backup.";

  const canImport = !!selectedPlan?.rowsToAdd.length && !busy && !pendingGoogleMerge;

  return (
    <ScreenFrame>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={18} color={palette.amber} />
          <Text style={styles.backText}>Settings</Text>
        </Pressable>

        <View style={styles.header}>
          <Text style={styles.eyebrow}>PRIVATE CSV IMPORT</Text>
          <Text style={styles.title}>Bring in past expenses</Text>
          <Text style={styles.subtitle}>Choose a file from your phone, inspect the rows, then add them without replacing anything already saved.</Text>
        </View>

        {notice ? <InlineNotice tone={noticeTone}>{notice}</InlineNotice> : null}

        {pendingGoogleMerge ? (
          <InlineNotice tone="error">Resolve the current device/cloud merge in Settings first. Neither copy is changed by this importer.</InlineNotice>
        ) : null}

        <Panel>
          <SectionHeading title="1 · Choose a CSV" />
          <Text style={styles.body}>Select the expense CSV from Downloads or another folder. The file is read on this device and is not included in the app source.</Text>
          {fileName ? <Text style={styles.fileName} numberOfLines={2}>{fileName}</Text> : null}
          <Pressable
            accessibilityRole="button"
            onPress={chooseCsv}
            disabled={busy || !!pendingGoogleMerge}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed, (busy || !!pendingGoogleMerge) && styles.disabled]}
          >
            {busy && !rows ? <ActivityIndicator size="small" color={palette.amber} /> : <Ionicons name="folder-open-outline" size={18} color={palette.amber} />}
            <Text style={styles.secondaryButtonText}>{busy && !rows ? "Reading CSV…" : rows ? "Choose a different CSV" : "Choose CSV file"}</Text>
          </Pressable>
        </Panel>

        {rows && fullPlan && selectedPlan ? (
          <>
            <Panel>
              <SectionHeading title="2 · Review before adding" />
              <View style={styles.summaryRow}>
                <View>
                  <Text style={styles.summaryValue}>{rows.length.toLocaleString("en-IN")}</Text>
                  <Text style={styles.summaryLabel}>validated rows</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View>
                  <Text style={styles.summaryValue}>{selectedPlan.rowsToAdd.length.toLocaleString("en-IN")}</Text>
                  <Text style={styles.summaryLabel}>to add now</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View>
                  <Text style={styles.summaryValue}>{fullPlan.skippedExistingIds.toLocaleString("en-IN")}</Text>
                  <Text style={styles.summaryLabel}>IDs already saved</Text>
                </View>
              </View>

              {categoryCounts.length ? (
                <>
                  <Text style={styles.sectionLabel}>CATEGORIES IN THIS FILE</Text>
                  <View style={styles.chips}>
                    {categoryCounts.map(([category, count]) => (
                      <View key={category} style={styles.categoryChip}>
                        <Text style={styles.categoryText}>{category}</Text>
                        <Text style={styles.categoryCount}>{count}</Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              {fullPlan.exactMatches > 0 ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: skipExactMatches }}
                  onPress={() => setSkipExactMatches((current) => !current)}
                  style={styles.matchToggle}
                >
                  <Ionicons name={skipExactMatches ? "checkbox" : "square-outline"} size={20} color={palette.amber} />
                  <Text style={styles.matchToggleText}>Skip {fullPlan.exactMatches} row(s) that exactly match an existing date, category, amount, and note. Leave off if they may be separate purchases.</Text>
                </Pressable>
              ) : null}

              <Text style={styles.sampleHeading}>SAMPLE ROWS</Text>
              {rows.slice(0, 5).map((row) => (
                <View key={row.id} style={styles.previewRow}>
                  <View style={styles.previewCopy}>
                    <Text style={styles.previewDate}>{row.date} · {row.category}</Text>
                    <Text style={styles.previewNote} numberOfLines={1}>{row.note || "No note"}</Text>
                  </View>
                  <Text style={styles.previewAmount}>{formatCurrency(row.amount)}</Text>
                </View>
              ))}
            </Panel>

            {lastResult?.saved ? <InlineNotice>{statusText}</InlineNotice> : null}

            <Pressable
              accessibilityRole="button"
              onPress={importCsv}
              disabled={!canImport}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, !canImport && styles.disabled]}
            >
              {busy && rows ? <ActivityIndicator size="small" color={palette.background} /> : <Ionicons name="add-circle-outline" size={19} color={palette.background} />}
              <Text style={styles.primaryButtonText}>
                {busy && rows ? "Saving on this device…" : canImport ? `Add ${selectedPlan.rowsToAdd.length.toLocaleString("en-IN")} expenses` : "No new expenses to add"}
              </Text>
            </Pressable>
            <Text style={styles.footerNote}>{statusText} Re-importing the same file will skip its stable IDs. The app keeps all other expenses, income, and categories.</Text>
          </>
        ) : (
          <Panel style={styles.emptyPanel}>
            <Ionicons name="document-text-outline" size={25} color={palette.amber} />
            <Text style={styles.emptyTitle}>Nothing is written yet</Text>
            <Text style={styles.emptyText}>The full file must pass validation before an import preview appears. Cancelling or choosing a bad file leaves your records unchanged.</Text>
          </Panel>
        )}
      </ScrollView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 32, gap: 15 },
  backButton: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", minHeight: 34, gap: 2 },
  backText: { color: palette.amber, fontSize: 12, fontWeight: "700" },
  header: { gap: 5, marginBottom: 2 },
  eyebrow: { color: palette.amber, fontSize: 9, fontWeight: "800", letterSpacing: 1.2 },
  title: { color: palette.text, fontSize: 27, lineHeight: 32, fontWeight: "800", letterSpacing: -0.7 },
  subtitle: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  body: { color: palette.muted, fontSize: 11, lineHeight: 17 },
  fileName: { color: palette.text, fontSize: 11, lineHeight: 16, marginTop: 10 },
  secondaryButton: { minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: "rgba(243,198,95,0.45)", backgroundColor: "rgba(243,198,95,0.08)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 13 },
  secondaryButtonText: { color: palette.amber, fontWeight: "800", fontSize: 13 },
  primaryButton: { minHeight: 50, borderRadius: 14, backgroundColor: palette.amber, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 14 },
  primaryButtonText: { color: palette.background, fontWeight: "800", fontSize: 13 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.55 },
  summaryRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 3, marginBottom: 17 },
  summaryValue: { color: palette.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.4 },
  summaryLabel: { color: palette.muted, fontSize: 9, lineHeight: 13, marginTop: 3 },
  summaryDivider: { width: 1, height: 34, backgroundColor: palette.border, marginHorizontal: 6 },
  sectionLabel: { color: palette.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.8, marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 15 },
  categoryChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 18, backgroundColor: palette.surfaceRaised, borderWidth: 1, borderColor: palette.border },
  categoryText: { color: palette.text, fontSize: 10, fontWeight: "600" },
  categoryCount: { color: palette.amber, fontSize: 10, fontWeight: "800" },
  matchToggle: { flexDirection: "row", alignItems: "flex-start", gap: 9, paddingVertical: 12, borderTopWidth: 1, borderTopColor: palette.border, borderBottomWidth: 1, borderBottomColor: palette.border, marginBottom: 14 },
  matchToggleText: { flex: 1, color: palette.muted, fontSize: 10, lineHeight: 16 },
  sampleHeading: { color: palette.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.8, marginBottom: 3 },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: palette.border },
  previewCopy: { flex: 1, gap: 3 },
  previewDate: { color: palette.text, fontSize: 11, fontWeight: "700" },
  previewNote: { color: palette.muted, fontSize: 10 },
  previewAmount: { color: palette.amber, fontSize: 12, fontWeight: "800" },
  footerNote: { color: palette.muted, fontSize: 10, lineHeight: 16, textAlign: "center", paddingHorizontal: 8 },
  emptyPanel: { alignItems: "center", gap: 9, paddingVertical: 23 },
  emptyTitle: { color: palette.text, fontSize: 13, fontWeight: "800" },
  emptyText: { color: palette.muted, fontSize: 10, lineHeight: 16, textAlign: "center" },
});

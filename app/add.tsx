import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { baseStyles, InlineNotice, Panel, palette, ScreenFrame } from "@/components/ledger-ui";
import { dateKey, formatCurrency, parseDateKey } from "@/lib/expense-domain";
import { useExpenseStore } from "@/lib/expense-store";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function displayDate(value: string): string {
  const date = parseDateKey(value);
  return date
    ? new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date)
    : "Choose a date";
}

export default function AddExpenseScreen() {
  const params = useLocalSearchParams<{ date?: string | string[]; expenseId?: string | string[] }>();
  const requestedDate = firstParam(params.date);
  const expenseId = firstParam(params.expenseId);
  const { addCategory, addExpense, categories, deleteExpense, expenses, hydrated, updateExpense } = useExpenseStore();
  const existing = useMemo(() => expenses.find((expense) => expense.id === expenseId), [expenses, expenseId]);
  const initialDate = requestedDate && parseDateKey(requestedDate) ? requestedDate : dateKey(new Date());
  const formDefaults = {
    date: existing?.date ?? initialDate,
    category: existing?.category ?? categories[0] ?? "",
    amount: existing ? String(existing.amount) : "",
    note: existing?.note ?? "",
  };
  type FormFields = typeof formDefaults;
  const [formDraft, setFormDraft] = useState<FormFields | null>(null);
  const form = formDraft ?? formDefaults;
  const updateForm = (changes: Partial<FormFields>) => {
    setFormDraft((current) => ({ ...(current ?? formDefaults), ...changes }));
  };
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isEditing = Boolean(expenseId);

  const adjustDate = (days: number) => {
    const parsed = parseDateKey(form.date) ?? new Date();
    parsed.setDate(parsed.getDate() + days);
    updateForm({ date: dateKey(parsed) });
    setError("");
  };

  const createCategory = async () => {
    const result = await addCategory(newCategory);
    if (result === "added") {
      updateForm({ category: newCategory.trim().replace(/\s+/g, " ") });
      setNewCategory("");
      setError("");
    } else if (result === "duplicate") {
      setError("That category already exists. Choose it from the list.");
    } else if (result === "invalid") {
      setError("Enter a category name up to 24 characters.");
    } else {
      setError("Could not save the category on this device.");
    }
  };

  const saveExpense = async () => {
    const normalizedDate = form.date.trim();
    if (!parseDateKey(normalizedDate)) {
      setError("Enter a real date in YYYY-MM-DD format.");
      return;
    }
    const parsedAmount = Number(form.amount.trim().replace(",", "."));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter an amount greater than ₹0.");
      return;
    }
    if (!form.category || !categories.includes(form.category)) {
      setError("Choose an expense category.");
      return;
    }

    setSaving(true);
    setError("");
    const draft = { date: normalizedDate, category: form.category, amount: parsedAmount, note: form.note.trim() };
    const saved = isEditing && expenseId
      ? await updateExpense(expenseId, draft)
      : await addExpense(draft);
    setSaving(false);
    if (!saved) {
      setError("Could not save this expense on the device. Please try again.");
      return;
    }
    router.back();
  };

  const removeExpense = async () => {
    if (!expenseId) return;
    setSaving(true);
    const deleted = await deleteExpense(expenseId);
    setSaving(false);
    if (!deleted) {
      setError("Could not delete this expense. Please try again.");
      return;
    }
    router.back();
  };

  if (!hydrated) {
    return (
      <ScreenFrame>
        <View style={styles.loading}><Text style={baseStyles.muted}>Opening your local records…</Text></View>
      </ScreenFrame>
    );
  }

  if (isEditing && !existing) {
    return (
      <ScreenFrame>
        <View style={styles.loading}>
          <Text style={styles.title}>Expense not found</Text>
          <Text style={baseStyles.muted}>This entry may have been removed.</Text>
          <Pressable onPress={() => router.back()} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Go back</Text></Pressable>
        </View>
      </ScreenFrame>
    );
  }

  return (
    <ScreenFrame>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Pressable accessibilityLabel="Close" onPress={() => router.back()} style={styles.closeButton}>
              <Ionicons name="close" size={21} color={palette.text} />
            </Pressable>
            <Text style={styles.eyebrow}>{isEditing ? "UPDATE ENTRY" : "QUICK ENTRY"}</Text>
            <Text style={styles.title}>{isEditing ? "Edit expense" : "Add expense"}</Text>
            <Text style={styles.subtitle}>A small note now makes the month clearer later.</Text>
          </View>

          {error ? <InlineNotice tone="error">{error}</InlineNotice> : null}

          <Panel style={styles.formPanel}>
            <Text style={styles.fieldLabel}>DATE</Text>
            <View style={styles.dateControls}>
              <Pressable accessibilityLabel="Previous day" onPress={() => adjustDate(-1)} style={styles.dateArrow}>
                <Ionicons name="chevron-back" size={17} color={palette.text} />
              </Pressable>
              <TextInput
                accessibilityLabel="Expense date in year-month-day format"
                value={form.date}
                onChangeText={(value) => { updateForm({ date: value }); setError(""); }}
                style={styles.dateInput}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#738191"
                autoCapitalize="none"
                maxLength={10}
              />
              <Pressable accessibilityLabel="Next day" onPress={() => adjustDate(1)} style={styles.dateArrow}>
                <Ionicons name="chevron-forward" size={17} color={palette.text} />
              </Pressable>
            </View>
            <Text style={styles.datePreview}>{displayDate(form.date)} · Tap the date to type another day</Text>
              <Pressable onPress={() => { updateForm({ date: dateKey(new Date()) }); setError(""); }} style={styles.todayLink}>
              <Text style={styles.todayLinkText}>Use today</Text>
            </Pressable>

            <Text style={[styles.fieldLabel, { marginTop: 22 }]}>AMOUNT (INR)</Text>
            <View style={styles.amountWrap}>
              <Text style={styles.rupee}>₹</Text>
              <TextInput
                accessibilityLabel="Expense amount"
                value={form.amount}
                onChangeText={(value) => { updateForm({ amount: value }); setError(""); }}
                placeholder="0.00"
                placeholderTextColor="#738191"
                keyboardType="decimal-pad"
                style={styles.amountInput}
                maxLength={14}
                autoFocus={!isEditing}
              />
            </View>

            <Text style={[styles.fieldLabel, { marginTop: 22 }]}>CATEGORY</Text>
            <View style={styles.categoryList}>
              {categories.map((item) => {
                const selected = form.category === item;
                return (
                  <Pressable key={item} onPress={() => { updateForm({ category: item }); setError(""); }} style={[styles.categoryChip, selected && styles.categoryChipSelected]}>
                    <Text style={[styles.categoryChipText, selected && styles.categoryChipTextSelected]}>{item}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.newCategoryWrap}>
              <TextInput
                accessibilityLabel="Add a custom category"
                value={newCategory}
                onChangeText={setNewCategory}
                placeholder="Add a category"
                placeholderTextColor="#738191"
                maxLength={24}
                style={styles.newCategoryInput}
                returnKeyType="done"
                onSubmitEditing={createCategory}
              />
              <Pressable onPress={createCategory} accessibilityLabel="Save custom category" style={styles.addCategoryButton}>
                <Ionicons name="add" size={20} color={palette.background} />
              </Pressable>
            </View>

            <Text style={[styles.fieldLabel, { marginTop: 21 }]}>NOTE <Text style={styles.optionalLabel}>· OPTIONAL</Text></Text>
            <TextInput
              accessibilityLabel="Optional expense note"
              value={form.note}
              onChangeText={(value) => updateForm({ note: value })}
              placeholder="What was it for?"
              placeholderTextColor="#738191"
              style={styles.noteInput}
              maxLength={60}
              returnKeyType="done"
            />
          </Panel>

          <Pressable disabled={saving} onPress={saveExpense} style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.82 }, saving && { opacity: 0.6 }]}>
            <Text style={styles.primaryButtonText}>{saving ? "Saving…" : isEditing ? "Save changes" : "Save expense"}</Text>
          </Pressable>
          <Text style={styles.localNote}>Saved on this device and available offline.</Text>

          {isEditing ? (
            <View style={styles.deleteSection}>
              {confirmDelete ? (
                <View style={styles.confirmDelete}>
                  <Text style={styles.confirmText}>Delete this {formatCurrency(existing?.amount ?? 0)} expense?</Text>
                  <View style={styles.confirmButtons}>
                    <Pressable onPress={() => setConfirmDelete(false)} style={styles.cancelDelete}><Text style={styles.cancelDeleteText}>Keep it</Text></Pressable>
                    <Pressable disabled={saving} onPress={removeExpense} style={styles.confirmDeleteButton}><Text style={styles.confirmDeleteText}>Delete</Text></Pressable>
                  </View>
                </View>
              ) : (
                <Pressable onPress={() => setConfirmDelete(true)} style={styles.deleteButton}>
                  <Ionicons name="trash-outline" size={16} color={palette.coral} />
                  <Text style={styles.deleteText}>Delete expense</Text>
                </Pressable>
              )}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 38, gap: 14 },
  loading: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 12 },
  header: { paddingTop: 4, paddingBottom: 3 },
  closeButton: { width: 38, height: 38, borderRadius: 13, backgroundColor: palette.surfaceRaised, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center", marginBottom: 19 },
  eyebrow: { color: palette.amber, fontSize: 9, fontWeight: "800", letterSpacing: 1.1 },
  title: { color: palette.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.7, marginTop: 4 },
  subtitle: { color: palette.muted, fontSize: 12, marginTop: 5 },
  formPanel: { padding: 17 },
  fieldLabel: { color: palette.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.95, marginBottom: 9 },
  dateControls: { flexDirection: "row", alignItems: "center", gap: 8 },
  dateArrow: { width: 38, height: 45, borderRadius: 12, backgroundColor: palette.surfaceRaised, alignItems: "center", justifyContent: "center" },
  dateInput: { flex: 1, minHeight: 45, borderWidth: 1, borderColor: palette.border, borderRadius: 12, backgroundColor: palette.surfaceRaised, color: palette.text, textAlign: "center", fontSize: 14, fontWeight: "700", paddingHorizontal: 5 },
  datePreview: { color: palette.muted, fontSize: 10, marginTop: 8 },
  todayLink: { alignSelf: "flex-start", paddingVertical: 5, paddingRight: 8, marginTop: 3 },
  todayLinkText: { color: palette.amber, fontSize: 11, fontWeight: "700" },
  amountWrap: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: palette.border, borderRadius: 14, backgroundColor: palette.surfaceRaised, paddingHorizontal: 14 },
  rupee: { color: palette.amber, fontWeight: "800", fontSize: 24, marginRight: 8 },
  amountInput: { flex: 1, height: 66, fontSize: 28, fontWeight: "800", color: palette.text, letterSpacing: -0.5 },
  categoryList: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  categoryChip: { borderWidth: 1, borderColor: palette.border, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: palette.surfaceRaised },
  categoryChipSelected: { borderColor: palette.amber, backgroundColor: "rgba(243,198,95,0.13)" },
  categoryChipText: { color: palette.muted, fontSize: 10, fontWeight: "600" },
  categoryChipTextSelected: { color: palette.amber, fontWeight: "800" },
  newCategoryWrap: { flexDirection: "row", gap: 8, marginTop: 11 },
  newCategoryInput: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: palette.border, borderRadius: 12, backgroundColor: palette.surfaceRaised, color: palette.text, paddingHorizontal: 12, fontSize: 12 },
  addCategoryButton: { width: 44, height: 44, borderRadius: 12, backgroundColor: palette.amber, alignItems: "center", justifyContent: "center" },
  optionalLabel: { color: "#748393", fontWeight: "600" },
  noteInput: { minHeight: 48, borderWidth: 1, borderColor: palette.border, borderRadius: 12, backgroundColor: palette.surfaceRaised, color: palette.text, paddingHorizontal: 12, fontSize: 13 },
  primaryButton: { minHeight: 54, borderRadius: 16, backgroundColor: palette.amber, alignItems: "center", justifyContent: "center" },
  primaryButtonText: { color: palette.background, fontWeight: "800", fontSize: 14 },
  localNote: { color: palette.muted, textAlign: "center", fontSize: 10, marginTop: -5 },
  deleteSection: { marginTop: 1 },
  deleteButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 42 },
  deleteText: { color: palette.coral, fontSize: 12, fontWeight: "700" },
  confirmDelete: { backgroundColor: "rgba(255,122,131,0.07)", borderRadius: 15, borderWidth: 1, borderColor: "rgba(255,122,131,0.23)", padding: 13, gap: 11 },
  confirmText: { color: palette.text, fontSize: 12, fontWeight: "700", textAlign: "center" },
  confirmButtons: { flexDirection: "row", gap: 8 },
  cancelDelete: { flex: 1, minHeight: 40, borderRadius: 11, backgroundColor: palette.surfaceRaised, alignItems: "center", justifyContent: "center" },
  cancelDeleteText: { color: palette.text, fontSize: 12, fontWeight: "700" },
  confirmDeleteButton: { flex: 1, minHeight: 40, borderRadius: 11, backgroundColor: palette.coral, alignItems: "center", justifyContent: "center" },
  confirmDeleteText: { color: palette.background, fontSize: 12, fontWeight: "800" },
});

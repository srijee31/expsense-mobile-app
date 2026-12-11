import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { baseStyles, EmptyState, Eyebrow, Panel, palette, ScreenFrame, SectionHeading } from "@/components/ledger-ui";
import { dateKey, formatCurrency, getPeriodLabel, getPeriodSummary, movePeriod, type ReportPeriod } from "@/lib/expense-domain";
import { useExpenseStore } from "@/lib/expense-store";

const periodOptions: { key: ReportPeriod; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "year", label: "Year" },
];

export default function ReportsScreen() {
  const { expenses, hydrated } = useExpenseStore();
  const [period, setPeriod] = useState<ReportPeriod>("month");
  const [cursor, setCursor] = useState(() => new Date());
  const summary = useMemo(() => getPeriodSummary(expenses, period, cursor), [expenses, period, cursor]);
  const periodLabel = getPeriodLabel(cursor, period);

  const shift = (direction: number) => setCursor((current) => movePeriod(current, period, direction));
  const openEntry = () => router.push({ pathname: "/add", params: { date: dateKey(cursor) } });

  return (
    <ScreenFrame>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Eyebrow>SPENDING PATTERNS</Eyebrow>
          <Text style={styles.title}>Reports</Text>
          <Text style={styles.subtitle}>A clear view of where your money goes.</Text>
        </View>

        <View style={styles.segmented}>
          {periodOptions.map((option) => (
            <Pressable key={option.key} onPress={() => setPeriod(option.key)} style={[styles.segment, period === option.key && styles.segmentActive]}>
              <Text style={[styles.segmentText, period === option.key && styles.segmentTextActive]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>

        <Panel style={styles.summaryPanel}>
          <View style={styles.periodNav}>
            <Pressable accessibilityLabel="Previous period" onPress={() => shift(-1)} style={styles.periodArrow}>
              <Ionicons name="chevron-back" size={18} color={palette.text} />
            </Pressable>
            <View style={{ alignItems: "center", flex: 1 }}>
              <Eyebrow>SELECTED {period.toUpperCase()}</Eyebrow>
              <Text style={styles.periodTitle}>{periodLabel}</Text>
            </View>
            <Pressable accessibilityLabel="Next period" onPress={() => shift(1)} style={styles.periodArrow}>
              <Ionicons name="chevron-forward" size={18} color={palette.text} />
            </Pressable>
          </View>
          <Text style={styles.totalLabel}>TOTAL SPENDING</Text>
          <Text style={styles.totalValue} numberOfLines={1} adjustsFontSizeToFit>{formatCurrency(summary.total)}</Text>
          <Text style={styles.countCaption}>{summary.count} {summary.count === 1 ? "entry" : "entries"} in this period</Text>
        </Panel>

        <Panel>
          <SectionHeading title="By category" />
          {!hydrated ? (
            <Text style={baseStyles.muted}>Loading your reports…</Text>
          ) : summary.categories.length === 0 ? (
            <EmptyState icon="pie-chart-outline" title="Nothing to break down yet" message="Choose another period or add an expense to see your categories here." />
          ) : (
            <View style={styles.categoryList}>
              {summary.categories.map((item, index) => {
                const share = summary.total > 0 ? (item.amount / summary.total) * 100 : 0;
                const tint = index === 0 ? palette.amber : index === 1 ? palette.teal : index === 2 ? palette.blue : "#B39AFB";
                return (
                  <View key={item.category} style={styles.categoryItem}>
                    <View style={styles.categoryTop}>
                      <View style={styles.categoryNameWrap}>
                        <View style={[styles.categoryDot, { backgroundColor: tint }]} />
                        <Text style={styles.categoryName} numberOfLines={1}>{item.category}</Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={styles.categoryAmount}>{formatCurrency(item.amount)}</Text>
                        <Text style={styles.categoryPercent}>{Math.round(share)}% of total</Text>
                      </View>
                    </View>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${Math.min(share, 100)}%`, backgroundColor: tint }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </Panel>

        <Pressable style={styles.addLink} onPress={openEntry}>
          <Ionicons name="add-circle-outline" size={19} color={palette.amber} />
          <Text style={styles.addLinkText}>Add expense for {dateKey(cursor)}</Text>
        </Pressable>
      </ScrollView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 30, gap: 16 },
  header: { gap: 5, paddingBottom: 4 },
  title: { color: palette.text, fontSize: 30, fontWeight: "800", letterSpacing: -0.8 },
  subtitle: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  segmented: { flexDirection: "row", backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1, borderRadius: 14, padding: 4 },
  segment: { flex: 1, minHeight: 38, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  segmentActive: { backgroundColor: palette.amber },
  segmentText: { color: palette.muted, fontSize: 12, fontWeight: "700" },
  segmentTextActive: { color: palette.background },
  summaryPanel: { padding: 20 },
  periodNav: { flexDirection: "row", alignItems: "center", marginBottom: 26 },
  periodArrow: { width: 34, height: 34, borderRadius: 12, backgroundColor: palette.surfaceRaised, alignItems: "center", justifyContent: "center" },
  periodTitle: { color: palette.text, fontSize: 14, fontWeight: "700", marginTop: 6, textAlign: "center" },
  totalLabel: { color: palette.muted, fontSize: 9, fontWeight: "700", letterSpacing: 1.05, marginBottom: 7 },
  totalValue: { color: palette.amber, fontSize: 34, fontWeight: "800", letterSpacing: -1 },
  countCaption: { color: palette.muted, fontSize: 11, marginTop: 7 },
  categoryList: { gap: 20 },
  categoryItem: { gap: 9 },
  categoryTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  categoryNameWrap: { flexDirection: "row", alignItems: "center", gap: 9, flex: 1 },
  categoryDot: { width: 9, height: 9, borderRadius: 9 },
  categoryName: { color: palette.text, fontSize: 13, fontWeight: "700", flex: 1 },
  categoryAmount: { color: palette.text, fontSize: 12, fontWeight: "700" },
  categoryPercent: { color: palette.muted, fontSize: 9, marginTop: 3 },
  barTrack: { height: 6, backgroundColor: "#2B3642", borderRadius: 5, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 5 },
  addLink: { flexDirection: "row", alignItems: "center", alignSelf: "center", gap: 7, paddingVertical: 8 },
  addLinkText: { color: palette.amber, fontSize: 12, fontWeight: "700" },
});

import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { baseStyles, EmptyState, Eyebrow, Panel, palette, SectionHeading } from "@/components/ledger-ui";
import { ScreenContainer } from "@/components/screen-container";
import {
  dateKey,
  formatCompactCurrency,
  formatCurrency,
  getDailyTotalsForMonth,
  getMonthSummary,
  monthKey,
} from "@/lib/expense-domain";
import { useExpenseStore } from "@/lib/expense-store";

const weekdayLabels = ["S", "M", "T", "W", "T", "F", "S"];
const shortDate = (value: string) => {
  const parsed = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(parsed);
};

export default function DashboardScreen() {
  const { expenses, incomes, hydrated } = useExpenseStore();
  const [month, setMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const selectedMonthKey = monthKey(month);
  const monthlyIncome = incomes[selectedMonthKey] ?? 0;
  const summary = useMemo(() => getMonthSummary(expenses, month, monthlyIncome), [expenses, month, monthlyIncome]);
  const dailyTotals = useMemo(() => getDailyTotalsForMonth(expenses, month), [expenses, month]);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const leadingBlanks = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const todayKey = dateKey(new Date());
  const monthTitle = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(month);
  const monthlyExpenses = expenses
    .filter((expense) => expense.date.slice(0, 7) === selectedMonthKey)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const recentExpenses = monthlyExpenses.slice(0, 4);
  const spendPercent = summary.income > 0 ? Math.min(100, (summary.total / summary.income) * 100) : 0;

  const changeMonth = (offset: number) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  const openEntry = (date: string) => router.push({ pathname: "/add", params: { date } });
  const openEdit = (id: string) => router.push({ pathname: "/add", params: { expenseId: id } });

  return (
    <ScreenContainer
      className="flex-1"
      containerClassName="bg-[#0B1016]"
      safeAreaClassName="bg-[#0B1016]"
      style={{ backgroundColor: palette.background }}
    >
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Ionicons name="wallet-outline" size={22} color={palette.background} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandName}>EXPENSE TRACKER</Text>
            <Text style={styles.brandSub}>Your money, in view.</Text>
          </View>
          <View style={styles.localBadge}>
            <Ionicons name="phone-portrait-outline" size={13} color={palette.teal} />
            <Text style={styles.localBadgeText}>ON DEVICE</Text>
          </View>
        </View>

        <Panel style={styles.balancePanel}>
          <View style={styles.monthNav}>
            <Eyebrow>MONTHLY OVERVIEW</Eyebrow>
            <View style={styles.monthArrows}>
              <Pressable accessibilityLabel="Previous month" hitSlop={10} style={styles.arrowButton} onPress={() => changeMonth(-1)}>
                <Ionicons name="chevron-back" size={17} color={palette.text} />
              </Pressable>
              <Text style={styles.monthName}>{monthTitle}</Text>
              <Pressable accessibilityLabel="Next month" hitSlop={10} style={styles.arrowButton} onPress={() => changeMonth(1)}>
                <Ionicons name="chevron-forward" size={17} color={palette.text} />
              </Pressable>
            </View>
          </View>

          <Text style={styles.balanceLabel}>REMAINING BALANCE</Text>
          <Text style={[styles.balanceValue, summary.remaining < 0 && { color: palette.coral }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatCurrency(summary.remaining)}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${spendPercent}%`, backgroundColor: summary.remaining < 0 ? palette.coral : palette.amber }]} />
          </View>
          <Text style={styles.budgetCaption}>
            {monthlyIncome > 0
              ? `${Math.round(spendPercent)}% of your income used`
              : "Set monthly income to see your budget progress"}
          </Text>

          <View style={styles.metricsRow}>
            <View style={styles.metric}>
              <Text style={styles.metricLabel}>SPENT</Text>
              <Text style={styles.metricValue}>{formatCurrency(summary.total)}</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Text style={styles.metricLabel}>INCOME</Text>
              <Text style={styles.metricValue}>{formatCurrency(monthlyIncome)}</Text>
            </View>
          </View>
        </Panel>

        <Pressable style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.86 }]} onPress={() => openEntry(todayKey)}>
          <View style={styles.addIcon}><Ionicons name="add" size={23} color={palette.background} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.addTitle}>Add an expense</Text>
            <Text style={styles.addSubtitle}>Log it while it’s fresh</Text>
          </View>
          <Ionicons name="arrow-forward" size={19} color={palette.background} />
        </Pressable>

        <Panel>
          <SectionHeading title="Spending calendar" action={{ label: "Today", onPress: () => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)) }} />
          <View style={styles.weekdays}>
            {weekdayLabels.map((day, index) => <Text key={`${day}-${index}`} style={styles.weekday}>{day}</Text>)}
          </View>
          <View style={styles.calendarGrid}>
            {Array.from({ length: leadingBlanks }, (_, index) => <View key={`blank-${index}`} style={styles.calendarCell} />)}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const key = dateKey(new Date(month.getFullYear(), month.getMonth(), day));
              const amount = dailyTotals[key] ?? 0;
              const isToday = key === todayKey;
              return (
                <Pressable key={key} style={styles.calendarCell} onPress={() => openEntry(key)} accessibilityLabel={`Add expense for ${shortDate(key)}${amount ? `, ${formatCurrency(amount)} spent` : ""}`}>
                  <View style={[styles.dayInner, isToday && styles.dayToday, amount > 0 && styles.dayHasSpend]}>
                    <Text style={[styles.dayNumber, amount > 0 && styles.dayNumberSpent]}>{day}</Text>
                    {amount > 0 ? <Text style={styles.dayAmount} numberOfLines={1}>{formatCompactCurrency(amount)}</Text> : <View style={{ height: 12 }} />}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.calendarHint}>Tap a date to log or edit that day’s spending.</Text>
        </Panel>

        <Panel>
          <SectionHeading title="Recent activity" action={{ label: "View reports", onPress: () => router.push("/(tabs)/reports") }} />
          {!hydrated ? (
            <Text style={baseStyles.muted}>Loading your on-device records…</Text>
          ) : recentExpenses.length === 0 ? (
            <EmptyState icon="receipt-outline" title="No expenses yet this month" message="Your entries will appear here as you add them." />
          ) : (
            <View style={styles.transactions}>
              {recentExpenses.map((expense, index) => (
                <Pressable key={expense.id} style={[styles.transactionRow, index === recentExpenses.length - 1 && styles.lastTransaction]} onPress={() => openEdit(expense.id)}>
                  <View style={styles.categoryBadge}><Text style={styles.categoryInitial}>{expense.category.slice(0, 1).toUpperCase()}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.transactionCategory} numberOfLines={1}>{expense.category}</Text>
                    <Text style={styles.transactionDate}>{shortDate(expense.date)}{expense.note ? ` · ${expense.note}` : ""}</Text>
                  </View>
                  <Text style={styles.transactionAmount}>−{formatCurrency(expense.amount)}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </Panel>

        <Text style={styles.storageNote}>Saved securely on this device · Works offline</Text>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 26, gap: 15 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingBottom: 3 },
  brandMark: { width: 42, height: 42, borderRadius: 15, backgroundColor: palette.amber, alignItems: "center", justifyContent: "center" },
  brandName: { color: palette.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1.25 },
  brandSub: { color: palette.text, fontSize: 17, fontWeight: "700", marginTop: 2, letterSpacing: -0.3 },
  localBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 20, backgroundColor: "rgba(66,204,165,0.08)" },
  localBadgeText: { color: palette.teal, fontSize: 8, fontWeight: "800", letterSpacing: 0.6 },
  balancePanel: { padding: 20, overflow: "hidden" },
  monthNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 23 },
  monthArrows: { flexDirection: "row", alignItems: "center", gap: 7 },
  arrowButton: { width: 28, height: 28, borderRadius: 10, backgroundColor: palette.surfaceRaised, alignItems: "center", justifyContent: "center" },
  monthName: { color: palette.text, fontSize: 12, fontWeight: "700" },
  balanceLabel: { color: palette.muted, fontWeight: "700", fontSize: 9, letterSpacing: 1.1, marginBottom: 6 },
  balanceValue: { color: palette.amber, fontSize: 33, fontWeight: "800", letterSpacing: -1.1 },
  progressTrack: { height: 6, borderRadius: 5, backgroundColor: "#2B3642", overflow: "hidden", marginTop: 15 },
  progressFill: { height: "100%", borderRadius: 5 },
  budgetCaption: { color: palette.muted, fontSize: 10, marginTop: 7 },
  metricsRow: { flexDirection: "row", alignItems: "center", marginTop: 20, paddingTop: 17, borderTopWidth: 1, borderTopColor: palette.border },
  metric: { flex: 1, gap: 5 },
  metricDivider: { width: 1, height: 30, backgroundColor: palette.border, marginHorizontal: 15 },
  metricLabel: { color: palette.muted, fontSize: 9, fontWeight: "700", letterSpacing: 0.85 },
  metricValue: { color: palette.text, fontSize: 16, fontWeight: "700" },
  addButton: { backgroundColor: palette.amber, borderRadius: 19, paddingVertical: 13, paddingHorizontal: 15, minHeight: 66, flexDirection: "row", alignItems: "center", gap: 12 },
  addIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: "rgba(11,16,22,0.12)", alignItems: "center", justifyContent: "center" },
  addTitle: { color: palette.background, fontSize: 15, fontWeight: "800" },
  addSubtitle: { color: "#55451f", fontSize: 10, fontWeight: "600", marginTop: 2 },
  weekdays: { flexDirection: "row", marginBottom: 7 },
  weekday: { width: "14.2857%", textAlign: "center", color: palette.muted, fontSize: 10, fontWeight: "700" },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarCell: { width: "14.2857%", minHeight: 49, padding: 2 },
  dayInner: { flex: 1, borderRadius: 11, alignItems: "center", justifyContent: "center", minHeight: 45, gap: 1 },
  dayToday: { borderWidth: 1, borderColor: palette.amber, backgroundColor: "rgba(243,198,95,0.07)" },
  dayHasSpend: { backgroundColor: "rgba(66,204,165,0.09)" },
  dayNumber: { color: palette.text, fontSize: 11, fontWeight: "600" },
  dayNumberSpent: { color: palette.teal, fontWeight: "800" },
  dayAmount: { color: palette.muted, fontSize: 8, maxWidth: 42 },
  calendarHint: { color: palette.muted, fontSize: 10, marginTop: 8, textAlign: "center" },
  transactions: { gap: 0 },
  transactionRow: { minHeight: 61, flexDirection: "row", alignItems: "center", gap: 11, borderBottomWidth: 1, borderBottomColor: palette.border },
  lastTransaction: { borderBottomWidth: 0 },
  categoryBadge: { width: 36, height: 36, borderRadius: 13, backgroundColor: "rgba(243,198,95,0.12)", alignItems: "center", justifyContent: "center" },
  categoryInitial: { color: palette.amber, fontWeight: "800", fontSize: 15 },
  transactionCategory: { color: palette.text, fontSize: 13, fontWeight: "700" },
  transactionDate: { color: palette.muted, fontSize: 10, marginTop: 3 },
  transactionAmount: { color: palette.text, fontSize: 12, fontWeight: "700" },
  storageNote: { textAlign: "center", color: "#788696", fontSize: 10, paddingTop: 2 },
});

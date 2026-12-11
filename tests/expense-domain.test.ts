import { describe, expect, it } from "vitest";

import {
  buildExpensesCsv,
  getDailyTotalsForMonth,
  getMonthSummary,
  getPeriodSummary,
  parseDateKey,
  type ExpenseRecord,
} from "../lib/expense-domain";

const records: ExpenseRecord[] = [
  { id: "a", date: "2026-11-30", category: "Food", amount: 120, createdAt: 1 },
  { id: "b", date: "2026-12-01", category: "Food", amount: 80, createdAt: 2 },
  { id: "c", date: "2026-12-06", category: "Travel", amount: 220, createdAt: 3 },
  { id: "d", date: "2026-12-07", category: "Food", amount: 50, createdAt: 4 },
  { id: "e", date: "2026-12-15", category: "Bills", amount: 500, createdAt: 5 },
  { id: "f", date: "2027-01-02", category: "Food", amount: 300, createdAt: 6 },
];

describe("expense date and reporting rules", () => {
  it("rejects impossible dates instead of allowing JavaScript date rollover", () => {
    expect(parseDateKey("2026-02-28")?.getDate()).toBe(28);
    expect(parseDateKey("2026-02-30")).toBeNull();
    expect(parseDateKey("26-02-28")).toBeNull();
  });

  it("calculates monthly spending and balance using the selected month", () => {
    const summary = getMonthSummary(records, new Date(2026, 11, 20), 2000);
    expect(summary).toMatchObject({ monthKey: "2026-12", income: 2000, total: 850, remaining: 1150, transactionCount: 4 });
  });

  it("keeps calendar day totals within the selected month", () => {
    expect(getDailyTotalsForMonth(records, new Date(2026, 11, 1))).toEqual({
      "2026-12-01": 80,
      "2026-12-06": 220,
      "2026-12-07": 50,
      "2026-12-15": 500,
    });
  });

  it("reports only the selected day, week, month, or year", () => {
    const cursor = new Date(2026, 11, 6);
    expect(getPeriodSummary(records, "day", cursor).total).toBe(220);
    expect(getPeriodSummary(records, "week", cursor).total).toBe(270);
    expect(getPeriodSummary(records, "month", cursor).total).toBe(850);
    expect(getPeriodSummary(records, "year", cursor).total).toBe(970);
    expect(getPeriodSummary(records, "month", cursor).categories).toEqual([
      { category: "Bills", amount: 500 },
      { category: "Travel", amount: 220 },
      { category: "Food", amount: 130 },
    ]);
  });

  it("quotes commas, quotes, and notes in CSV records", () => {
    const csv = buildExpensesCsv([
      { id: "x", date: "2026-12-01", category: 'Food, "home"', amount: 42.5, note: "tea, snacks", createdAt: 1 },
    ]);
    expect(csv).toContain('"Food, ""home"""');
    expect(csv).toContain('"42.50"');
    expect(csv).toContain('"tea, snacks"');
    expect(csv.startsWith("\uFEFF" )).toBe(true);
  });
});

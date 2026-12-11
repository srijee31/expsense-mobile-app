import { describe, expect, it } from "vitest";

import { DEFAULT_CATEGORIES } from "../lib/expense-domain";
import { hasUserData, mergeBackupData, normalizeBackupData, type BackupData } from "../lib/backup-domain";

const local: BackupData = {
  expenses: [
    { id: "same", date: "2026-12-01", category: "Food", amount: 90, createdAt: 2 },
    { id: "local", date: "2026-12-02", category: "Travel", amount: 20, createdAt: 3 },
  ],
  incomes: { "2026-12": 5000 },
  categories: [...DEFAULT_CATEGORIES, "Pets"],
};

const remote: BackupData = {
  expenses: [
    { id: "same", date: "2026-11-30", category: "Food", amount: 70, createdAt: 1 },
    { id: "cloud", date: "2026-11-29", category: "Bills", amount: 40, createdAt: 4 },
  ],
  incomes: { "2026-12": 4500, "2026-11": 4000 },
  categories: [...DEFAULT_CATEGORIES, "Garden"],
};

describe("cloud backup data rules", () => {
  it("merges both copies, preferring device values only for matching IDs and months", () => {
    const merged = mergeBackupData(local, remote);
    expect(merged.expenses).toHaveLength(3);
    expect(merged.expenses.find((expense) => expense.id === "same")?.amount).toBe(90);
    expect(merged.incomes).toEqual({ "2026-12": 5000, "2026-11": 4000 });
    expect(merged.categories).toEqual([...DEFAULT_CATEGORIES, "Garden", "Pets"]);
  });

  it("normalizes untrusted persisted fields without dropping valid records", () => {
    const normalized = normalizeBackupData({
      expenses: [local.expenses[0], { id: 4, amount: 10 }],
      incomes: { "2026-12": 5000, "bad-month": 10, "2026-13": 99, "2026-11": -2 },
      categories: [" Food ", "Food", "", 4],
    });
    expect(normalized.expenses).toEqual([local.expenses[0]]);
    expect(normalized.incomes).toEqual({ "2026-12": 5000 });
    expect(normalized.categories).toEqual([" Food ", "Food"]);
  });

  it("recognizes a new/empty account separately from user-created backup data", () => {
    expect(hasUserData({ expenses: [], incomes: {}, categories: [...DEFAULT_CATEGORIES] })).toBe(false);
    expect(hasUserData(local)).toBe(true);
  });
});

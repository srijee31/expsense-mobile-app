import { describe, expect, it } from "vitest";

import { isBackupData } from "../server/_core/googleBackupDomain";

const valid = {
  expenses: [{ id: "exp_1", date: "2026-12-12", category: "Food", amount: 125.5, note: "lunch", createdAt: 1 }],
  incomes: { "2026-12": 50000 },
  categories: ["Food", "Travel"],
};

describe("Google backup payload validation", () => {
  it("accepts the app's backup shape", () => {
    expect(isBackupData(valid)).toBe(true);
  });

  it("rejects invalid amounts, malformed month keys, and oversized fields", () => {
    expect(isBackupData({ ...valid, expenses: [{ ...valid.expenses[0], amount: -1 }] })).toBe(false);
    expect(isBackupData({ ...valid, expenses: [{ ...valid.expenses[0], date: "2026-02-30" }] })).toBe(false);
    expect(isBackupData({ ...valid, incomes: { "2026-13": 100 } })).toBe(false);
    expect(isBackupData({ ...valid, categories: ["x".repeat(65)] })).toBe(false);
  });

  it("rejects incomplete or oversized collection payloads", () => {
    expect(isBackupData({ expenses: [], incomes: {}, categories: [] })).toBe(true);
    expect(isBackupData({ ...valid, expenses: new Array(20_001).fill(valid.expenses[0]) })).toBe(false);
    expect(isBackupData({ expenses: [], incomes: [], categories: [] })).toBe(false);
  });
});

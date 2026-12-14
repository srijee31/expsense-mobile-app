import { describe, expect, it } from "vitest";

import { parseExpenseImportCsv, planExpenseImport } from "../lib/expense-import";
import type { ExpenseRecord } from "../lib/expense-domain";

const stagedCsv = "\uFEFFDate,Category,Amount (INR),Note,Import ID\r\n2025-01-02,Food,12.5,\"tea, snack\",imp_stable_1\r\n";

describe("historical expense CSV import", () => {
  it("parses the staged schema, BOM, quoted commas, and stable IDs", () => {
    expect(parseExpenseImportCsv(stagedCsv, 1234)).toEqual([
      { id: "imp_stable_1", date: "2025-01-02", category: "Food", amount: 12.5, note: "tea, snack", createdAt: 1234 },
    ]);
  });

  it("supports standard app-export CSV and deterministically distinguishes repeated rows", () => {
    const csv = "Date,Category,Amount (INR),Note\n2025-02-01,Food,50,tea\n2025-02-01,Food,50,tea\n";
    const first = parseExpenseImportCsv(csv, 10);
    const second = parseExpenseImportCsv(csv, 20);
    expect(first.map(({ id }) => id)).toEqual(second.map(({ id }) => id));
    expect(new Set(first.map(({ id }) => id)).size).toBe(2);
    expect(first[0].id).not.toBe(first[1].id);
  });

  it("rejects invalid dates, non-positive amounts, and repeated explicit IDs before import", () => {
    expect(() => parseExpenseImportCsv("Date,Category,Amount\n2025-02-30,Food,10")).toThrow(/row 2.*invalid date/i);
    expect(() => parseExpenseImportCsv("Date,Category,Amount\n2025-02-01,Food,0")).toThrow(/positive numeric amount/i);
    expect(() => parseExpenseImportCsv("Date,Category,Amount,Import ID\n2025-02-01,Food,10,same\n2025-02-02,Food,12,same")).toThrow(/repeats an import ID/i);
  });

  it("preserves existing records and skips IDs already imported, without silently dropping exact-content rows", () => {
    const existing: ExpenseRecord[] = [
      { id: "manual", date: "2025-01-02", category: "Food", amount: 12.5, note: "tea, snack", createdAt: 1 },
      { id: "imp_stable_1", date: "2024-12-01", category: "Bills", amount: 300, createdAt: 2 },
    ];
    const incoming = [
      ...parseExpenseImportCsv(stagedCsv, 3),
      { id: "imp_new", date: "2025-03-10", category: "Transport", amount: 80, createdAt: 4 },
    ];
    const plan = planExpenseImport(existing, incoming);

    expect(plan.rowsToAdd.map((expense) => expense.id)).toEqual(["imp_new"]);
    expect(plan.nextExpenses).toHaveLength(3);
    expect(plan.nextExpenses.slice(0, 2)).toEqual(existing);
    expect(plan.nextExpenses[2]).toEqual(incoming[1]);
    expect(plan.skippedExistingIds).toBe(1);
    expect(plan.exactMatches).toBe(0);
    expect(existing).toHaveLength(2);
    expect(existing[0].amount).toBe(12.5);
  });

  it("reports exact matches and skips them only when explicitly requested", () => {
    const existing: ExpenseRecord[] = [
      { id: "manual", date: "2025-01-02", category: "Food", amount: 12.5, note: "tea, snack", createdAt: 1 },
    ];
    const incoming = parseExpenseImportCsv(stagedCsv, 3);
    const defaultPlan = planExpenseImport(existing, incoming);
    const optInPlan = planExpenseImport(existing, incoming, { skipExactMatches: true });

    expect(defaultPlan.rowsToAdd).toHaveLength(1);
    expect(defaultPlan.exactMatches).toBe(1);
    expect(defaultPlan.skippedExactMatches).toBe(0);
    expect(optInPlan.rowsToAdd).toHaveLength(0);
    expect(optInPlan.skippedExactMatches).toBe(1);
  });
});

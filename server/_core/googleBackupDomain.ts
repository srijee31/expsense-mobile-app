import { isMonthKey, type BackupData } from "../../lib/backup-domain";

function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isBackupData(value: unknown): value is BackupData {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  if (!Array.isArray(input.expenses) || input.expenses.length > 20_000) return false;
  if (!input.incomes || typeof input.incomes !== "object" || Array.isArray(input.incomes)) return false;
  if (!Array.isArray(input.categories) || input.categories.length > 200) return false;

  const expensesValid = input.expenses.every((expense) => {
    if (!expense || typeof expense !== "object" || Array.isArray(expense)) return false;
    const row = expense as Record<string, unknown>;
    return typeof row.id === "string" && row.id.length > 0 && row.id.length <= 128 &&
      typeof row.date === "string" && isDateKey(row.date) &&
      typeof row.category === "string" && row.category.trim().length > 0 && row.category.length <= 64 &&
      typeof row.amount === "number" && Number.isFinite(row.amount) && row.amount > 0 &&
      (row.note === undefined || (typeof row.note === "string" && row.note.length <= 1000)) &&
      typeof row.createdAt === "number" && Number.isFinite(row.createdAt);
  });
  const incomesValid = Object.entries(input.incomes as Record<string, unknown>).every(
    ([key, amount]) => isMonthKey(key) && typeof amount === "number" && Number.isFinite(amount) && amount >= 0,
  );
  const categoriesValid = input.categories.every(
    (category) => typeof category === "string" && category.trim().length > 0 && category.length <= 64,
  );
  return expensesValid && incomesValid && categoriesValid;
}

import { DEFAULT_CATEGORIES, type ExpenseRecord } from "./expense-domain";

export type BackupData = {
  expenses: ExpenseRecord[];
  incomes: Record<string, number>;
  categories: string[];
};

export function isMonthKey(value: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  return true;
}

export function hasUserData(data: BackupData): boolean {
  return data.expenses.length > 0 || Object.keys(data.incomes).length > 0 ||
    data.categories.some((category) => !DEFAULT_CATEGORIES.includes(category));
}

export function normalizeBackupData(raw: unknown): BackupData {
  if (!raw || typeof raw !== "object") {
    return { expenses: [], incomes: {}, categories: [...DEFAULT_CATEGORIES] };
  }
  const data = raw as Partial<BackupData>;
  const expenses = Array.isArray(data.expenses)
    ? data.expenses.filter((item): item is ExpenseRecord => !!item && typeof item.id === "string" &&
      typeof item.date === "string" && typeof item.category === "string" && Number.isFinite(item.amount) && item.amount > 0)
    : [];
  const incomes = data.incomes && typeof data.incomes === "object"
    ? Object.fromEntries(Object.entries(data.incomes).filter(([key, value]) =>
      isMonthKey(key) && typeof value === "number" && Number.isFinite(value) && value >= 0))
    : {};
  const categories = Array.isArray(data.categories)
    ? [...new Set(data.categories.filter((item): item is string => typeof item === "string" && item.trim().length > 0))]
    : [...DEFAULT_CATEGORIES];
  return { expenses, incomes, categories: categories.length ? categories : [...DEFAULT_CATEGORIES] };
}

export function mergeBackupData(local: BackupData, remote: BackupData): BackupData {
  const expenses = new Map<string, ExpenseRecord>();
  remote.expenses.forEach((expense) => expenses.set(expense.id, expense));
  local.expenses.forEach((expense) => expenses.set(expense.id, expense));
  return {
    expenses: [...expenses.values()],
    incomes: { ...remote.incomes, ...local.incomes },
    categories: [...new Set([...DEFAULT_CATEGORIES, ...remote.categories, ...local.categories])],
  };
}

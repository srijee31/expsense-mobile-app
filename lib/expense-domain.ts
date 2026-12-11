export type ExpenseRecord = {
  id: string;
  date: string;
  category: string;
  amount: number;
  note?: string;
  createdAt: number;
};

export type ReportPeriod = "day" | "week" | "month" | "year";

export const DEFAULT_CATEGORIES = [
  "Food",
  "Transport",
  "Groceries",
  "Bills",
  "Shopping",
  "Health",
  "Entertainment",
  "Other",
];

export function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateKey(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function formatCurrency(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(safeAmount);
}

export function formatCompactCurrency(amount: number): string {
  const absolute = Math.abs(amount);
  if (absolute >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
  if (absolute >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (absolute >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return `₹${Math.round(amount)}`;
}

export function getMonthSummary(
  expenses: ExpenseRecord[],
  month: Date,
  income: number,
) {
  const key = monthKey(month);
  const filtered = expenses.filter((expense) => expense.date.slice(0, 7) === key);
  const total = filtered.reduce((sum, expense) => sum + expense.amount, 0);
  return {
    monthKey: key,
    income,
    total,
    remaining: income - total,
    transactionCount: filtered.length,
  };
}

export function getDailyTotalsForMonth(expenses: ExpenseRecord[], month: Date) {
  const key = monthKey(month);
  return expenses.reduce<Record<string, number>>((totals, expense) => {
    if (expense.date.slice(0, 7) === key) {
      totals[expense.date] = (totals[expense.date] ?? 0) + expense.amount;
    }
    return totals;
  }, {});
}

export function getPeriodBounds(cursor: Date, period: ReportPeriod) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const day = cursor.getDate();

  if (period === "day") {
    const date = new Date(year, month, day);
    return { start: date, end: date };
  }
  if (period === "week") {
    const start = new Date(year, month, day - cursor.getDay());
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return { start, end };
  }
  if (period === "month") {
    return {
      start: new Date(year, month, 1),
      end: new Date(year, month + 1, 0),
    };
  }
  return { start: new Date(year, 0, 1), end: new Date(year, 11, 31) };
}

function shortDate(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(date);
}

export function getPeriodLabel(cursor: Date, period: ReportPeriod): string {
  const { start, end } = getPeriodBounds(cursor, period);
  if (period === "day") {
    return new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(start);
  }
  if (period === "week") {
    const yearSuffix = start.getFullYear() === end.getFullYear() ? `, ${end.getFullYear()}` : "";
    return `${shortDate(start)} – ${shortDate(end)}${yearSuffix}`;
  }
  if (period === "month") {
    return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(start);
  }
  return String(start.getFullYear());
}

export function movePeriod(cursor: Date, period: ReportPeriod, amount: number): Date {
  const next = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
  if (period === "day") next.setDate(next.getDate() + amount);
  else if (period === "week") next.setDate(next.getDate() + amount * 7);
  else if (period === "month") next.setMonth(next.getMonth() + amount);
  else next.setFullYear(next.getFullYear() + amount);
  return next;
}

export function getPeriodSummary(
  expenses: ExpenseRecord[],
  period: ReportPeriod,
  cursor: Date,
) {
  const { start, end } = getPeriodBounds(cursor, period);
  const first = dateKey(start);
  const last = dateKey(end);
  const filtered = expenses.filter((expense) => expense.date >= first && expense.date <= last);
  const totals = filtered.reduce<Record<string, number>>((result, expense) => {
    result[expense.category] = (result[expense.category] ?? 0) + expense.amount;
    return result;
  }, {});
  const categories = Object.entries(totals)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
  return {
    total: filtered.reduce((sum, expense) => sum + expense.amount, 0),
    count: filtered.length,
    categories,
    start,
    end,
  };
}

function escapeCsvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function buildExpensesCsv(expenses: ExpenseRecord[]): string {
  const rows: Array<Array<string | number>> = [
    ["Date", "Category", "Amount (INR)", "Note"],
    ...[...expenses]
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
      .map((expense) => [expense.date, expense.category, expense.amount.toFixed(2), expense.note ?? ""]),
  ];
  return `\uFEFF${rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n")}`;
}

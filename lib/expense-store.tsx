import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import {
  DEFAULT_CATEGORIES,
  type ExpenseRecord,
  monthKey,
} from "@/lib/expense-domain";

const STORAGE_KEY = "expense-tracker.android.v1";

type PersistedData = {
  expenses: ExpenseRecord[];
  incomes: Record<string, number>;
  categories: string[];
};

type ExpenseDraft = Omit<ExpenseRecord, "id" | "createdAt"> & { id?: string; createdAt?: number };

type ExpenseStoreValue = PersistedData & {
  hydrated: boolean;
  addExpense: (draft: ExpenseDraft) => Promise<boolean>;
  updateExpense: (id: string, draft: ExpenseDraft) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
  setIncome: (date: Date, value: number) => Promise<boolean>;
  addCategory: (name: string) => Promise<"added" | "duplicate" | "invalid" | "storage-error">;
};

const emptyData: PersistedData = {
  expenses: [],
  incomes: {},
  categories: [...DEFAULT_CATEGORIES],
};

const ExpenseStoreContext = createContext<ExpenseStoreValue | null>(null);

function normalizeData(raw: unknown): PersistedData {
  if (!raw || typeof raw !== "object") return emptyData;
  const data = raw as Partial<PersistedData>;
  const expenses = Array.isArray(data.expenses)
    ? data.expenses.filter((item): item is ExpenseRecord => {
        return (
          !!item &&
          typeof item.id === "string" &&
          typeof item.date === "string" &&
          typeof item.category === "string" &&
          Number.isFinite(item.amount) &&
          item.amount > 0
        );
      })
    : [];
  const incomes =
    data.incomes && typeof data.incomes === "object"
      ? Object.fromEntries(
          Object.entries(data.incomes).filter(
            ([key, value]) => /^\d{4}-\d{2}$/.test(key) && typeof value === "number" && Number.isFinite(value) && value >= 0,
          ),
        )
      : {};
  const categories = Array.isArray(data.categories)
    ? [...new Set(data.categories.filter((item): item is string => typeof item === "string" && item.trim().length > 0))]
    : [...DEFAULT_CATEGORIES];
  return { expenses, incomes, categories: categories.length ? categories : [...DEFAULT_CATEGORIES] };
}

export function ExpenseProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<PersistedData>(emptyData);
  const dataRef = useRef<PersistedData>(emptyData);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((serialized) => {
        if (!mounted || !serialized) return;
        const restored = normalizeData(JSON.parse(serialized));
        dataRef.current = restored;
        setData(restored);
      })
      .catch(() => {
        // Keep the app usable with an empty local store if the device data is unreadable.
      })
      .finally(() => {
        if (mounted) setHydrated(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const commit = useCallback(async (next: PersistedData): Promise<boolean> => {
    dataRef.current = next;
    setData(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }, []);

  const addExpense = useCallback(
    async (draft: ExpenseDraft) => {
      const expense: ExpenseRecord = {
        id: draft.id ?? `exp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        date: draft.date,
        category: draft.category,
        amount: draft.amount,
        note: draft.note?.trim() || undefined,
        createdAt: draft.createdAt ?? Date.now(),
      };
      return commit({ ...dataRef.current, expenses: [...dataRef.current.expenses, expense] });
    },
    [commit],
  );

  const updateExpense = useCallback(
    async (id: string, draft: ExpenseDraft) => {
      const expenses = dataRef.current.expenses.map((expense) =>
        expense.id === id
          ? { ...expense, date: draft.date, category: draft.category, amount: draft.amount, note: draft.note?.trim() || undefined }
          : expense,
      );
      return commit({ ...dataRef.current, expenses });
    },
    [commit],
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      return commit({
        ...dataRef.current,
        expenses: dataRef.current.expenses.filter((expense) => expense.id !== id),
      });
    },
    [commit],
  );

  const setIncome = useCallback(
    async (date: Date, value: number) => {
      const incomes = { ...dataRef.current.incomes, [monthKey(date)]: value };
      return commit({ ...dataRef.current, incomes });
    },
    [commit],
  );

  const addCategory = useCallback(
    async (value: string) => {
      const name = value.trim().replace(/\s+/g, " ");
      if (!name || name.length > 24) return "invalid" as const;
      if (dataRef.current.categories.some((category) => category.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        return "duplicate" as const;
      }
      const saved = await commit({
        ...dataRef.current,
        categories: [...dataRef.current.categories, name],
      });
      return saved ? ("added" as const) : ("storage-error" as const);
    },
    [commit],
  );

  const value = useMemo(
    () => ({ ...data, hydrated, addExpense, updateExpense, deleteExpense, setIncome, addCategory }),
    [data, hydrated, addExpense, updateExpense, deleteExpense, setIncome, addCategory],
  );

  return <ExpenseStoreContext.Provider value={value}>{children}</ExpenseStoreContext.Provider>;
}

export function useExpenseStore(): ExpenseStoreValue {
  const value = useContext(ExpenseStoreContext);
  if (!value) throw new Error("useExpenseStore must be used within ExpenseProvider");
  return value;
}

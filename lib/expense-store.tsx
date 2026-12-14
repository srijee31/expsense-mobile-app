import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Network from "expo-network";
import { AppState } from "react-native";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import {
  DEFAULT_CATEGORIES,
  type ExpenseRecord,
  monthKey,
  parseDateKey,
} from "@/lib/expense-domain";
import { planExpenseImport } from "@/lib/expense-import";
import {
  fetchGoogleBackup,
  googleIdentity,
  hasUserData,
  mergeBackupData,
  normalizeBackupData,
  saveGoogleBackup,
  type BackupData,
  type RemoteBackup,
} from "@/lib/google-cloud-sync";
import { getCachedGoogleEmail, signOutGoogle, type GoogleIdentity } from "@/lib/google-sign-in";

const STORAGE_KEY = "expense-tracker.android.v1";

type PersistedData = BackupData;
type ExpenseDraft = Omit<ExpenseRecord, "id" | "createdAt"> & { id?: string; createdAt?: number };
export type ExpenseImportStoreResult = {
  saved: boolean;
  added: number;
  skippedExistingIds: number;
  skippedExactMatches: number;
  error?: string;
};
type SyncStatus = "idle" | "syncing" | "synced" | "error";
type AuthStatus = "checking" | "signed-out" | "signed-in";
type PendingGoogleMerge = {
  identity: GoogleIdentity;
  remote: RemoteBackup;
  localExpenseCount: number;
  cloudExpenseCount: number;
};
type DataUpdater = (current: PersistedData) => PersistedData;

type ExpenseStoreValue = PersistedData & {
  hydrated: boolean;
  authStatus: AuthStatus;
  googleEmail: string | null;
  syncStatus: SyncStatus;
  pendingGoogleMerge: PendingGoogleMerge | null;
  connectGoogle: () => Promise<void>;
  confirmGoogleMerge: () => Promise<void>;
  cancelGoogleMerge: () => Promise<void>;
  syncNow: () => Promise<void>;
  disconnectGoogle: () => Promise<void>;
  addExpense: (draft: ExpenseDraft) => Promise<boolean>;
  importExpenseRecords: (records: ExpenseRecord[], options?: { skipExactMatches?: boolean }) => Promise<ExpenseImportStoreResult>;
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

export function ExpenseProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<PersistedData>(emptyData);
  const dataRef = useRef<PersistedData>(emptyData);
  const [hydrated, setHydrated] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus>("checking");
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [pendingGoogleMerge, setPendingGoogleMerge] = useState<PendingGoogleMerge | null>(null);
  const accountRef = useRef<{ email: string; revision: number } | null>(null);
  const accountEpoch = useRef(0);
  const syncPausedRef = useRef(false);
  const syncQueue = useRef<Promise<void>>(Promise.resolve());
  const mutationQueue = useRef<Promise<unknown>>(Promise.resolve());
  const startupChecked = useRef(false);

  const serialize = useCallback(<T,>(work: () => Promise<T>): Promise<T> => {
    const result = mutationQueue.current.then(work, work);
    mutationQueue.current = result.then(() => undefined, () => undefined);
    return result;
  }, []);

  const persistLocal = useCallback(async (next: PersistedData): Promise<boolean> => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      return false;
    }
    dataRef.current = next;
    setData(next);
    return true;
  }, []);

  const enqueueSnapshot = useCallback((snapshot: PersistedData, preferredToken?: string): Promise<void> => {
    const scheduledEpoch = accountEpoch.current;
    const operation = syncQueue.current.then(async () => {
      if (syncPausedRef.current) return;
      const account = accountRef.current;
      if (!account || accountEpoch.current !== scheduledEpoch) return;
      setSyncStatus("syncing");
      const identity = preferredToken ? null : await googleIdentity(false);
      const token = preferredToken ?? identity?.idToken;
      if (!token) throw new Error("Sign in with Google again to resume backup.");
      let saved: RemoteBackup;
      try {
        saved = await saveGoogleBackup(token, snapshot, account.revision);
      } catch (error) {
        if (error && typeof error === "object" && "conflict" in error && token) {
          const latest = await fetchGoogleBackup(token).catch(() => null);
          const latestData = latest ? normalizeBackupData(latest.data) : null;
          if (latest && latestData && accountEpoch.current === scheduledEpoch) {
            setPendingGoogleMerge({
              identity: { idToken: token, email: account.email },
              remote: latest,
              localExpenseCount: dataRef.current.expenses.length,
              cloudExpenseCount: latestData.expenses.length,
            });
            throw new Error("The cloud copy changed on another device. Review and confirm the merge before syncing.");
          }
        }
        throw error;
      }
      if (accountEpoch.current !== scheduledEpoch || !accountRef.current) return;
      accountRef.current = { email: account.email, revision: saved.revision };
      setSyncStatus("synced");
    });
    syncQueue.current = operation.then(() => undefined, () => undefined);
    return operation.catch((error) => {
      if (accountEpoch.current === scheduledEpoch && accountRef.current) setSyncStatus("error");
      throw error;
    });
  }, []);

  const commit = useCallback((update: DataUpdater): Promise<boolean> => serialize(async () => {
    const next = update(dataRef.current);
    const savedLocally = await persistLocal(next);
    if (!savedLocally) return false;
    if (accountRef.current && !syncPausedRef.current) void enqueueSnapshot(next).catch(() => undefined);
    return true;
  }), [enqueueSnapshot, persistLocal, serialize]);

  const applyGoogleLink = useCallback(async (identity: GoogleIdentity, remote: RemoteBackup | null) => {
    let initialSync: Promise<void> | null = null;
    await serialize(async () => {
      const local = dataRef.current;
      const remoteData = remote ? normalizeBackupData(remote.data) : null;
      const merged = remoteData
        ? (hasUserData(local) ? mergeBackupData(local, remoteData) : remoteData)
        : local;
      if (!await persistLocal(merged)) {
        throw new Error("Could not save the restored data on this device.");
      }
      accountEpoch.current += 1;
      accountRef.current = { email: identity.email, revision: remote?.revision ?? 0 };
      syncPausedRef.current = false;
      setGoogleEmail(identity.email);
      setPendingGoogleMerge(null);
      const shouldUpload = !remoteData || JSON.stringify(merged) !== JSON.stringify(remoteData);
      if (shouldUpload) {
        initialSync = enqueueSnapshot(merged, identity.idToken);
      } else {
        setSyncStatus("synced");
      }
    });
    if (initialSync) await initialSync;
  }, [enqueueSnapshot, persistLocal, serialize]);

  const beginGoogleLink = useCallback(async (identity: GoogleIdentity) => {
    const remote = await fetchGoogleBackup(identity.idToken);
    const local = dataRef.current;
    const remoteData = remote ? normalizeBackupData(remote.data) : null;
    if (remote && remoteData && hasUserData(local) && hasUserData(remoteData)) {
      setPendingGoogleMerge({
        identity,
        remote,
        localExpenseCount: local.expenses.length,
        cloudExpenseCount: remoteData.expenses.length,
      });
      setSyncStatus("idle");
      return false;
    }
    await applyGoogleLink(identity, remote);
    return true;
  }, [applyGoogleLink]);

  const resumeCloudSync = useCallback(async () => {
    if (syncPausedRef.current || pendingGoogleMerge) return;
    if (accountRef.current) {
      await enqueueSnapshot(dataRef.current);
      return;
    }
    const identity = await googleIdentity(false);
    if (!identity) return;
    setGoogleEmail(identity.email);
    setAuthStatus("signed-in");
    await beginGoogleLink(identity);
  }, [beginGoogleLink, enqueueSnapshot, pendingGoogleMerge]);

  const connectGoogle = useCallback(async () => {
    if (!hydrated) throw new Error("Wait until your on-device records have loaded, then try again.");
    setAuthStatus("checking");
    setSyncStatus("syncing");
    try {
      const identity = await googleIdentity(true);
      if (!identity) throw new Error("Google sign-in did not return an account.");
      setGoogleEmail(identity.email);
      setAuthStatus("signed-in");
      try {
        await beginGoogleLink(identity);
      } catch {
        // Sign-in remains valid when the network backup is temporarily unavailable.
        setSyncStatus("error");
      }
    } catch (error) {
      setAuthStatus("signed-out");
      setSyncStatus("error");
      throw error;
    }
  }, [beginGoogleLink, hydrated]);

  const confirmGoogleMerge = useCallback(async () => {
    const pending = pendingGoogleMerge;
    if (!pending) return;
    try {
      await applyGoogleLink(pending.identity, pending.remote);
    } catch (error) {
      setPendingGoogleMerge(pending);
      setSyncStatus("error");
      throw error;
    }
  }, [applyGoogleLink, pendingGoogleMerge]);

  const cancelGoogleMerge = useCallback(async () => {
    accountEpoch.current += 1;
    accountRef.current = null;
    syncPausedRef.current = true;
    setPendingGoogleMerge(null);
    setSyncStatus("error");
  }, []);

  const disconnectGoogle = useCallback(async () => {
    accountEpoch.current += 1;
    accountRef.current = null;
    syncPausedRef.current = false;
    setGoogleEmail(null);
    setPendingGoogleMerge(null);
    setSyncStatus("idle");
    setAuthStatus("signed-out");
    await signOutGoogle();
  }, []);

  const syncNow = useCallback(async () => {
    if (pendingGoogleMerge) throw new Error("Review and confirm the cloud merge before syncing.");
    syncPausedRef.current = false;
    if (!accountRef.current) {
      const identity = await googleIdentity(false);
      if (!identity) throw new Error("Sign in with Google again to resume backup.");
      const linked = await beginGoogleLink(identity);
      if (!linked) throw new Error("Review and confirm the cloud merge before syncing.");
      return;
    }
    await enqueueSnapshot(dataRef.current);
  }, [beginGoogleLink, enqueueSnapshot, pendingGoogleMerge]);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((serialized) => {
        if (!mounted || !serialized) return;
        const restored = normalizeBackupData(JSON.parse(serialized));
        dataRef.current = restored;
        setData(restored);
      })
      .catch(() => {
        // Keep the app usable with an empty local store if the device data is unreadable.
      })
      .finally(() => {
        if (mounted) setHydrated(true);
      });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!hydrated || startupChecked.current) return;
    startupChecked.current = true;
    let active = true;
    void (async () => {
      let cachedEmail: string | null = null;
      try {
        cachedEmail = getCachedGoogleEmail();
      } catch {
        // A missing native session still leaves the signed-out gate available.
      }
      if (cachedEmail) setGoogleEmail(cachedEmail);
      try {
        const identity = await googleIdentity(false);
        if (!active) return;
        if (!identity) {
          setAuthStatus(cachedEmail ? "signed-in" : "signed-out");
          return;
        }
        setGoogleEmail(identity.email);
        setAuthStatus("signed-in");
        try {
          await beginGoogleLink(identity);
        } catch {
          if (active) setSyncStatus("error");
        }
      } catch {
        if (!active) return;
        if (cachedEmail) {
          setGoogleEmail(cachedEmail);
          setAuthStatus("signed-in");
          setSyncStatus("error");
        } else {
          setAuthStatus("signed-out");
        }
      }
    })();
    return () => { active = false; };
  }, [beginGoogleLink, hydrated]);

  useEffect(() => {
    const subscription = Network.addNetworkStateListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        void resumeCloudSync().catch(() => setSyncStatus("error"));
      }
    });
    return () => subscription.remove();
  }, [resumeCloudSync]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void resumeCloudSync().catch(() => setSyncStatus("error"));
      }
    });
    return () => subscription.remove();
  }, [resumeCloudSync]);

  const addExpense = useCallback(async (draft: ExpenseDraft) => {
    const expense: ExpenseRecord = {
      id: draft.id ?? `exp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      date: draft.date,
      category: draft.category,
      amount: draft.amount,
      note: draft.note?.trim() || undefined,
      createdAt: draft.createdAt ?? Date.now(),
    };
    return commit((current) => ({ ...current, expenses: [...current.expenses, expense] }));
  }, [commit]);

  const importExpenseRecords = useCallback((records: ExpenseRecord[], options: { skipExactMatches?: boolean } = {}) =>
    serialize(async () => {
      if (pendingGoogleMerge) {
        return { saved: false, added: 0, skippedExistingIds: 0, skippedExactMatches: 0, error: "Resolve the existing local/cloud merge in Settings before importing." };
      }
      if (!Array.isArray(records) || records.some((expense) =>
        !expense || typeof expense.id !== "string" || !expense.id || expense.id.length > 128 ||
        typeof expense.date !== "string" || !parseDateKey(expense.date) || typeof expense.category !== "string" || !expense.category.trim() || expense.category.length > 64 ||
        typeof expense.amount !== "number" || !Number.isFinite(expense.amount) || expense.amount <= 0 ||
        typeof expense.createdAt !== "number" || !Number.isFinite(expense.createdAt) ||
        (expense.note !== undefined && (typeof expense.note !== "string" || expense.note.length > 1000)))) {
        return { saved: false, added: 0, skippedExistingIds: 0, skippedExactMatches: 0, error: "The selected CSV contains invalid expense data." };
      }

      const current = dataRef.current;
      const plan = planExpenseImport(current.expenses, records, options);
      if (plan.nextExpenses.length > 20_000) {
        return { saved: false, added: 0, skippedExistingIds: plan.skippedExistingIds, skippedExactMatches: plan.skippedExactMatches, error: "This import would exceed the app's 20,000-expense backup limit." };
      }

      const categories = [...current.categories];
      const categoryKeys = new Set(categories.map((category) => category.trim().toLocaleLowerCase()));
      for (const expense of records) {
        const category = expense.category.trim();
        const key = category.toLocaleLowerCase();
        if (!categoryKeys.has(key)) {
          categories.push(category);
          categoryKeys.add(key);
        }
      }
      if (categories.length > 200) {
        return { saved: false, added: 0, skippedExistingIds: plan.skippedExistingIds, skippedExactMatches: plan.skippedExactMatches, error: "This import would exceed the app's 200-category backup limit." };
      }

      const next: PersistedData = {
        ...current,
        expenses: plan.nextExpenses,
        categories,
      };
      if (plan.rowsToAdd.length === 0 && categories.length === current.categories.length) {
        return { saved: true, added: 0, skippedExistingIds: plan.skippedExistingIds, skippedExactMatches: plan.skippedExactMatches };
      }
      if (!await persistLocal(next)) {
        return { saved: false, added: 0, skippedExistingIds: plan.skippedExistingIds, skippedExactMatches: plan.skippedExactMatches, error: "Could not save the import on this device. No records were added." };
      }
      if (accountRef.current && !syncPausedRef.current) void enqueueSnapshot(next).catch(() => undefined);
      return { saved: true, added: plan.rowsToAdd.length, skippedExistingIds: plan.skippedExistingIds, skippedExactMatches: plan.skippedExactMatches };
    }),
  [enqueueSnapshot, pendingGoogleMerge, persistLocal, serialize]);

  const updateExpense = useCallback((id: string, draft: ExpenseDraft) => commit((current) => ({
    ...current,
    expenses: current.expenses.map((expense) => expense.id === id
      ? { ...expense, date: draft.date, category: draft.category, amount: draft.amount, note: draft.note?.trim() || undefined }
      : expense),
  })), [commit]);

  const deleteExpense = useCallback((id: string) => commit((current) => ({
    ...current,
    expenses: current.expenses.filter((expense) => expense.id !== id),
  })), [commit]);

  const setIncome = useCallback((date: Date, value: number) => commit((current) => ({
    ...current,
    incomes: { ...current.incomes, [monthKey(date)]: value },
  })), [commit]);

  const addCategory = useCallback((value: string) => serialize(async () => {
    const name = value.trim().replace(/\s+/g, " ");
    if (!name || name.length > 24) return "invalid" as const;
    if (dataRef.current.categories.some((category) => category.toLocaleLowerCase() === name.toLocaleLowerCase())) return "duplicate" as const;
    const current = dataRef.current;
    const next = { ...current, categories: [...current.categories, name] };
    if (!await persistLocal(next)) return "storage-error" as const;
    if (accountRef.current && !syncPausedRef.current) void enqueueSnapshot(next).catch(() => undefined);
    return "added" as const;
  }), [enqueueSnapshot, persistLocal, serialize]);

  const value = useMemo(() => ({
    ...data,
    hydrated,
    authStatus,
    googleEmail,
    syncStatus,
    pendingGoogleMerge,
    connectGoogle,
    confirmGoogleMerge,
    cancelGoogleMerge,
    syncNow,
    disconnectGoogle,
    addExpense,
    importExpenseRecords,
    updateExpense,
    deleteExpense,
    setIncome,
    addCategory,
  }), [data, hydrated, authStatus, googleEmail, syncStatus, pendingGoogleMerge, connectGoogle, confirmGoogleMerge, cancelGoogleMerge, syncNow, disconnectGoogle, addExpense, importExpenseRecords, updateExpense, deleteExpense, setIncome, addCategory]);

  return <ExpenseStoreContext.Provider value={value}>{children}</ExpenseStoreContext.Provider>;
}

export function useExpenseStore(): ExpenseStoreValue {
  const value = useContext(ExpenseStoreContext);
  if (!value) throw new Error("useExpenseStore must be used within ExpenseProvider");
  return value;
}

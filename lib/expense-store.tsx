import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Network from "expo-network";
import { AppState } from "react-native";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import {
  DEFAULT_CATEGORIES,
  type ExpenseRecord,
  monthKey,
} from "@/lib/expense-domain";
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
import { signOutGoogle, type GoogleIdentity } from "@/lib/google-sign-in";

const STORAGE_KEY = "expense-tracker.android.v1";

type PersistedData = BackupData;
type ExpenseDraft = Omit<ExpenseRecord, "id" | "createdAt"> & { id?: string; createdAt?: number };
type SyncStatus = "idle" | "syncing" | "synced" | "error";
type PendingGoogleMerge = {
  identity: GoogleIdentity;
  remote: RemoteBackup;
  localExpenseCount: number;
  cloudExpenseCount: number;
};
type DataUpdater = (current: PersistedData) => PersistedData;

type ExpenseStoreValue = PersistedData & {
  hydrated: boolean;
  googleEmail: string | null;
  syncStatus: SyncStatus;
  pendingGoogleMerge: PendingGoogleMerge | null;
  connectGoogle: () => Promise<void>;
  confirmGoogleMerge: () => Promise<void>;
  cancelGoogleMerge: () => Promise<void>;
  syncNow: () => Promise<void>;
  disconnectGoogle: () => Promise<void>;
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

export function ExpenseProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<PersistedData>(emptyData);
  const dataRef = useRef<PersistedData>(emptyData);
  const [hydrated, setHydrated] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [pendingGoogleMerge, setPendingGoogleMerge] = useState<PendingGoogleMerge | null>(null);
  const accountRef = useRef<{ email: string; revision: number } | null>(null);
  const accountEpoch = useRef(0);
  const syncQueue = useRef<Promise<void>>(Promise.resolve());
  const mutationQueue = useRef<Promise<unknown>>(Promise.resolve());
  const startupChecked = useRef(false);

  const serialize = useCallback(<T,>(work: () => Promise<T>): Promise<T> => {
    const result = mutationQueue.current.then(work, work);
    mutationQueue.current = result.then(() => undefined, () => undefined);
    return result;
  }, []);

  const persistLocal = useCallback(async (next: PersistedData): Promise<boolean> => {
    dataRef.current = next;
    setData(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }, []);

  const enqueueSnapshot = useCallback((snapshot: PersistedData, preferredToken?: string): Promise<void> => {
    const scheduledEpoch = accountEpoch.current;
    const operation = syncQueue.current.then(async () => {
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
    if (accountRef.current) void enqueueSnapshot(next).catch(() => undefined);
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
      return;
    }
    await applyGoogleLink(identity, remote);
  }, [applyGoogleLink]);

  const connectGoogle = useCallback(async () => {
    if (!hydrated) throw new Error("Wait until your on-device records have loaded, then try again.");
    setSyncStatus("syncing");
    try {
      const identity = await googleIdentity(true);
      if (!identity) throw new Error("Google sign-in did not return an account.");
      await beginGoogleLink(identity);
    } catch (error) {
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
    setGoogleEmail(null);
    setPendingGoogleMerge(null);
    setSyncStatus("idle");
    await signOutGoogle();
  }, []);

  const disconnectGoogle = useCallback(async () => {
    accountEpoch.current += 1;
    accountRef.current = null;
    setGoogleEmail(null);
    setPendingGoogleMerge(null);
    setSyncStatus("idle");
    await signOutGoogle();
  }, []);

  const syncNow = useCallback(async () => {
    if (!accountRef.current) throw new Error("Connect your Google account before syncing.");
    await enqueueSnapshot(dataRef.current);
  }, [enqueueSnapshot]);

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
      try {
        const identity = await googleIdentity(false);
        if (!identity || !active) return;
        await beginGoogleLink(identity);
      } catch {
        if (active && accountRef.current) setSyncStatus("error");
      }
    })();
    return () => { active = false; };
  }, [beginGoogleLink, hydrated]);

  useEffect(() => {
    const subscription = Network.addNetworkStateListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false && accountRef.current) {
        void enqueueSnapshot(dataRef.current).catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, [enqueueSnapshot]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && accountRef.current) {
        void enqueueSnapshot(dataRef.current).catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, [enqueueSnapshot]);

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
    if (accountRef.current) void enqueueSnapshot(next).catch(() => undefined);
    return "added" as const;
  }), [enqueueSnapshot, persistLocal, serialize]);

  const value = useMemo(() => ({
    ...data,
    hydrated,
    googleEmail,
    syncStatus,
    pendingGoogleMerge,
    connectGoogle,
    confirmGoogleMerge,
    cancelGoogleMerge,
    syncNow,
    disconnectGoogle,
    addExpense,
    updateExpense,
    deleteExpense,
    setIncome,
    addCategory,
  }), [data, hydrated, googleEmail, syncStatus, pendingGoogleMerge, connectGoogle, confirmGoogleMerge, cancelGoogleMerge, syncNow, disconnectGoogle, addExpense, updateExpense, deleteExpense, setIncome, addCategory]);

  return <ExpenseStoreContext.Provider value={value}>{children}</ExpenseStoreContext.Provider>;
}

export function useExpenseStore(): ExpenseStoreValue {
  const value = useContext(ExpenseStoreContext);
  if (!value) throw new Error("useExpenseStore must be used within ExpenseProvider");
  return value;
}

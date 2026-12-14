import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { evaluateCommitmentsForDate } from "../../shared/commitments.utils";
import type {
  AppCloudSettings,
  BudgetStatus,
  CommitmentDueItem,
  CommitmentKind,
  LedgerSnapshot,
  LedgerTransaction,
  MonthlyCashflowSummary,
  NetWorthSummary,
  SyncResponsePayload,
  TransactionType,
  WalletKind,
  ZaloUserProfile,
} from "../../shared/ledger.types";
import {
  defaultPlatformAdapter,
  type PlatformAdapter,
} from "../adapters/platform.adapter";
import { CloudSyncClient } from "../services/cloud-sync.client";
import {
  LedgerStorageService,
  computeBudgetStatus,
  computeMonthlyCashflow,
  computeNetWorth,
  computeWalletBalances,
  createDefaultSeedSnapshot,
  mergeSnapshotsLww,
} from "../services/ledger-storage.service";
import { shiftMonthKey, toMonthKey } from "../utils/currency";

export interface LedgerContextValue {
  user: ZaloUserProfile | null;
  isNativeZalo: boolean;
  snapshot: LedgerSnapshot;
  selectedMonth: string;
  setSelectedMonth: (monthKey: string) => void;
  stepMonth: (delta: number) => void;
  walletBalances: Record<string, number>;
  monthlyCashflow: MonthlyCashflowSummary;
  netWorth: NetWorthSummary;
  budgetStatus: BudgetStatus;
  commitmentDueItems: CommitmentDueItem[];
  cloudSettings: AppCloudSettings;
  isLoading: boolean;
  isSyncing: boolean;
  toastMessage: string | null;
  composerOpen: boolean;
  editingTransaction: LedgerTransaction | null;
  openComposer: (tx?: LedgerTransaction | null) => void;
  closeComposer: () => void;
  showToast: (message: string) => void;
  dismissToast: () => void;
  requestZaloAuthorize: () => Promise<void>;
  saveTransaction: (input: {
    id?: string;
    type: TransactionType;
    amount: number;
    accountId: string;
    toAccountId?: string;
    fee?: number;
    categoryId?: string;
    note: string;
    occurredOn: string;
  }) => Promise<void>;
  deleteTransaction: (txId: string) => Promise<void>;
  saveWallet: (input: {
    id?: string;
    name: string;
    kind: WalletKind;
    initialBalance: number;
    icon: string;
    color: string;
    isDefault: boolean;
    excludeFromTotal: boolean;
    adjustTargetBalance?: number;
    adjustNote?: string;
  }) => Promise<void>;
  adjustWalletBalance: (input: {
    walletId: string;
    targetBalance: number;
    note?: string;
    occurredOn?: string;
  }) => Promise<void>;
  deleteWallet: (walletId: string) => Promise<void>;
  addCategory: (input: {
    name: string;
    type: "expense" | "income";
    icon: string;
    color: string;
  }) => Promise<void>;
  saveCategory: (input: {
    id?: string;
    name: string;
    type: "expense" | "income";
    icon: string;
    color: string;
  }) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<void>;
  toggleArchiveCategory: (categoryId: string) => Promise<void>;
  updateMonthlyBudget: (monthKey: string, amount: number) => Promise<void>;
  saveCommitment: (input: {
    id?: string;
    title: string;
    kind: CommitmentKind;
    amount: number;
    dueDay: number;
    sourceAccountId: string;
    targetAccountId?: string;
    autoCreateDebtWallet?: boolean;
    initialDebtAmount?: number;
    disburseFromSource?: boolean;
    categoryId?: string;
    totalTerms?: number;
    paidTerms?: number;
    lastPaidMonth?: string;
    note?: string;
    isActive?: boolean;
  }) => Promise<void>;
  deleteCommitment: (commitmentId: string) => Promise<void>;
  payCommitment: (options: {
    commitmentId: string;
    customAmount?: number;
    occurredOn?: string;
    note?: string;
  }) => Promise<void>;
  recordLinkedTransaction: (input: {
    mode: "lend" | "collect_lending" | "borrow_to_wallet" | "borrow_expense" | "repay_debt";
    amount: number;
    accountId: string;
    categoryId?: string;
    commitmentId?: string;
    newTitle?: string;
    counterparty?: string;
    note: string;
    occurredOn: string;
  }) => Promise<void>;
  resetCommitmentStatus: (commitmentId: string) => Promise<void>;
  updateCloudSettings: (patch: Partial<AppCloudSettings>) => Promise<void>;
  syncNowWithTurso: (overrides?: {
    syncApiUrl?: string;
    syncPasskey?: string;
    syncUserId?: string;
  }) => Promise<SyncResponsePayload>;
  importBackupSnapshot: (incoming: LedgerSnapshot) => Promise<void>;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

interface LedgerProviderProps {
  children: React.ReactNode;
  adapter?: PlatformAdapter;
}

const EMPTY_SNAPSHOT: LedgerSnapshot = {
  wallets: [],
  categories: [],
  transactions: [],
  budgets: [],
  commitments: [],
};

/**
 * Provider trung tâm điều phối Sổ Thu Chi theo kiến trúc Local-First + Đồng bộ Turso Cloud.
 */
export const LedgerProvider: React.FC<LedgerProviderProps> = ({
  children,
  adapter = defaultPlatformAdapter,
}) => {
  const storage = useMemo(() => new LedgerStorageService(adapter), [adapter]);

  const [user, setUser] = useState<ZaloUserProfile | null>(null);
  const [snapshot, setSnapshot] = useState<LedgerSnapshot>(EMPTY_SNAPSHOT);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => toMonthKey());
  const [cloudSettings, setCloudSettings] = useState<AppCloudSettings>({
    syncApiUrl: "",
    autoSyncOnChange: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<LedgerTransaction | null>(null);
  const autoSyncedOnBootRef = useRef(false);
  const lastAutoSyncMsRef = useRef(0);
  const isSyncingRef = useRef(false);

  const isNativeZalo = useMemo(() => adapter.isNativeTauri(), [adapter]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  const dismissToast = useCallback(() => {
    setToastMessage(null);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      setIsLoading(true);
      try {
        const [loadedSnapshot, loadedCloud] = await Promise.all([
          storage.loadOrSeedSnapshot(),
          storage.getCloudSettings(),
        ]);
        const loadedUser = await adapter.getUserProfile(loadedCloud.syncUserId);
        if (!mounted) return;
        setUser(loadedUser);
        setSnapshot(loadedSnapshot);
        setCloudSettings(loadedCloud);
      } catch {
        if (!mounted) return;
        setSnapshot(createDefaultSeedSnapshot());
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    void bootstrap();
    return () => {
      mounted = false;
    };
  }, [adapter, storage]);

  const stepMonth = useCallback((delta: number) => {
    setSelectedMonth((prev) => shiftMonthKey(prev, delta));
  }, []);

  const openComposer = useCallback((tx: LedgerTransaction | null = null) => {
    setEditingTransaction(tx);
    setComposerOpen(true);
  }, []);

  const closeComposer = useCallback(() => {
    setComposerOpen(false);
    setEditingTransaction(null);
  }, []);

  const walletBalances = useMemo(
    () => computeWalletBalances(snapshot.wallets, snapshot.transactions),
    [snapshot.transactions, snapshot.wallets]
  );

  const monthlyCashflow = useMemo(
    () =>
      computeMonthlyCashflow(
        snapshot.transactions,
        selectedMonth,
        snapshot.wallets
      ),
    [selectedMonth, snapshot.transactions, snapshot.wallets]
  );

  const netWorth = useMemo(
    () => computeNetWorth(snapshot.wallets, walletBalances),
    [snapshot.wallets, walletBalances]
  );

  const budgetStatus = useMemo(
    () =>
      computeBudgetStatus(
        snapshot.budgets,
        snapshot.transactions,
        selectedMonth,
        new Date(),
        snapshot.wallets
      ),
    [selectedMonth, snapshot.budgets, snapshot.transactions, snapshot.wallets]
  );

  const commitmentDueItems = useMemo(
    () =>
      evaluateCommitmentsForDate({
        commitments: snapshot.commitments ?? [],
        walletBalances,
      }),
    [snapshot.commitments, walletBalances]
  );

  const requestZaloAuthorize = useCallback(async () => {
    const profile = await adapter.getUserProfile(cloudSettings.syncUserId);
    setUser(profile);
    showToast("Đã làm mới hồ sơ thiết bị.");
  }, [adapter, cloudSettings.syncUserId, showToast]);

  const saveTransaction = useCallback(
    async (input: {
      id?: string;
      type: TransactionType;
      amount: number;
      accountId: string;
      toAccountId?: string;
      fee?: number;
      categoryId?: string;
      note: string;
      occurredOn: string;
    }) => {
      const next = await storage.upsertTransaction(snapshot, input);
      setSnapshot(next);
      showToast(input.id ? "Đã cập nhật giao dịch." : "Đã ghi nhận giao dịch mới.");
    },
    [showToast, snapshot, storage]
  );

  const deleteTransaction = useCallback(
    async (txId: string) => {
      const next = await storage.softDeleteTransaction(snapshot, txId);
      setSnapshot(next);
      showToast("Đã xóa giao dịch.");
    },
    [showToast, snapshot, storage]
  );

  const saveWallet = useCallback(
    async (input: {
      id?: string;
      name: string;
      kind: WalletKind;
      initialBalance: number;
      icon: string;
      color: string;
      isDefault: boolean;
      excludeFromTotal: boolean;
      adjustTargetBalance?: number;
      adjustNote?: string;
    }) => {
      const next = await storage.upsertWallet(snapshot, input);
      setSnapshot(next);
      showToast(input.id ? "Đã cập nhật ví." : "Đã thêm ví mới.");
    },
    [showToast, snapshot, storage]
  );

  const adjustWalletBalance = useCallback(
    async (input: {
      walletId: string;
      targetBalance: number;
      note?: string;
      occurredOn?: string;
    }) => {
      const next = await storage.adjustWalletBalance(snapshot, input);
      setSnapshot(next);
      showToast("Đã điều chỉnh số dư ví và lưu vào lịch sử.");
    },
    [showToast, snapshot, storage]
  );

  const deleteWallet = useCallback(
    async (walletId: string) => {
      const next = await storage.softDeleteWallet(snapshot, walletId);
      setSnapshot(next);
      showToast("Đã xóa ví.");
    },
    [showToast, snapshot, storage]
  );

  const saveCategory = useCallback(
    async (input: {
      id?: string;
      name: string;
      type: "expense" | "income";
      icon: string;
      color: string;
    }) => {
      const next = await storage.upsertCategory(snapshot, input);
      setSnapshot(next);
      showToast(input.id ? "Đã cập nhật danh mục." : "Đã thêm danh mục mới.");
    },
    [showToast, snapshot, storage]
  );

  const addCategory = useCallback(
    async (input: {
      name: string;
      type: "expense" | "income";
      icon: string;
      color: string;
    }) => {
      await saveCategory(input);
    },
    [saveCategory]
  );

  const deleteCategory = useCallback(
    async (categoryId: string) => {
      const next = await storage.softDeleteCategory(snapshot, categoryId);
      setSnapshot(next);
      showToast("Đã xóa danh mục.");
    },
    [showToast, snapshot, storage]
  );

  const toggleArchiveCategory = useCallback(
    async (categoryId: string) => {
      const next = await storage.toggleArchiveCategory(snapshot, categoryId);
      setSnapshot(next);
      showToast("Đã cập nhật trạng thái danh mục.");
    },
    [showToast, snapshot, storage]
  );

  const updateMonthlyBudget = useCallback(
    async (monthKey: string, amount: number) => {
      const next = await storage.setMonthlyBudget(snapshot, monthKey, amount);
      setSnapshot(next);
      showToast("Đã lưu hạn mức ngân sách tháng.");
    },
    [showToast, snapshot, storage]
  );

  const saveCommitment = useCallback(
    async (input: {
      id?: string;
      title: string;
      kind: CommitmentKind;
      amount: number;
      dueDay: number;
      sourceAccountId: string;
      targetAccountId?: string;
      autoCreateDebtWallet?: boolean;
      initialDebtAmount?: number;
      disburseFromSource?: boolean;
      categoryId?: string;
      totalTerms?: number;
      paidTerms?: number;
      lastPaidMonth?: string;
      note?: string;
      isActive?: boolean;
    }) => {
      const next = await storage.upsertCommitment(snapshot, input);
      setSnapshot(next);
      showToast(input.id ? "Đã cập nhật khoản định kỳ." : "Đã thêm khoản định kỳ mới.");
    },
    [showToast, snapshot, storage]
  );

  const deleteCommitment = useCallback(
    async (commitmentId: string) => {
      const next = await storage.softDeleteCommitment(snapshot, commitmentId);
      setSnapshot(next);
      showToast("Đã xóa khoản định kỳ.");
    },
    [showToast, snapshot, storage]
  );

  const payCommitment = useCallback(
    async (options: {
      commitmentId: string;
      customAmount?: number;
      occurredOn?: string;
      note?: string;
    }) => {
      const { snapshot: next, transaction } = await storage.settleCommitment(
        snapshot,
        options
      );
      setSnapshot(next);
      showToast(`Đã hạch toán: ${transaction.note}`);
    },
    [showToast, snapshot, storage]
  );

  const recordLinkedTransaction = useCallback(
    async (input: {
      mode: "lend" | "collect_lending" | "borrow_to_wallet" | "borrow_expense" | "repay_debt";
      amount: number;
      accountId: string;
      categoryId?: string;
      commitmentId?: string;
      newTitle?: string;
      counterparty?: string;
      note: string;
      occurredOn: string;
    }) => {
      const next = await storage.recordLinkedTransaction(snapshot, input);
      setSnapshot(next);
      showToast("Đã ghi nhận giao dịch và cập nhật sổ nợ/cho mượn.");
    },
    [showToast, snapshot, storage]
  );

  const resetCommitmentStatus = useCallback(
    async (commitmentId: string) => {
      const next = await storage.resetCommitmentMonthStatus(snapshot, commitmentId);
      setSnapshot(next);
      showToast("Đã đặt lại trạng thái chưa đóng trong tháng.");
    },
    [showToast, snapshot, storage]
  );

  const updateCloudSettings = useCallback(
    async (patch: Partial<AppCloudSettings>) => {
      const next = await storage.saveCloudSettings(patch);
      setCloudSettings(next);
      showToast("Đã lưu cấu hình đồng bộ Cloud.");
    },
    [showToast, storage]
  );

  const syncNowWithTurso = useCallback(
    async (overrides?: {
      syncApiUrl?: string;
      syncPasskey?: string;
      syncUserId?: string;
      silent?: boolean;
    }): Promise<SyncResponsePayload> => {
      if (isSyncingRef.current) {
        return { ok: false, message: "Đang đồng bộ dữ liệu..." };
      }
      isSyncingRef.current = true;
      setIsSyncing(true);
      try {
        const effectiveUrl =
          overrides?.syncApiUrl !== undefined
            ? overrides.syncApiUrl.trim().replace(/\/+$/, "")
            : cloudSettings.syncApiUrl;
        const effectivePasskey =
          overrides?.syncPasskey !== undefined
            ? overrides.syncPasskey.trim()
            : cloudSettings.syncPasskey || "";
        const effectiveUserId =
          overrides?.syncUserId !== undefined
            ? overrides.syncUserId.trim() || "owner_default"
            : cloudSettings.syncUserId || user?.id || "owner_default";

        if (
          overrides?.syncApiUrl !== undefined ||
          overrides?.syncPasskey !== undefined ||
          overrides?.syncUserId !== undefined
        ) {
          const saved = await storage.saveCloudSettings({
            syncApiUrl: effectiveUrl,
            syncPasskey: effectivePasskey,
            syncUserId: effectiveUserId,
          });
          setCloudSettings(saved);
        }

        const client = new CloudSyncClient({
          baseUrl: effectiveUrl,
          adapter,
        });
        const prevTxCount = snapshot.transactions.filter((t) => !t.deletedAt).length;
        const res = await client.syncBidirectional(
          null,
          snapshot,
          cloudSettings.lastSyncedAt,
          {
            syncPasskey: effectivePasskey,
            zaloUserId: effectiveUserId,
          }
        );

        if (res.ok && res.snapshot) {
          const merged = mergeSnapshotsLww(snapshot, res.snapshot);
          await storage.saveSnapshot(merged);
          setSnapshot(merged);
          lastAutoSyncMsRef.current = Date.now();

          const nextCloud = await storage.saveCloudSettings({
            lastSyncedAt: res.syncedAt || new Date().toISOString(),
          });
          setCloudSettings(nextCloud);

          const nextTxCount = merged.transactions.filter((t) => !t.deletedAt).length;
          if (overrides?.silent) {
            if (nextTxCount > prevTxCount) {
              showToast(`Đã tự động cập nhật ${nextTxCount - prevTxCount} giao dịch mới từ Cloud.`);
            }
          } else {
            showToast(res.message);
          }
        } else if (!overrides?.silent) {
          showToast(res.message);
        }

        return res;
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [
      adapter,
      cloudSettings.lastSyncedAt,
      cloudSettings.syncApiUrl,
      cloudSettings.syncPasskey,
      showToast,
      snapshot,
      storage,
      user?.id,
    ]
  );

  // Tự động đồng bộ ngầm 1 lần ngay sau khi mở app nếu người dùng đã cấu hình Sync Passkey
  useEffect(() => {
    if (isLoading || autoSyncedOnBootRef.current) return;
    if (!cloudSettings.syncApiUrl.trim() || !(cloudSettings.syncPasskey || "").trim()) {
      return;
    }
    autoSyncedOnBootRef.current = true;
    void syncNowWithTurso({ silent: true });
  }, [cloudSettings.syncApiUrl, cloudSettings.syncPasskey, isLoading, syncNowWithTurso]);

  // Tự động kéo dữ liệu mới (ví dụ giao dịch từ MacroDroid) khi người dùng quay lại cửa sổ Mini App
  useEffect(() => {
    if (!cloudSettings.syncApiUrl.trim() || !(cloudSettings.syncPasskey || "").trim()) {
      return;
    }
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastAutoSyncMsRef.current < 15_000) return;
      void syncNowWithTurso({ silent: true });
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [cloudSettings.syncApiUrl, cloudSettings.syncPasskey, syncNowWithTurso]);

  const importBackupSnapshot = useCallback(
    async (incoming: LedgerSnapshot) => {
      const merged = mergeSnapshotsLww(snapshot, incoming);
      await storage.saveSnapshot(merged);
      setSnapshot(merged);
      showToast("Đã nhập và hợp nhất dữ liệu sao lưu thành công.");
    },
    [showToast, snapshot, storage]
  );

  const value = useMemo<LedgerContextValue>(
    () => ({
      user,
      isNativeZalo,
      snapshot,
      selectedMonth,
      setSelectedMonth,
      stepMonth,
      walletBalances,
      monthlyCashflow,
      netWorth,
      budgetStatus,
      commitmentDueItems,
      cloudSettings,
      isLoading,
      isSyncing,
      toastMessage,
      composerOpen,
      editingTransaction,
      openComposer,
      closeComposer,
      showToast,
      dismissToast,
      requestZaloAuthorize,
      saveTransaction,
      deleteTransaction,
      saveWallet,
      adjustWalletBalance,
      deleteWallet,
      addCategory,
      saveCategory,
      deleteCategory,
      toggleArchiveCategory,
      updateMonthlyBudget,
      saveCommitment,
      deleteCommitment,
      payCommitment,
      recordLinkedTransaction,
      resetCommitmentStatus,
      updateCloudSettings,
      syncNowWithTurso,
      importBackupSnapshot,
    }),
    [
      user,
      isNativeZalo,
      snapshot,
      selectedMonth,
      stepMonth,
      walletBalances,
      monthlyCashflow,
      netWorth,
      budgetStatus,
      commitmentDueItems,
      cloudSettings,
      isLoading,
      isSyncing,
      toastMessage,
      composerOpen,
      editingTransaction,
      openComposer,
      closeComposer,
      showToast,
      dismissToast,
      requestZaloAuthorize,
      saveTransaction,
      deleteTransaction,
      saveWallet,
      adjustWalletBalance,
      deleteWallet,
      addCategory,
      saveCategory,
      deleteCategory,
      toggleArchiveCategory,
      updateMonthlyBudget,
      saveCommitment,
      deleteCommitment,
      payCommitment,
      recordLinkedTransaction,
      resetCommitmentStatus,
      updateCloudSettings,
      syncNowWithTurso,
      importBackupSnapshot,
    ]
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
};

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error("useLedger phải được gọi bên trong LedgerProvider.");
  }
  return ctx;
}

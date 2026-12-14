import React, { useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type {
  CommitmentKind,
  RecurringCommitment,
  WalletAccount,
  WalletKind,
} from "../../shared/ledger.types";
import { CategoryIcon } from "../components/common/CategoryIcon";
import { TransactionDrilldownModal } from "../components/transactions/TransactionDrilldownModal";
import { filterTransactionsForWallet } from "../services/ledger-storage.service";
import { useLedger } from "../state/ledger-context";
import { formatVnd, toLocalDateKey } from "../utils/currency";

const WALLET_ICON_OPTIONS = [
  "landmark",
  "banknote",
  "wallet",
  "credit-card",
  "piggy-bank",
  "shield",
  "gift",
  "briefcase",
];

const WALLET_COLOR_OPTIONS = [
  "#059669",
  "#0284C7",
  "#7C3AED",
  "#DB2777",
  "#EA580C",
  "#DC2626",
  "#0D9488",
  "#475569",
];

const WALLET_GROUPS: Array<{ kind: WalletKind; title: string }> = [
  { kind: "cash", title: "Tiền mặt" },
  { kind: "bank_ewallet", title: "Ngân hàng & Ví điện tử" },
  { kind: "credit", title: "Ví trả sau (Gộp theo nền tảng)" },
];

const KIND_LABELS: Record<CommitmentKind, string> = {
  installment: "Trả góp có kỳ hạn",
  personal_debt: "Nợ đơn thuần",
  lending: "Cho mượn (Phải thu)",
  revolving_credit: "Trả sau theo sao kê",
  fixed_expense: "Chi phí cố định tháng",
};

/**
 * Màn hình Ví & Tài sản ròng:
 * - Tách bạch Tài sản có, Nợ phải trả (PayLater/Thẻ tín dụng) và Tài sản ròng.
 * - Quản lý Cam kết định kỳ & Trả góp (Góp xe theo kỳ, Shopee PayLater, Phí cố định tháng) kèm nút Thanh toán 1 chạm.
 * - Hỗ trợ thêm ví mới, ghim ví mặc định và bật/tắt cờ "Không tính vào tổng tài sản".
 */
export const WalletsPage: React.FC = () => {
  const {
    snapshot,
    walletBalances,
    netWorth,
    commitmentDueItems,
    openComposer,
    saveTransaction,
    saveWallet,
    deleteWallet,
    saveCommitment,
    deleteCommitment,
    payCommitment,
    resetCommitmentStatus,
    showToast,
  } = useLedger();

  // Trạng thái biểu mẫu thêm ví
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<WalletKind>("bank_ewallet");
  const [initialBalance, setInitialBalance] = useState("0");
  const [excludeFromTotal, setExcludeFromTotal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Trạng thái hộp thoại chỉnh sửa / xóa / điều chỉnh số dư ví
  const [editingWallet, setEditingWallet] = useState<WalletAccount | null>(null);
  const [editWalletName, setEditWalletName] = useState("");
  const [editWalletKind, setEditWalletKind] = useState<WalletKind>("bank_ewallet");
  const [editWalletIcon, setEditWalletIcon] = useState("landmark");
  const [editWalletColor, setEditWalletColor] = useState("#059669");
  const [editWalletDefault, setEditWalletDefault] = useState(false);
  const [editWalletExclude, setEditWalletExclude] = useState(false);
  const [adjustBalanceInput, setAdjustBalanceInput] = useState("");
  const [adjustNoteInput, setAdjustNoteInput] = useState("");
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [confirmDeleteWallet, setConfirmDeleteWallet] = useState(false);

  // Trạng thái hộp thoại xem chi tiết giao dịch của một ví
  const [drilldownWallet, setDrilldownWallet] = useState<WalletAccount | null>(null);

  // Trạng thái biểu mẫu thêm / sửa khoản cam kết định kỳ
  const [showCommitmentForm, setShowCommitmentForm] = useState(false);
  const [editingCommitmentId, setEditingCommitmentId] = useState<string | undefined>(
    undefined
  );
  const [cmtTitle, setCmtTitle] = useState("");
  const [cmtKind, setCmtKind] = useState<CommitmentKind>("fixed_expense");
  const [cmtAmount, setCmtAmount] = useState("");
  const [cmtDueDay, setCmtDueDay] = useState("10");
  const [cmtSourceId, setCmtSourceId] = useState("");
  const [cmtTargetId, setCmtTargetId] = useState("");
  const [cmtCategoryId, setCmtCategoryId] = useState("");
  const [cmtTotalTerms, setCmtTotalTerms] = useState("12");
  const [cmtPaidTerms, setCmtPaidTerms] = useState("0");
  const [cmtAutoCreateWallet, setCmtAutoCreateWallet] = useState(true);
  const [cmtDisburseFromSource, setCmtDisburseFromSource] = useState(false);
  const [cmtNote, setCmtNote] = useState("");
  const [cmtError, setCmtError] = useState<string | null>(null);

  // Tab phân loại gọn trong mục Cam kết / Nợ / Cho mượn & trạng thái đóng/mở lịch sử từng khoản
  const [trackingTab, setTrackingTab] = useState<"recurring" | "debt" | "lending">(
    "recurring"
  );
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Set<string>>(
    () => new Set()
  );

  // Trạng thái trả nợ nhanh trực tiếp trên thẻ Ví trả sau
  const [payLaterWalletId, setPayLaterWalletId] = useState<string | null>(null);
  const [payLaterAmount, setPayLaterAmount] = useState("");
  const [payLaterSourceId, setPayLaterSourceId] = useState("");

  // Trạng thái trả/thu số tiền tùy chỉnh kèm ghi chú cho 1 khoản
  const [customPayId, setCustomPayId] = useState<string | null>(null);
  const [customPayAmount, setCustomPayAmount] = useState("");
  const [customPayNote, setCustomPayNote] = useState("");

  const activeWallets = useMemo(
    () => snapshot.wallets.filter((w) => !w.deletedAt && !w.isArchived),
    [snapshot.wallets]
  );
  const expenseCategories = useMemo(
    () =>
      snapshot.categories.filter(
        (c) => !c.deletedAt && !c.isArchived && c.type === "expense"
      ),
    [snapshot.categories]
  );
  const walletMap = useMemo(
    () => new Map(activeWallets.map((w) => [w.id, w])),
    [activeWallets]
  );

  const defaultSourceWalletId = useMemo(
    () => activeWallets.find((w) => w.isDefault)?.id ?? activeWallets[0]?.id ?? "",
    [activeWallets]
  );
  const defaultCreditWalletId = useMemo(
    () =>
      activeWallets.find((w) => w.kind === "credit")?.id ??
      activeWallets.find((w) => w.id !== defaultSourceWalletId)?.id ??
      "",
    [activeWallets, defaultSourceWalletId]
  );

  const trackedCommitmentWalletIds = useMemo(
    () =>
      new Set(
        (snapshot.commitments ?? [])
          .filter(
            (c) =>
              !c.deletedAt &&
              c.isActive &&
              (c.kind === "installment" ||
                c.kind === "personal_debt" ||
                c.kind === "lending") &&
              Boolean(c.targetAccountId)
          )
          .map((c) => c.targetAccountId as string)
      ),
    [snapshot.commitments]
  );

  const unpaidMonthlyTotal = useMemo(
    () =>
      commitmentDueItems
        .filter(
          (item) =>
            (item.commitment.kind === "installment" ||
              item.commitment.kind === "revolving_credit" ||
              item.commitment.kind === "fixed_expense") &&
            !item.isPaidForMonth &&
            item.amountDue > 0
        )
        .reduce((sum, item) => sum + item.amountDue, 0),
    [commitmentDueItems]
  );

  const openNewCommitmentForm = () => {
    setEditingCommitmentId(undefined);
    setCmtTitle("");
    setCmtKind("fixed_expense");
    setCmtAmount("");
    setCmtDueDay("10");
    setCmtSourceId(defaultSourceWalletId);
    setCmtTargetId(defaultCreditWalletId);
    setCmtCategoryId(expenseCategories[0]?.id ?? "");
    setCmtTotalTerms("12");
    setCmtPaidTerms("0");
    setCmtAutoCreateWallet(true);
    setCmtDisburseFromSource(false);
    setCmtNote("");
    setCmtError(null);
    setShowCommitmentForm(true);
  };

  const openEditCommitmentForm = (c: RecurringCommitment) => {
    setEditingCommitmentId(c.id);
    setCmtTitle(c.title);
    setCmtKind(c.kind);
    setCmtAmount(c.amount > 0 ? String(c.amount) : "");
    setCmtDueDay(String(c.dueDay));
    setCmtSourceId(c.sourceAccountId || defaultSourceWalletId);
    setCmtTargetId(c.targetAccountId || defaultCreditWalletId);
    setCmtCategoryId(c.categoryId || expenseCategories[0]?.id || "");
    setCmtTotalTerms(String(c.totalTerms ?? 12));
    setCmtPaidTerms(String(c.paidTerms ?? 0));
    setCmtAutoCreateWallet(false);
    setCmtDisburseFromSource(false);
    setCmtNote(c.note || "");
    setCmtError(null);
    setShowCommitmentForm(true);
  };

  const handleSaveCommitment = async (event: React.FormEvent) => {
    event.preventDefault();
    setCmtError(null);
    const parsedAmount = Number(cmtAmount.replace(/[^\d]/g, "")) || 0;
    const parsedDueDay = Number(cmtDueDay.replace(/[^\d]/g, "")) || 1;
    const parsedTotalTerms = Number(cmtTotalTerms.replace(/[^\d]/g, "")) || 0;
    const parsedPaidTerms = Number(cmtPaidTerms.replace(/[^\d]/g, "")) || 0;

    try {
      await saveCommitment({
        id: editingCommitmentId,
        title: cmtTitle,
        kind: cmtKind,
        amount: cmtKind === "revolving_credit" ? 0 : parsedAmount,
        dueDay: parsedDueDay,
        sourceAccountId: cmtSourceId || defaultSourceWalletId,
        targetAccountId:
          cmtKind === "fixed_expense" ||
          ((cmtKind === "personal_debt" ||
            cmtKind === "lending" ||
            (cmtKind === "installment" && cmtAutoCreateWallet)) &&
            !editingCommitmentId)
            ? undefined
            : cmtTargetId || defaultCreditWalletId,
        autoCreateDebtWallet:
          cmtKind === "installment" && !editingCommitmentId
            ? cmtAutoCreateWallet
            : false,
        disburseFromSource:
          (cmtKind === "lending" || cmtKind === "personal_debt") &&
          !editingCommitmentId
            ? cmtDisburseFromSource
            : false,
        categoryId:
          cmtKind === "fixed_expense"
            ? cmtCategoryId || expenseCategories[0]?.id
            : undefined,
        totalTerms: cmtKind === "installment" ? parsedTotalTerms : undefined,
        paidTerms: cmtKind === "installment" ? parsedPaidTerms : undefined,
        note: cmtNote.trim() || undefined,
      });
      setShowCommitmentForm(false);
      setEditingCommitmentId(undefined);
    } catch (err) {
      setCmtError(
        err instanceof Error ? err.message : "Không thể lưu khoản định kỳ."
      );
    }
  };

  const handlePayCommitment = async (commitmentId: string) => {
    try {
      await payCommitment({ commitmentId });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không thể thực hiện thanh toán."
      );
    }
  };

  const handleCustomPaySubmit = async (
    event: React.FormEvent,
    commitmentId: string
  ) => {
    event.preventDefault();
    const numeric = Number(customPayAmount.replace(/[^\d]/g, "")) || 0;
    if (numeric <= 0) {
      showToast("Vui lòng nhập số tiền chuyển khoản hợp lệ.");
      return;
    }
    try {
      await payCommitment({
        commitmentId,
        customAmount: numeric,
        note: customPayNote.trim() || undefined,
      });
      setCustomPayId(null);
      setCustomPayAmount("");
      setCustomPayNote("");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không thể thực hiện thanh toán."
      );
    }
  };

  const handleAddWallet = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const num = Number(initialBalance.replace(/[^\d-]/g, "")) || 0;
    try {
      await saveWallet({
        name,
        kind,
        initialBalance: kind === "credit" && num > 0 ? -num : num,
        icon:
          kind === "cash"
            ? "banknote"
            : kind === "credit"
              ? "credit-card"
              : "landmark",
        color:
          kind === "cash"
            ? "#059669"
            : kind === "credit"
              ? "#EA580C"
              : "#0284C7",
        isDefault: false,
        excludeFromTotal,
      });
      setName("");
      setInitialBalance("0");
      setExcludeFromTotal(false);
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể thêm ví.");
    }
  };

  const openEditWalletModal = (wallet: WalletAccount) => {
    const current = walletBalances[wallet.id] ?? wallet.initialBalance;
    setEditingWallet(wallet);
    setEditWalletName(wallet.name);
    setEditWalletKind(wallet.kind);
    setEditWalletIcon(wallet.icon || "landmark");
    setEditWalletColor(wallet.color || "#059669");
    setEditWalletDefault(wallet.isDefault);
    setEditWalletExclude(wallet.excludeFromTotal);
    setAdjustBalanceInput(String(Math.round(current)));
    setAdjustNoteInput("");
    setAdjustError(null);
    setConfirmDeleteWallet(false);
  };

  const handlePayLaterQuickSubmit = async (
    event: React.FormEvent,
    targetWallet: WalletAccount
  ) => {
    event.preventDefault();
    const numeric = Number(payLaterAmount.replace(/[^\d]/g, "")) || 0;
    const srcId = payLaterSourceId || defaultSourceWalletId;
    if (numeric <= 0) {
      showToast("Vui lòng nhập số tiền trả nợ hợp lệ.");
      return;
    }
    if (!srcId || srcId === targetWallet.id) {
      showToast("Vui lòng chọn ví nguồn thanh toán khác ví trả sau.");
      return;
    }
    try {
      await saveTransaction({
        type: "transfer",
        amount: numeric,
        accountId: srcId,
        toAccountId: targetWallet.id,
        note: `Trả nợ ${targetWallet.name}`,
        occurredOn: toLocalDateKey(),
      });
      setPayLaterWalletId(null);
      setPayLaterAmount("");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể thực hiện trả nợ.");
    }
  };

  const handleSaveEditedWallet = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingWallet) return;
    setAdjustError(null);

    const trimmed = adjustBalanceInput.trim().replace(/[^\d-]/g, "");
    if (!trimmed || trimmed === "-") {
      setAdjustError("Vui lòng nhập số dư thực tế hợp lệ.");
      return;
    }

    const targetBalance = Number(trimmed);
    if (!Number.isFinite(targetBalance)) {
      setAdjustError("Số dư thực tế không hợp lệ.");
      return;
    }

    try {
      await saveWallet({
        id: editingWallet.id,
        name: editWalletName,
        kind: editWalletKind,
        initialBalance: editingWallet.initialBalance,
        icon: editWalletIcon,
        color: editWalletColor,
        isDefault: editWalletDefault,
        excludeFromTotal: editWalletExclude,
        adjustTargetBalance: targetBalance,
        adjustNote: adjustNoteInput.trim() || undefined,
      });
      setEditingWallet(null);
    } catch (err) {
      setAdjustError(
        err instanceof Error ? err.message : "Không thể cập nhật ví."
      );
    }
  };

  const handleDeleteEditedWallet = async () => {
    if (!editingWallet) return;
    if (!confirmDeleteWallet) {
      setConfirmDeleteWallet(true);
      return;
    }
    try {
      await deleteWallet(editingWallet.id);
      setEditingWallet(null);
    } catch (err) {
      setAdjustError(
        err instanceof Error ? err.message : "Không thể xóa ví."
      );
    }
  };

  const drilldownTransactions = useMemo(
    () =>
      drilldownWallet
        ? filterTransactionsForWallet(snapshot.transactions, drilldownWallet.id)
        : [],
    [drilldownWallet, snapshot.transactions]
  );

  const drilldownSummaryCards = useMemo(() => {
    if (!drilldownWallet) return [];
    let totalIn = 0;
    let totalOut = 0;
    for (const tx of drilldownTransactions) {
      const amt = Math.round(tx.amount);
      const fee = Math.round(tx.fee || 0);
      if (tx.type === "income") {
        totalIn += amt;
      } else if (tx.type === "expense") {
        totalOut += amt;
      } else if (tx.type === "transfer") {
        if (tx.toAccountId === drilldownWallet.id) totalIn += amt;
        if (tx.accountId === drilldownWallet.id) totalOut += amt + fee;
      }
    }
    const current = walletBalances[drilldownWallet.id] ?? drilldownWallet.initialBalance;
    return [
      { label: "Tổng vào", value: `+${formatVnd(totalIn)}`, tone: "positive" as const },
      { label: "Tổng ra", value: `-${formatVnd(totalOut)}`, tone: "negative" as const },
      {
        label: "Số dư hiện tại",
        value: formatVnd(current),
        tone: current < 0 ? ("negative" as const) : ("neutral" as const),
      },
    ];
  }, [drilldownTransactions, drilldownWallet, walletBalances]);

  const handleTogglePinDefault = async (wallet: WalletAccount) => {
    await saveWallet({
      id: wallet.id,
      name: wallet.name,
      kind: wallet.kind,
      initialBalance: wallet.initialBalance,
      icon: wallet.icon,
      color: wallet.color,
      isDefault: true,
      excludeFromTotal: wallet.excludeFromTotal,
    });
  };

  const handleToggleExclude = async (wallet: WalletAccount) => {
    await saveWallet({
      id: wallet.id,
      name: wallet.name,
      kind: wallet.kind,
      initialBalance: wallet.initialBalance,
      icon: wallet.icon,
      color: wallet.color,
      isDefault: wallet.isDefault,
      excludeFromTotal: !wallet.excludeFromTotal,
    });
  };

  return (
    <div className="space-y-4">
      {/* Thẻ Tài sản ròng minh bạch */}
      <section className="rounded-2xl bg-slate-900 text-white p-4 space-y-3">
        <div>
          <p className="text-[12px] text-slate-300">Tài sản ròng cá nhân</p>
          <p className="mt-0.5 text-[24px] font-bold tabular-money">
            {formatVnd(netWorth.netWorth)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[11px] text-slate-300">Tài sản có</p>
            <p className="mt-0.5 text-[15px] font-bold text-emerald-400 tabular-money">
              {formatVnd(netWorth.totalAssets)}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[11px] text-slate-300">Nợ phải trả</p>
            <p className="mt-0.5 text-[15px] font-bold text-rose-400 tabular-money">
              {formatVnd(netWorth.totalLiabilities)}
            </p>
          </div>
        </div>

        {netWorth.excludedTotal !== 0 && (
          <p className="text-[11px] text-slate-400 tabular-money">
            Quỹ ngoài tổng (đang ẩn khỏi tài sản ròng): {formatVnd(netWorth.excludedTotal)}
          </p>
        )}
      </section>

      {/* Phân hệ Cam kết định kỳ & Trả góp */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-bold text-slate-900 flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-[#059669]" />
              Cam kết định kỳ & Trả góp ({commitmentDueItems.length})
            </h2>
            {unpaidMonthlyTotal > 0 && (
              <p className="text-[11px] text-slate-500 tabular-money">
                Còn cần đóng trong tháng:{" "}
                <strong className="text-rose-600">{formatVnd(unpaidMonthlyTotal)}</strong>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              showCommitmentForm
                ? setShowCommitmentForm(false)
                : openNewCommitmentForm()
            }
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm khoản
          </button>
        </div>

        {showCommitmentForm && (
          <form
            onSubmit={handleSaveCommitment}
            className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
          >
            <p className="text-[13px] font-bold text-slate-900">
              {editingCommitmentId ? "Chỉnh sửa khoản định kỳ" : "Thêm khoản định kỳ / Trả góp"}
            </p>

            <input
              type="text"
              aria-label="Tên khoản định kỳ"
              value={cmtTitle}
              onChange={(e) => setCmtTitle(e.target.value)}
              placeholder="Tên khoản (vd: Góp xe, Tiền Sim, YouTube Premium...)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <select
                aria-label="Phân loại khoản định kỳ"
                value={cmtKind}
                onChange={(e) => setCmtKind(e.target.value as CommitmentKind)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[12px]"
              >
                <option value="fixed_expense">Chi phí cố định tháng</option>
                <option value="installment">Trả góp có kỳ hạn</option>
                <option value="personal_debt">Nợ đơn thuần (vay, mượn)</option>
                <option value="lending">Cho mượn (phải thu)</option>
                <option value="revolving_credit">Trả sau (PayLater)</option>
              </select>

              <input
                type="number"
                min={1}
                max={31}
                aria-label="Ngày đến hạn hàng tháng"
                value={cmtDueDay}
                onChange={(e) => setCmtDueDay(e.target.value)}
                placeholder="Ngày hạn (1-31)"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] tabular-money"
              />
            </div>

            {cmtKind !== "revolving_credit" && (
              <input
                type="text"
                inputMode="numeric"
                aria-label="Số tiền định kỳ (VND)"
                value={cmtAmount}
                onChange={(e) => setCmtAmount(e.target.value)}
                placeholder={
                  cmtKind === "personal_debt"
                    ? "Tổng số tiền nợ (vd: 5000000)"
                    : cmtKind === "lending"
                      ? "Tổng số tiền cho mượn (vd: 3000000)"
                      : "Số tiền mỗi tháng (vd: 972000 hoặc 75000)"
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] tabular-money"
              />
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">
                  {cmtKind === "lending" ? "Ví nhận tiền trả" : "Ví trích tiền"}
                </label>
                <select
                  aria-label="Ví trích tiền"
                  value={cmtSourceId}
                  onChange={(e) => setCmtSourceId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[12px]"
                >
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              {cmtKind === "fixed_expense" ? (
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500">
                    Danh mục chi
                  </label>
                  <select
                    aria-label="Danh mục khoản định kỳ"
                    value={cmtCategoryId}
                    onChange={(e) => setCmtCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[12px]"
                  >
                    {expenseCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : cmtKind === "personal_debt" || cmtKind === "lending" ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-2 flex items-center text-[11px] text-slate-600">
                  {cmtKind === "personal_debt"
                    ? "Tự tạo sổ theo dõi dư nợ riêng cho khoản này"
                    : "Tự tạo sổ theo dõi khoản phải thu riêng"}
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500">
                    Ví nợ / PayLater
                  </label>
                  <select
                    aria-label="Ví nợ đích"
                    value={cmtTargetId}
                    onChange={(e) => setCmtTargetId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[12px]"
                  >
                    {activeWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {(cmtKind === "lending" || cmtKind === "personal_debt") &&
              !editingCommitmentId && (
                <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cmtDisburseFromSource}
                    onChange={(e) => setCmtDisburseFromSource(e.target.checked)}
                    className="rounded border-slate-300 text-[#059669] focus:ring-[#059669]"
                  />
                  {cmtKind === "lending"
                    ? "Trích tiền ngay từ ví nhận (ghi nhận chuyển tiền cho mượn)"
                    : "Nhận tiền vay ngay vào ví đã chọn"}
                </label>
              )}

            <input
              type="text"
              aria-label="Chủ nợ, người mượn hoặc ghi chú"
              value={cmtNote}
              onChange={(e) => setCmtNote(e.target.value)}
              placeholder={
                cmtKind === "personal_debt"
                  ? "Chủ nợ / Ghi chú (vd: Anh Nam · Vay đóng học)"
                  : cmtKind === "lending"
                    ? "Người mượn / Ghi chú (vd: Bạn Hùng · Mượn sửa xe)"
                    : "Ghi chú thêm (tùy chọn)"
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12px]"
            />

            {cmtKind === "installment" && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-500">
                      Số kỳ đã trả
                    </label>
                    <input
                      type="number"
                      min={0}
                      aria-label="Số kỳ đã trả"
                      value={cmtPaidTerms}
                      onChange={(e) => setCmtPaidTerms(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] tabular-money"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-500">
                      Tổng số kỳ
                    </label>
                    <input
                      type="number"
                      min={1}
                      aria-label="Tổng số kỳ"
                      value={cmtTotalTerms}
                      onChange={(e) => setCmtTotalTerms(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] tabular-money"
                    />
                  </div>
                </div>
                {!editingCommitmentId && (
                  <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cmtAutoCreateWallet}
                      onChange={(e) => setCmtAutoCreateWallet(e.target.checked)}
                      className="rounded border-slate-300 text-[#059669] focus:ring-[#059669]"
                    />
                    Tự tạo ví nợ riêng với dư nợ còn lại cho khoản này
                  </label>
                )}
              </div>
            )}

            {cmtError && <p className="text-[12px] text-rose-600">{cmtError}</p>}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCommitmentForm(false)}
                className="flex-1 rounded-xl border border-slate-200 py-2 text-[12px] font-semibold text-slate-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-[#059669] py-2 text-[12px] font-semibold text-white cursor-pointer"
              >
                Lưu khoản định kỳ
              </button>
            </div>
          </form>
        )}

        {/* Segmented Pill 3 tab: Định kỳ & Trả góp | Nợ phải trả | Cho mượn */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">
          {(
            [
              {
                key: "recurring" as const,
                label: "Định kỳ & Góp",
                count: commitmentDueItems.filter(
                  (i) =>
                    i.commitment.kind === "fixed_expense" ||
                    i.commitment.kind === "installment" ||
                    i.commitment.kind === "revolving_credit"
                ).length,
              },
              {
                key: "debt" as const,
                label: "Nợ phải trả",
                count: commitmentDueItems.filter(
                  (i) => i.commitment.kind === "personal_debt"
                ).length,
              },
              {
                key: "lending" as const,
                label: "Cho mượn",
                count: commitmentDueItems.filter(
                  (i) => i.commitment.kind === "lending"
                ).length,
              },
            ]
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setTrackingTab(tab.key)}
              className={`rounded-xl py-1.5 px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                trackingTab === tab.key
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        {(() => {
          const filteredItems = commitmentDueItems.filter((item) => {
            if (trackingTab === "debt") {
              return item.commitment.kind === "personal_debt";
            }
            if (trackingTab === "lending") {
              return item.commitment.kind === "lending";
            }
            return (
              item.commitment.kind === "fixed_expense" ||
              item.commitment.kind === "installment" ||
              item.commitment.kind === "revolving_credit"
            );
          });

          if (filteredItems.length === 0) {
            return (
              <div className="rounded-2xl bg-white border border-dashed border-slate-300 px-4 py-4 text-center text-[12px] text-slate-500">
                {trackingTab === "debt"
                  ? "Chưa có khoản nợ phải trả nào. Bấm Thêm khoản hoặc nút + để ghi nhận."
                  : trackingTab === "lending"
                    ? "Chưa có khoản cho mượn nào. Bấm Thêm khoản hoặc nút + để ghi nhận."
                    : "Chưa có khoản trả góp hoặc phí cố định nào. Bấm Thêm khoản để theo dõi kỳ hạn."}
              </div>
            );
          }

          return (
          <div className="space-y-2">
            {filteredItems.map((item) => {
              const { commitment } = item;
              const srcName = walletMap.get(commitment.sourceAccountId)?.name || "Ví";
              const targetName = commitment.targetAccountId
                ? walletMap.get(commitment.targetAccountId)?.name || "Nợ"
                : "";

              const badgeStyle =
                item.urgency === "overdue"
                  ? "bg-rose-50 text-rose-700"
                  : item.urgency === "due_soon"
                    ? "bg-amber-50 text-amber-700"
                    : item.urgency === "paid"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-600";

              const badgeLabel =
                item.isCompletedAllTerms
                  ? commitment.kind === "installment" && commitment.totalTerms
                    ? `Hoàn tất ${commitment.totalTerms}/${commitment.totalTerms} kỳ`
                    : "Hoàn thành"
                  : item.urgency === "paid"
                    ? "Đã đóng tháng này"
                    : item.urgency === "no_balance"
                      ? "Không có dư nợ"
                      : commitment.kind === "personal_debt"
                        ? "Đang nợ"
                        : commitment.kind === "lending"
                          ? "Chờ thu hồi"
                          : item.urgency === "overdue"
                            ? `Quá hạn ${Math.abs(item.daysUntilDue)} ngày`
                            : item.daysUntilDue === 0
                              ? "Đến hạn hôm nay"
                              : item.urgency === "due_soon"
                                ? `Còn ${item.daysUntilDue} ngày`
                                : `Hạn ngày ${String(item.effectiveDueDay).padStart(2, "0")}`;

              const payButtonLabel =
                commitment.kind === "installment"
                  ? `Đóng kỳ ${(commitment.paidTerms ?? 0) + 1}`
                  : commitment.kind === "personal_debt"
                    ? "Trả hết"
                    : commitment.kind === "lending"
                      ? "Đã thu hết"
                      : commitment.kind === "revolving_credit"
                        ? "Tất toán ngay"
                        : "Đánh dấu đã đóng";

              const progressPct =
                commitment.kind === "installment" &&
                commitment.totalTerms &&
                commitment.totalTerms > 0
                  ? Math.min(
                      100,
                      Math.round(
                        ((commitment.paidTerms ?? 0) / commitment.totalTerms) * 100
                      )
                    )
                  : (commitment.kind === "personal_debt" ||
                        commitment.kind === "lending") &&
                      item.totalAmount &&
                      item.totalAmount > 0
                    ? Math.min(
                        100,
                        Math.round(
                          ((item.paidAmount ?? 0) / item.totalAmount) * 100
                        )
                      )
                    : null;

              return (
                <article
                  key={commitment.id}
                  className="rounded-2xl bg-white border border-slate-200/80 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const targetW = commitment.targetAccountId
                          ? walletMap.get(commitment.targetAccountId)
                          : undefined;
                        if (targetW) setDrilldownWallet(targetW);
                      }}
                      className={`min-w-0 text-left ${
                        commitment.targetAccountId ? "cursor-pointer" : "cursor-default"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-[14px] font-bold text-slate-900 truncate">
                          {commitment.title}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                        >
                          {badgeLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {KIND_LABELS[commitment.kind]} ·{" "}
                        {commitment.kind === "fixed_expense"
                          ? `Trích từ ${srcName}`
                          : commitment.kind === "lending"
                            ? `${targetName} → ${srcName}`
                            : `${srcName} → ${targetName}`}
                        {commitment.kind !== "personal_debt" &&
                          commitment.kind !== "lending" &&
                          ` · Hạn ngày ${String(item.effectiveDueDay).padStart(2, "0")}`}
                      </p>
                      {commitment.note && (
                        <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                          {commitment.note}
                        </p>
                      )}
                    </button>

                    <div className="text-right shrink-0">
                      <p className="text-[14px] font-bold text-slate-900 tabular-money">
                        {formatVnd(item.amountDue)}
                      </p>
                    </div>
                  </div>

                  {progressPct !== null && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-money">
                        {commitment.kind === "installment" ? (
                          <>
                            <span>
                              Đã trả {commitment.paidTerms ?? 0}/{commitment.totalTerms} kỳ
                            </span>
                            {item.remainingTerms !== undefined &&
                              item.remainingPrincipal !== undefined && (
                                <span>
                                  Còn {item.remainingTerms} kỳ ({formatVnd(item.remainingPrincipal)})
                                </span>
                              )}
                          </>
                        ) : commitment.kind === "personal_debt" ? (
                          <>
                            <span>
                              Đã trả {formatVnd(item.paidAmount ?? 0)} /{" "}
                              {formatVnd(item.totalAmount ?? 0)}
                            </span>
                            <span>Còn nợ {formatVnd(item.remainingPrincipal ?? 0)}</span>
                          </>
                        ) : (
                          <>
                            <span>
                              Đã thu {formatVnd(item.paidAmount ?? 0)} /{" "}
                              {formatVnd(item.totalAmount ?? 0)}
                            </span>
                            <span>Còn lại {formatVnd(item.remainingPrincipal ?? 0)}</span>
                          </>
                        )}
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#059669] transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditCommitmentForm(commitment)}
                        aria-label={`Sửa khoản định kỳ ${commitment.title}`}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteCommitment(commitment.id)}
                        aria-label={`Xóa khoản định kỳ ${commitment.title}`}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      {commitment.kind !== "fixed_expense" && !item.isCompletedAllTerms && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomPayId((prev) =>
                              prev === commitment.id ? null : commitment.id
                            );
                            setCustomPayAmount(
                              item.amountDue > 0 ? String(item.amountDue) : ""
                            );
                            setCustomPayNote("");
                          }}
                          className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {commitment.kind === "lending"
                            ? "Nhận trả 1 phần"
                            : commitment.kind === "personal_debt"
                              ? "Trả 1 phần"
                              : "Trả số khác"}
                        </button>
                      )}

                      {!item.isPaidForMonth && item.amountDue > 0 ? (
                        <button
                          type="button"
                          onClick={() => void handlePayCommitment(commitment.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {payButtonLabel}
                        </button>
                      ) : item.isPaidForMonth &&
                        !item.isCompletedAllTerms &&
                        commitment.kind !== "personal_debt" &&
                        commitment.kind !== "lending" ? (
                        <button
                          type="button"
                          onClick={() => void resetCommitmentStatus(commitment.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Đặt lại chưa đóng
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {customPayId === commitment.id && (
                    <form
                      onSubmit={(e) => void handleCustomPaySubmit(e, commitment.id)}
                      className="space-y-2 pt-2 border-t border-slate-100"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Số tiền chuyển khoản trả ${commitment.title}`}
                          value={customPayAmount}
                          onChange={(e) =>
                            setCustomPayAmount(e.target.value.replace(/[^\d]/g, ""))
                          }
                          placeholder="Nhập số tiền..."
                          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] tabular-money focus:border-[#059669] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-sky-600 hover:bg-sky-700 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          {commitment.kind === "lending" ? "Xác nhận thu" : "Chuyển trả"}
                        </button>
                      </div>
                      <input
                        type="text"
                        aria-label={`Ghi chú lần thực hiện ${commitment.title}`}
                        value={customPayNote}
                        onChange={(e) => setCustomPayNote(e.target.value)}
                        placeholder="Ghi chú lần thực hiện (vd: Trả đợt 1 qua MB...)"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] focus:border-[#059669] focus:bg-white focus:outline-none"
                      />
                    </form>
                  )}

                  {/* Lịch sử các lần vay/trả/thu có thể đóng mở (mặc định collapse) */}
                  {commitment.targetAccountId && (() => {
                    const cmtHistory = filterTransactionsForWallet(
                      snapshot.transactions,
                      commitment.targetAccountId
                    );
                    if (cmtHistory.length === 0) return null;
                    const isExpanded = expandedHistoryIds.has(commitment.id);
                    return (
                      <div className="pt-1.5 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(commitment.id)) {
                                next.delete(commitment.id);
                              } else {
                                next.add(commitment.id);
                              }
                              return next;
                            })
                          }
                          className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 hover:text-slate-900 py-0.5 cursor-pointer"
                        >
                          <span>Lịch sử ghi chép ({cmtHistory.length} lần)</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {isExpanded && (
                          <div className="mt-1.5 space-y-1">
                            {cmtHistory.map((hTx) => {
                              const isInflow =
                                (hTx.type === "transfer" &&
                                  hTx.toAccountId === commitment.targetAccountId) ||
                                (hTx.type === "adjustment" &&
                                  hTx.categoryId !== "adj_minus");
                              const sign = isInflow ? "+" : "-";
                              return (
                                <button
                                  key={hTx.id}
                                  type="button"
                                  onClick={() => openComposer(hTx)}
                                  className="w-full flex items-center justify-between gap-2 rounded-xl bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-left cursor-pointer"
                                >
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-medium text-slate-800 truncate">
                                      {hTx.note || "Giao dịch"}
                                    </p>
                                    <p className="text-[10px] text-slate-500">
                                      {hTx.occurredOn}
                                    </p>
                                  </div>
                                  <span
                                    className={`text-[11px] font-bold tabular-money shrink-0 ${
                                      isInflow ? "text-[#059669]" : "text-rose-600"
                                    }`}
                                  >
                                    {sign}
                                    {formatVnd(hTx.amount)}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </article>
              );
            })}
          </div>
          );
        })()}
      </section>

      {/* Nút mở biểu mẫu thêm ví mới */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-[14px] font-bold text-slate-900">
          Danh sách ví ({activeWallets.length})
        </h2>
        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-xl bg-[#059669] hover:bg-[#047857] px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Thêm ví
        </button>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAddWallet}
          className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
        >
          <input
            type="text"
            aria-label="Tên ví mới"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên ví (vd: Momo, Vietcombank, Quỹ chung...)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <select
              aria-label="Loại ví"
              value={kind}
              onChange={(e) => setKind(e.target.value as WalletKind)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px]"
            >
              <option value="bank_ewallet">Ngân hàng / Ví</option>
              <option value="cash">Tiền mặt</option>
              <option value="credit">Tín dụng / Trả sau</option>
            </select>

            <input
              type="text"
              inputMode="numeric"
              aria-label="Số dư ban đầu"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              placeholder={kind === "credit" ? "Số nợ hiện tại" : "Số dư ban đầu"}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] tabular-money"
            />
          </div>

          <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={excludeFromTotal}
              onChange={(e) => setExcludeFromTotal(e.target.checked)}
              className="rounded text-[#059669]"
            />
            Không tính vào tổng tài sản ròng (dành cho quỹ chung / giữ hộ)
          </label>

          {error && <p className="text-[12px] text-rose-600">{error}</p>}

          <button
            type="submit"
            className="w-full rounded-xl bg-[#059669] py-2.5 text-[13px] font-semibold text-white cursor-pointer"
          >
            Lưu ví mới
          </button>
        </form>
      )}

      {/* Danh sách ví theo nhóm (loại bỏ ví con theo dõi Nợ/Trả góp/Cho mượn đã hiển thị ở trên) */}
      {WALLET_GROUPS.map((group) => {
        const items = activeWallets.filter((w) => {
          if (w.kind !== group.kind) return false;
          if (
            (group.kind === "credit" || group.kind === "bank_ewallet") &&
            trackedCommitmentWalletIds.has(w.id)
          ) {
            return false;
          }
          return true;
        });
        if (items.length === 0) return null;

        return (
          <section key={group.kind} className="space-y-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 px-1">
              {group.title}
            </h3>
            <div className="space-y-2">
              {items.map((wallet) => {
                const balance = walletBalances[wallet.id] ?? wallet.initialBalance;
                const isDebt = balance < 0;

                return (
                  <article
                    key={wallet.id}
                    className="rounded-2xl bg-white border border-slate-200/80 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setDrilldownWallet(wallet)}
                      aria-label={`Xem chi tiết giao dịch ví ${wallet.name}`}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: wallet.color }}
                      >
                        <CategoryIcon name={wallet.icon} className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-[14px] font-semibold text-slate-900 truncate">
                            {wallet.name}
                          </p>
                          {wallet.isDefault && (
                            <span className="rounded-full bg-emerald-50 text-[#059669] px-2 py-0.5 text-[10px] font-bold">
                              Mặc định
                            </span>
                          )}
                          {wallet.excludeFromTotal && (
                            <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[10px] font-semibold">
                              Ngoài tổng
                            </span>
                          )}
                        </div>
                        <p
                          className={`mt-0.5 text-[14px] font-bold tabular-money ${
                            isDebt ? "text-rose-600" : "text-slate-800"
                          }`}
                        >
                          {isDebt
                            ? `Đang nợ ${formatVnd(Math.abs(balance))}`
                            : formatVnd(balance)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {wallet.kind === "credit" && isDebt && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayLaterWalletId((prev) =>
                              prev === wallet.id ? null : wallet.id
                            );
                            setPayLaterAmount(String(Math.abs(Math.round(balance))));
                            setPayLaterSourceId(defaultSourceWalletId);
                          }}
                          className="rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                        >
                          Trả nợ
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditWalletModal(wallet)}
                        aria-label={`Điều chỉnh số dư: ${wallet.name}`}
                        title="Sửa ví & điều chỉnh số dư thực tế"
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:bg-emerald-50 hover:text-[#059669] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleTogglePinDefault(wallet)}
                        aria-label={`Ghim ví mặc định: ${wallet.name}`}
                        title="Ghim làm ví mặc định khi thêm giao dịch"
                        className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                          wallet.isDefault
                            ? "bg-emerald-50 text-[#059669]"
                            : "text-slate-400 hover:bg-slate-100"
                        }`}
                      >
                        <Pin className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleExclude(wallet)}
                        aria-label={`Đổi trạng thái tính vào tổng: ${wallet.name}`}
                        title="Bật/tắt Không tính vào tổng tài sản"
                        className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                          wallet.excludeFromTotal
                            ? "bg-slate-200 text-slate-800"
                            : "text-slate-400 hover:bg-slate-100"
                        }`}
                      >
                        <EyeOff className="w-4 h-4" />
                      </button>
                    </div>
                    </div>

                    {payLaterWalletId === wallet.id && (
                      <form
                        onSubmit={(e) => void handlePayLaterQuickSubmit(e, wallet)}
                        className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100"
                      >
                        <select
                          aria-label={`Ví nguồn trả ${wallet.name}`}
                          value={payLaterSourceId || defaultSourceWalletId}
                          onChange={(e) => setPayLaterSourceId(e.target.value)}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px]"
                        >
                          {activeWallets
                            .filter((w) => w.id !== wallet.id)
                            .map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name}
                              </option>
                            ))}
                        </select>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Số tiền trả nợ ${wallet.name}`}
                          value={payLaterAmount}
                          onChange={(e) =>
                            setPayLaterAmount(e.target.value.replace(/[^\d]/g, ""))
                          }
                          placeholder="Số tiền trả..."
                          className="flex-1 min-w-[110px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] tabular-money focus:border-[#059669] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-[#059669] hover:bg-[#047857] px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Chuyển trả
                        </button>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* Hộp thoại chỉnh sửa đầy đủ thông tin ví, điều chỉnh số dư thực tế và xóa ví */}
      {editingWallet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chỉnh sửa ví ${editingWallet.name}`}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-[440px] max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-4 pt-4 pb-3 border-b border-slate-100">
              <h3 className="text-[16px] font-bold text-slate-900">
                Chỉnh sửa ví: {editingWallet.name}
              </h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleDeleteEditedWallet()}
                  aria-label={
                    confirmDeleteWallet
                      ? `Xác nhận xóa ví ${editingWallet.name}`
                      : `Xóa ví ${editingWallet.name}`
                  }
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[12px] font-semibold cursor-pointer ${
                    confirmDeleteWallet
                      ? "bg-rose-600 text-white"
                      : "text-rose-600 hover:bg-rose-50"
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  {confirmDeleteWallet ? "Xác nhận xóa" : ""}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingWallet(null)}
                  aria-label="Đóng chỉnh sửa ví"
                  className="w-9 h-9 rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form
              id="wallet-edit-form"
              onSubmit={handleSaveEditedWallet}
              className="flex-1 overflow-y-auto px-4 py-3 space-y-3"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="wallet-edit-name"
                    className="block text-[12px] font-semibold text-slate-600"
                  >
                    Tên ví
                  </label>
                  <input
                    id="wallet-edit-name"
                    type="text"
                    value={editWalletName}
                    onChange={(e) => setEditWalletName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="wallet-edit-kind"
                    className="block text-[12px] font-semibold text-slate-600"
                  >
                    Loại ví
                  </label>
                  <select
                    id="wallet-edit-kind"
                    value={editWalletKind}
                    onChange={(e) => setEditWalletKind(e.target.value as WalletKind)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[13px]"
                  >
                    <option value="cash">Tiền mặt</option>
                    <option value="bank_ewallet">Ngân hàng / Ví</option>
                    <option value="credit">Tín dụng / Trả sau</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="wallet-adjust-balance"
                  className="block text-[12px] font-semibold text-slate-600"
                >
                  Số dư thực tế hiện có (VND)
                </label>
                <input
                  id="wallet-adjust-balance"
                  type="text"
                  inputMode="text"
                  value={adjustBalanceInput}
                  onChange={(e) => setAdjustBalanceInput(e.target.value)}
                  placeholder="Ví dụ: 15000000 hoặc -500000"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[18px] font-bold text-slate-900 tabular-money focus:border-[#059669] focus:bg-white focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Mỗi lần điều chỉnh số dư sẽ được ghi nhận vào <strong>lịch sử giao dịch</strong> và <strong>không</strong> tính vào tổng thu/chi tháng.
                </p>
                <input
                  type="text"
                  aria-label="Ghi chú điều chỉnh số dư"
                  value={adjustNoteInput}
                  onChange={(e) => setAdjustNoteInput(e.target.value)}
                  placeholder="Lý do điều chỉnh (vd: Đối soát sao kê ngân hàng...)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] focus:border-[#059669] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-[12px] font-semibold text-slate-600">
                  Biểu tượng & Màu sắc
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {WALLET_ICON_OPTIONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setEditWalletIcon(ic)}
                      aria-label={`Chọn icon ví ${ic}`}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                        editWalletIcon === ic
                          ? "border-[#059669] bg-emerald-50 text-[#059669]"
                          : "border-slate-200 text-slate-600"
                      }`}
                    >
                      <CategoryIcon name={ic} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {WALLET_COLOR_OPTIONS.map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onClick={() => setEditWalletColor(clr)}
                      aria-label={`Chọn màu ví ${clr}`}
                      className={`w-7 h-7 rounded-full cursor-pointer ${
                        editWalletColor === clr ? "ring-2 ring-offset-2 ring-slate-800" : ""
                      }`}
                      style={{ backgroundColor: clr }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editWalletDefault}
                    onChange={(e) => setEditWalletDefault(e.target.checked)}
                    className="rounded border-slate-300 text-[#059669] focus:ring-[#059669]"
                  />
                  Đặt làm ví mặc định khi ghi giao dịch mới
                </label>
                <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editWalletExclude}
                    onChange={(e) => setEditWalletExclude(e.target.checked)}
                    className="rounded border-slate-300 text-[#059669] focus:ring-[#059669]"
                  />
                  Không tính vào Tài sản ròng cá nhân (quỹ giữ hộ / quỹ chung)
                </label>
              </div>
            </form>

            <div className="shrink-0 border-t border-slate-100 bg-white px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+48px)] sm:pb-5 space-y-2">
              {adjustError && (
                <p role="alert" className="text-[12px] font-medium text-rose-600">
                  {adjustError}
                </p>
              )}
              <button
                type="submit"
                form="wallet-edit-form"
                className="w-full rounded-2xl bg-[#059669] hover:bg-[#047857] py-3 text-[14px] font-bold text-white cursor-pointer"
              >
                Cập nhật số dư & lưu ví
              </button>
            </div>
          </div>
        </div>
      )}

      <TransactionDrilldownModal
        open={Boolean(drilldownWallet)}
        title={drilldownWallet ? `Chi tiết ví: ${drilldownWallet.name}` : ""}
        subtitle={`${drilldownTransactions.length} giao dịch phát sinh`}
        summaryCards={drilldownSummaryCards}
        transactions={drilldownTransactions}
        wallets={snapshot.wallets}
        categories={snapshot.categories}
        focusWalletId={drilldownWallet?.id}
        onClose={() => setDrilldownWallet(null)}
        onSelectTransaction={(tx) => {
          setDrilldownWallet(null);
          openComposer(tx);
        }}
      />
    </div>
  );
};

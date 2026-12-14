import React, { useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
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
import { useLedger } from "../state/ledger-context";
import { formatVnd } from "../utils/currency";

const WALLET_GROUPS: Array<{ kind: WalletKind; title: string }> = [
  { kind: "cash", title: "Tiền mặt" },
  { kind: "bank_ewallet", title: "Ngân hàng & Ví điện tử" },
  { kind: "credit", title: "Tín dụng & Mua trước trả sau" },
];

const KIND_LABELS: Record<CommitmentKind, string> = {
  installment: "Trả góp có kỳ hạn",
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
    saveWallet,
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

  // Trạng thái hộp thoại điều chỉnh số dư thực tế của ví (cập nhật qua initialBalance, không tính vào thu/chi)
  const [adjustingWallet, setAdjustingWallet] = useState<WalletAccount | null>(null);
  const [adjustBalanceInput, setAdjustBalanceInput] = useState("");
  const [adjustError, setAdjustError] = useState<string | null>(null);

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
  const [cmtError, setCmtError] = useState<string | null>(null);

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

  const unpaidMonthlyTotal = useMemo(
    () =>
      commitmentDueItems
        .filter((item) => !item.isPaidForMonth && item.amountDue > 0)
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
          cmtKind === "fixed_expense"
            ? undefined
            : cmtTargetId || defaultCreditWalletId,
        categoryId:
          cmtKind === "fixed_expense"
            ? cmtCategoryId || expenseCategories[0]?.id
            : undefined,
        totalTerms: cmtKind === "installment" ? parsedTotalTerms : undefined,
        paidTerms: cmtKind === "installment" ? parsedPaidTerms : undefined,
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

  const openAdjustWalletBalance = (wallet: WalletAccount) => {
    const current = walletBalances[wallet.id] ?? wallet.initialBalance;
    setAdjustingWallet(wallet);
    setAdjustBalanceInput(String(Math.round(current)));
    setAdjustError(null);
  };

  const handleAdjustWalletBalance = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!adjustingWallet) return;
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

    const currentBalance =
      walletBalances[adjustingWallet.id] ?? adjustingWallet.initialBalance;
    const delta = Math.round(targetBalance - currentBalance);
    const nextInitialBalance = Math.round(adjustingWallet.initialBalance + delta);

    try {
      await saveWallet({
        id: adjustingWallet.id,
        name: adjustingWallet.name,
        kind: adjustingWallet.kind,
        initialBalance: nextInitialBalance,
        icon: adjustingWallet.icon,
        color: adjustingWallet.color,
        isDefault: adjustingWallet.isDefault,
        excludeFromTotal: adjustingWallet.excludeFromTotal,
      });
      setAdjustingWallet(null);
    } catch (err) {
      setAdjustError(
        err instanceof Error ? err.message : "Không thể điều chỉnh số dư ví."
      );
    }
  };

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
                placeholder="Số tiền mỗi tháng (vd: 972000 hoặc 75000)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] tabular-money"
              />
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Ví trích tiền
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

            {cmtKind === "installment" && (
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

        {commitmentDueItems.length > 0 ? (
          <div className="space-y-2">
            {commitmentDueItems.map((item) => {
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
                  ? `Hoàn tất ${commitment.totalTerms}/${commitment.totalTerms} kỳ`
                  : item.urgency === "paid"
                    ? "Đã đóng tháng này"
                    : item.urgency === "no_balance"
                      ? "Không có dư nợ"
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
                  : null;

              return (
                <article
                  key={commitment.id}
                  className="rounded-2xl bg-white border border-slate-200/80 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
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
                          : `${srcName} → ${targetName}`}{" "}
                        · Hạn ngày {String(item.effectiveDueDay).padStart(2, "0")}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-[14px] font-bold text-slate-900 tabular-money">
                        {formatVnd(item.amountDue)}
                      </p>
                    </div>
                  </div>

                  {progressPct !== null && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-money">
                        <span>
                          Đã trả {commitment.paidTerms ?? 0}/{commitment.totalTerms} kỳ
                        </span>
                        {item.remainingTerms !== undefined &&
                          item.remainingPrincipal !== undefined && (
                            <span>
                              Còn {item.remainingTerms} kỳ ({formatVnd(item.remainingPrincipal)})
                            </span>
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

                    {!item.isPaidForMonth && item.amountDue > 0 ? (
                      <button
                        type="button"
                        onClick={() => void handlePayCommitment(commitment.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {payButtonLabel}
                      </button>
                    ) : item.isPaidForMonth && !item.isCompletedAllTerms ? (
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
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-dashed border-slate-300 px-4 py-4 text-center text-[12px] text-slate-500">
            Chưa có khoản trả góp hoặc phí cố định nào. Bấm <strong>Thêm khoản</strong> để theo dõi kỳ hạn & nhắc hạn tự động.
          </div>
        )}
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

      {/* Danh sách ví theo nhóm */}
      {WALLET_GROUPS.map((group) => {
        const items = activeWallets.filter((w) => w.kind === group.kind);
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
                    className="rounded-2xl bg-white border border-slate-200/80 p-3.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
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
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openAdjustWalletBalance(wallet)}
                        aria-label={`Điều chỉnh số dư: ${wallet.name}`}
                        title="Điều chỉnh thủ công số dư thực tế (không tính vào thu/chi)"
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
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* Hộp thoại điều chỉnh số dư ví thủ công (không tính vào tổng thu/chi) */}
      {adjustingWallet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Điều chỉnh số dư ví ${adjustingWallet.name}`}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px]"
        >
          <form
            onSubmit={handleAdjustWalletBalance}
            className="w-full max-w-[440px] rounded-t-3xl sm:rounded-3xl bg-white p-4 pb-[calc(env(safe-area-inset-bottom,0px)+48px)] sm:pb-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-slate-900">
                Điều chỉnh số dư: {adjustingWallet.name}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustingWallet(null)}
                aria-label="Đóng điều chỉnh số dư"
                className="w-9 h-9 rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[12px] text-slate-600 flex items-center justify-between">
              <span>Số dư hiện tính trên sổ:</span>
              <strong className="text-slate-900 tabular-money">
                {formatVnd(
                  walletBalances[adjustingWallet.id] ?? adjustingWallet.initialBalance
                )}
              </strong>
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
                Chỉ cập nhật lại tài sản thực của ví, <strong>không</strong> tạo giao dịch và <strong>không</strong> làm thay đổi tổng thu/chi tháng.
              </p>
            </div>

            {adjustError && (
              <p role="alert" className="text-[12px] font-medium text-rose-600">
                {adjustError}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-2xl bg-[#059669] hover:bg-[#047857] py-3 text-[14px] font-bold text-white cursor-pointer"
            >
              Cập nhật số dư
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

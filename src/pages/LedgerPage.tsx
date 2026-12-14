import React, { useMemo, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { LedgerTransaction } from "../../shared/ledger.types";
import { CategoryIcon } from "../components/common/CategoryIcon";
import {
  isDebtRepaymentTransfer,
  isSavingsInflowTransfer,
  isSavingsOutflowTransfer,
} from "../services/ledger-storage.service";
import {
  parseQuickTransactionText,
  stripVietnameseAccents,
} from "../services/quick-parser.service";
import { useLedger } from "../state/ledger-context";
import {
  formatDateHeaderVi,
  formatVnd,
  toLocalDateKey,
} from "../utils/currency";

/**
 * Màn hình Sổ Thu Chi (Trang chủ):
 * - Chọn tháng nhanh, hiển thị rõ Dòng tiền trong tháng (Thu nhập, Chi tiêu, Chênh lệch tháng).
 * - Thanh nhập nhanh 1 dòng ("ăn tối 80k mb", "mb -> spay 2.1tr") lưu tức thì trong 1 chạm.
 * - Danh sách giao dịch gom nhóm theo từng ngày kèm tổng chi/thu của ngày đó.
 */
export const LedgerPage: React.FC = () => {
  const {
    snapshot,
    selectedMonth,
    stepMonth,
    monthlyCashflow,
    commitmentDueItems,
    saveTransaction,
    payCommitment,
    openComposer,
    showToast,
  } = useLedger();

  const [quickInput, setQuickInput] = useState("");
  const [keyword, setKeyword] = useState("");

  const walletMap = useMemo(
    () => new Map(snapshot.wallets.map((w) => [w.id, w])),
    [snapshot.wallets]
  );
  const categoryMap = useMemo(
    () => new Map(snapshot.categories.map((c) => [c.id, c])),
    [snapshot.categories]
  );

  const urgentCommitments = useMemo(
    () =>
      commitmentDueItems.filter(
        (item) =>
          (item.urgency === "overdue" || item.urgency === "due_soon") &&
          item.amountDue > 0
      ),
    [commitmentDueItems]
  );

  const monthTransactions = useMemo(() => {
    const q = stripVietnameseAccents(keyword);
    return snapshot.transactions
      .filter((tx) => {
        if (tx.deletedAt || !tx.occurredOn.startsWith(selectedMonth)) return false;
        if (!q) return true;
        const catName = tx.categoryId
          ? stripVietnameseAccents(categoryMap.get(tx.categoryId)?.name || "")
          : "";
        const walletName = stripVietnameseAccents(
          walletMap.get(tx.accountId)?.name || ""
        );
        return (
          stripVietnameseAccents(tx.note).includes(q) ||
          catName.includes(q) ||
          walletName.includes(q)
        );
      })
      .sort((a, b) => {
        const byDate = b.occurredOn.localeCompare(a.occurredOn);
        return byDate !== 0 ? byDate : b.createdAt.localeCompare(a.createdAt);
      });
  }, [categoryMap, keyword, selectedMonth, snapshot.transactions, walletMap]);

  // Gom nhóm giao dịch theo ngày kèm tổng thu / chi của từng ngày
  const groupedByDate = useMemo(() => {
    const groups = new Map<
      string,
      { dateKey: string; expense: number; income: number; items: LedgerTransaction[] }
    >();

    for (const tx of monthTransactions) {
      const group = groups.get(tx.occurredOn) ?? {
        dateKey: tx.occurredOn,
        expense: 0,
        income: 0,
        items: [],
      };
      const isDebtRepay = isDebtRepaymentTransfer(tx, walletMap);
      if (tx.type === "expense") {
        group.expense += tx.amount;
      } else if (isDebtRepay) {
        group.expense += tx.amount + (tx.fee || 0);
      } else if (tx.type === "income") {
        if (!walletMap.get(tx.accountId)?.excludeFromTotal) {
          group.income += tx.amount;
        }
      } else if (isSavingsOutflowTransfer(tx, walletMap)) {
        group.income -= tx.amount + (tx.fee || 0);
      } else if (isSavingsInflowTransfer(tx, walletMap)) {
        group.income += tx.amount;
      }
      group.items.push(tx);
      groups.set(tx.occurredOn, group);
    }

    return Array.from(groups.values());
  }, [monthTransactions, walletMap]);

  const handleQuickSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseQuickTransactionText(
      quickInput,
      snapshot.wallets,
      snapshot.categories
    );
    if (!parsed || !parsed.matchedAccountId) {
      showToast("Ví dụ gõ nhanh: ăn tối 80k mb hoặc mb -> spay 2.1tr");
      return;
    }

    await saveTransaction({
      type: parsed.type,
      amount: parsed.amount,
      accountId: parsed.matchedAccountId,
      toAccountId: parsed.matchedToAccountId,
      categoryId: parsed.matchedCategoryId,
      note: parsed.note,
      occurredOn: toLocalDateKey(),
    });
    setQuickInput("");
  };

  const [yearNum, monthNum] = selectedMonth.split("-");

  return (
    <div className="space-y-4">
      {/* Thẻ Dòng tiền trong tháng tách bạch hoàn toàn với nợ tích lũy cũ */}
      <section className="rounded-2xl bg-[#059669] text-white p-4 space-y-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => stepMonth(-1)}
            aria-label="Tháng trước"
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="text-center">
            <p className="text-[11px] uppercase tracking-wider text-emerald-100 font-semibold">
              Dòng tiền tháng
            </p>
            <h2 className="text-[16px] font-bold">
              Tháng {Number(monthNum)} / {yearNum}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => stepMonth(1)}
            aria-label="Tháng sau"
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white/12 p-3">
          <div>
            <p className="text-[11px] text-emerald-100">Thu nhập</p>
            <p className="mt-0.5 text-[14px] font-bold tabular-money truncate">
              {formatVnd(monthlyCashflow.totalIncome, { hideSymbol: true })}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-emerald-100">Chi tiêu</p>
            <p className="mt-0.5 text-[14px] font-bold tabular-money truncate">
              {formatVnd(monthlyCashflow.totalExpense, { hideSymbol: true })}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-emerald-100">Chênh lệch</p>
            <p className="mt-0.5 text-[14px] font-bold tabular-money truncate">
              {formatVnd(monthlyCashflow.netCashflow, {
                showSign: true,
                hideSymbol: true,
              })}
            </p>
          </div>
        </div>

        {monthlyCashflow.debtRepayment > 0 && (
          <p className="text-[11px] text-emerald-100 text-center tabular-money">
            Chi trực tiếp {formatVnd(monthlyCashflow.directExpense)} · Trả nợ{" "}
            {formatVnd(monthlyCashflow.debtRepayment)}
          </p>
        )}
      </section>

      {/* Thanh nhập nhanh 1 dòng ngay màn hình chính */}
      <form
        onSubmit={handleQuickSubmit}
        className="flex items-center gap-1.5 rounded-2xl bg-white border border-slate-200 p-2 shadow-sm"
      >
        <Sparkles className="w-4 h-4 text-[#059669] ml-1.5 shrink-0" />
        <input
          type="text"
          aria-label="Nhập nhanh giao dịch"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          placeholder="Ghi nhanh: an toi 80k, cafe 35k mb..."
          className="flex-1 min-w-0 bg-transparent text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <Link
          to="/guide"
          aria-label="Hướng dẫn ghi chép nhanh"
          title="Xem hướng dẫn cú pháp ghi nhanh"
          className="w-8 h-8 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-[#059669] flex items-center justify-center shrink-0"
        >
          <HelpCircle className="w-4 h-4" />
        </Link>
        <button
          type="submit"
          aria-label="Lưu nhanh giao dịch"
          className="inline-flex items-center gap-1 rounded-xl bg-[#059669] hover:bg-[#047857] px-3 py-2 text-[12px] font-semibold text-white transition-colors cursor-pointer shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          Ghi
        </button>
      </form>

      {/* Thẻ nhắc hạn các khoản định kỳ sắp đến hạn / quá hạn */}
      {urgentCommitments.length > 0 && (
        <section className="rounded-2xl bg-amber-50 border border-amber-200/90 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-amber-900">
              <BellRing className="w-3.5 h-3.5 text-amber-600" />
              Nhắc hạn thanh toán ({urgentCommitments.length})
            </div>
            <Link
              to="/wallets"
              className="text-[11px] font-semibold text-amber-800 hover:underline"
            >
              Xem tất cả
            </Link>
          </div>
          <div className="space-y-1.5">
            {urgentCommitments.slice(0, 2).map((item) => (
              <div
                key={item.commitment.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/90 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-slate-900 truncate">
                    {item.commitment.title}
                  </p>
                  <p className="text-[11px] text-amber-800 tabular-money">
                    {formatVnd(item.amountDue)} ·{" "}
                    {item.urgency === "overdue"
                      ? `Quá hạn ${Math.abs(item.daysUntilDue)} ngày`
                      : item.daysUntilDue === 0
                        ? "Đến hạn hôm nay"
                        : `Còn ${item.daysUntilDue} ngày`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void payCommitment({ commitmentId: item.commitment.id })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-[#059669] hover:bg-[#047857] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer shrink-0"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  Đóng ngay
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ô tìm kiếm trong tháng */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          aria-label="Tìm kiếm giao dịch trong tháng"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Tìm theo ghi chú, danh mục hoặc ví..."
          className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2 text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-[#059669] focus:outline-none"
        />
      </div>

      {/* Danh sách giao dịch gom nhóm theo ngày */}
      {groupedByDate.length > 0 ? (
        <div className="space-y-3">
          {groupedByDate.map((group) => (
            <section
              key={group.dateKey}
              className="rounded-2xl bg-white border border-slate-200/80 overflow-hidden"
            >
              <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50 border-b border-slate-100 text-[12px]">
                <span className="font-semibold text-slate-700">
                  {formatDateHeaderVi(group.dateKey)}
                </span>
                <div className="flex items-center gap-2.5 tabular-money">
                  {group.income > 0 && (
                    <span className="font-semibold text-[#059669]">
                      +{formatVnd(group.income, { hideSymbol: true })}
                    </span>
                  )}
                  {group.expense > 0 && (
                    <span className="font-semibold text-rose-600">
                      -{formatVnd(group.expense, { hideSymbol: true })}
                    </span>
                  )}
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {group.items.map((tx) => {
                  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                  const fromWallet = walletMap.get(tx.accountId);
                  const toWallet = tx.toAccountId
                    ? walletMap.get(tx.toAccountId)
                    : undefined;

                  const isAdjustment = tx.type === "adjustment";
                  const isAdjMinus = isAdjustment && tx.categoryId === "adj_minus";
                  const isDebtRepay = isDebtRepaymentTransfer(tx, walletMap);
                  const isLendingRepay =
                    tx.type === "transfer" &&
                    Boolean(fromWallet?.name.startsWith("Cho mượn:"));
                  const iconName = isAdjustment
                    ? "wallet"
                    : isLendingRepay
                      ? "banknote"
                      : isDebtRepay
                        ? "credit-card"
                        : tx.type === "transfer"
                          ? "transfer"
                          : cat?.icon || "tag";
                  const iconColor = isAdjustment
                    ? "#D97706"
                    : isLendingRepay
                      ? "#059669"
                      : isDebtRepay
                        ? "#E11D48"
                        : tx.type === "transfer"
                          ? "#0284C7"
                          : cat?.color || "#64748B";
                  const title =
                    tx.note ||
                    (isAdjustment
                      ? "Điều chỉnh số dư ví"
                      : tx.type === "transfer"
                        ? `${fromWallet?.name || "Ví"} → ${toWallet?.name || "Ví"}`
                        : cat?.name || "Giao dịch");
                  const subtitle = isAdjustment
                    ? `Điều chỉnh số dư · ${fromWallet?.name || "Ví"}`
                    : isLendingRepay
                      ? `Thu nợ · ${fromWallet?.name || "?"} → ${toWallet?.name || "?"}`
                      : isDebtRepay
                        ? `Trả nợ · ${fromWallet?.name || "?"} → ${toWallet?.name || "?"}`
                        : tx.type === "transfer"
                          ? `${fromWallet?.name || "?"} → ${toWallet?.name || "?"}`
                          : `${cat?.name || "Khác"} · ${fromWallet?.name || "Ví"}`;

                  const amountClass = isAdjustment
                    ? "text-amber-700"
                    : isLendingRepay || tx.type === "income"
                      ? "text-[#059669]"
                      : tx.type === "expense" || isDebtRepay
                        ? "text-rose-600"
                        : "text-sky-600";
                  const amountText = isAdjustment
                    ? `${isAdjMinus ? "-" : "+"}${formatVnd(tx.amount)}`
                    : isLendingRepay || tx.type === "income"
                      ? `+${formatVnd(tx.amount)}`
                      : tx.type === "expense" || isDebtRepay
                        ? `-${formatVnd(tx.amount)}`
                        : formatVnd(tx.amount);

                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => openComposer(tx)}
                      className="w-full flex items-center gap-3 px-3.5 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span
                        className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: iconColor }}
                      >
                        <CategoryIcon name={iconName} className="w-5 h-5" />
                      </span>

                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-semibold text-slate-900 truncate">
                          {title}
                        </p>
                        <p className="text-[12px] text-slate-500 truncate">
                          {subtitle}
                        </p>
                      </div>

                      <span
                        className={`text-[14px] font-bold tabular-money shrink-0 ${amountClass}`}
                      >
                        {amountText}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 px-5 py-8 text-center">
          <p className="text-[14px] font-semibold text-slate-800">
            Chưa có giao dịch nào trong tháng này
          </p>
          <p className="mt-1 text-[12px] text-slate-500">
            Gõ nhanh ở thanh phía trên hoặc nhấn nút + màu xanh ở giữa để bắt đầu.
          </p>
        </div>
      )}
    </div>
  );
};

import React, { useMemo } from "react";
import { X } from "lucide-react";
import type {
  CategoryItem,
  LedgerTransaction,
  WalletAccount,
} from "../../../shared/ledger.types";
import { formatVnd } from "../../utils/currency";
import { CategoryIcon } from "../common/CategoryIcon";

export interface DrilldownSummaryCard {
  label: string;
  value: string;
  tone?: "neutral" | "positive" | "negative";
}

interface TransactionDrilldownModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  summaryCards?: DrilldownSummaryCard[];
  transactions: LedgerTransaction[];
  wallets: WalletAccount[];
  categories: CategoryItem[];
  /** Nếu truyền ID ví, dấu +/- của giao dịch chuyển ví sẽ tính theo chiều dòng tiền của ví đó */
  focusWalletId?: string;
  onClose: () => void;
  onSelectTransaction: (tx: LedgerTransaction) => void;
}

/**
 * Hộp thoại hiển thị đầy đủ chi tiết các khoản thu/chi khi người dùng bấm vào phần tổng hợp
 * ở Phân tích (Danh mục / Tổng chi / Tổng thu) hoặc thẻ Ví.
 */
export const TransactionDrilldownModal: React.FC<
  TransactionDrilldownModalProps
> = ({
  open,
  title,
  subtitle,
  summaryCards,
  transactions,
  wallets,
  categories,
  focusWalletId,
  onClose,
  onSelectTransaction,
}) => {
  const walletMap = useMemo(
    () => new Map(wallets.map((w) => [w.id, w])),
    [wallets]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-[440px] max-h-[86dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
        {/* Phần đầu cố định */}
        <div className="shrink-0 px-4 pt-4 pb-3 border-b border-slate-100 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[16px] font-bold text-slate-900 truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-[12px] text-slate-500 truncate">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết giao dịch"
              className="w-9 h-9 rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {summaryCards && summaryCards.length > 0 && (
            <div
              className={`grid gap-2 ${
                summaryCards.length >= 3 ? "grid-cols-3" : "grid-cols-2"
              }`}
            >
              {summaryCards.map((card) => (
                <div
                  key={card.label}
                  className="rounded-xl bg-slate-50 border border-slate-200/70 px-2.5 py-2"
                >
                  <p className="text-[10px] font-medium text-slate-500 truncate">
                    {card.label}
                  </p>
                  <p
                    className={`text-[12px] font-bold tabular-money truncate ${
                      card.tone === "positive"
                        ? "text-[#059669]"
                        : card.tone === "negative"
                          ? "text-rose-600"
                          : "text-slate-900"
                    }`}
                  >
                    {card.value}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Danh sách giao dịch cuộn độc lập */}
        <div className="flex-1 overflow-y-auto px-4 py-3 pb-[calc(env(safe-area-inset-bottom,0px)+48px)] sm:pb-5 space-y-2">
          {transactions.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-slate-500">
              Chưa có giao dịch nào trong mục này.
            </p>
          ) : (
            transactions.map((tx) => {
              const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
              const fromWallet = walletMap.get(tx.accountId);
              const toWallet = tx.toAccountId
                ? walletMap.get(tx.toAccountId)
                : undefined;

              const isAdjustment = tx.type === "adjustment";
              const isAdjMinus = isAdjustment && tx.categoryId === "adj_minus";
              let sign = "-";
              let amountColor = "text-rose-600";
              if (isAdjustment) {
                sign = isAdjMinus ? "-" : "+";
                amountColor = "text-amber-700";
              } else if (tx.type === "income") {
                sign = "+";
                amountColor = "text-[#059669]";
              } else if (tx.type === "transfer") {
                if (focusWalletId && tx.toAccountId === focusWalletId) {
                  sign = "+";
                  amountColor = "text-[#059669]";
                } else if (focusWalletId && tx.accountId === focusWalletId) {
                  sign = "-";
                  amountColor = "text-rose-600";
                } else {
                  sign = "";
                  amountColor = "text-sky-600";
                }
              }

              const displayAmount =
                tx.type === "transfer" &&
                (!focusWalletId || tx.accountId === focusWalletId)
                  ? Math.round(tx.amount) + Math.round(tx.fee || 0)
                  : Math.round(tx.amount);

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onSelectTransaction(tx)}
                  className="w-full text-left rounded-2xl border border-slate-200/80 bg-white hover:bg-slate-50 px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{
                        backgroundColor: isAdjustment
                          ? "#D97706"
                          : tx.type === "transfer"
                            ? "#0284C7"
                            : cat?.color || "#64748B",
                      }}
                    >
                      <CategoryIcon
                        name={
                          isAdjustment
                            ? "wallet"
                            : tx.type === "transfer"
                              ? "transfer"
                              : cat?.icon || "tag"
                        }
                        className="w-4 h-4"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-900 truncate">
                        {tx.note ||
                          cat?.name ||
                          (isAdjustment
                            ? "Điều chỉnh số dư ví"
                            : tx.type === "transfer"
                              ? "Chuyển ví"
                              : "Giao dịch")}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {tx.occurredOn} ·{" "}
                        {isAdjustment
                          ? `Điều chỉnh số dư · ${fromWallet?.name || "Ví"}`
                          : tx.type === "transfer"
                            ? `${fromWallet?.name || "Ví"} → ${toWallet?.name || "Ví"}`
                            : `${cat?.name || "Khác"} · ${fromWallet?.name || "Ví"}`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[13px] font-bold tabular-money shrink-0 ${amountColor}`}
                  >
                    {sign}
                    {formatVnd(displayAmount)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from "react";
import { Check, Pencil } from "lucide-react";
import type { AnalyticsPeriod } from "../../shared/ledger.types";
import { DonutChart } from "../components/charts/DonutChart";
import { CategoryIcon } from "../components/common/CategoryIcon";
import { TransactionDrilldownModal } from "../components/transactions/TransactionDrilldownModal";
import {
  computeCategoryBreakdown,
  filterTransactionsForCategoryBreakdown,
} from "../services/ledger-storage.service";
import { useLedger } from "../state/ledger-context";
import { formatVnd, toLocalDateKey } from "../utils/currency";

const PERIOD_TABS: Array<{ key: AnalyticsPeriod; label: string }> = [
  { key: "week", label: "7 ngày" },
  { key: "month", label: "Tháng" },
  { key: "year", label: "Năm" },
  { key: "custom", label: "Tùy chọn" },
];

/**
 * Màn hình Phân tích gộp gọn Ngân sách tháng và Biểu đồ tỷ trọng danh mục.
 */
export const AnalyticsPage: React.FC = () => {
  const { snapshot, selectedMonth, budgetStatus, updateMonthlyBudget, openComposer } =
    useLedger();

  const [period, setPeriod] = useState<AnalyticsPeriod>("month");
  const [flowType, setFlowType] = useState<"expense" | "income">("expense");
  const [customStart, setCustomStart] = useState(() => `${selectedMonth}-01`);
  const [customEnd, setCustomEnd] = useState(() => toLocalDateKey());

  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(budgetStatus.limit));
  const [selectedDrilldown, setSelectedDrilldown] = useState<{
    categoryId: string;
    title: string;
    totalAmount: number;
  } | null>(null);

  const breakdown = useMemo(
    () =>
      computeCategoryBreakdown({
        transactions: snapshot.transactions,
        categories: snapshot.categories,
        wallets: snapshot.wallets,
        type: flowType,
        period,
        monthKey: selectedMonth,
        customStart,
        customEnd,
      }),
    [customEnd, customStart, flowType, period, selectedMonth, snapshot.categories, snapshot.transactions, snapshot.wallets]
  );

  const totalBreakdownAmount = useMemo(
    () => breakdown.reduce((sum, item) => sum + item.amount, 0),
    [breakdown]
  );

  const drilldownTransactions = useMemo(
    () =>
      selectedDrilldown
        ? filterTransactionsForCategoryBreakdown({
            transactions: snapshot.transactions,
            wallets: snapshot.wallets,
            type: flowType,
            period,
            monthKey: selectedMonth,
            categoryId: selectedDrilldown.categoryId,
            customStart,
            customEnd,
          })
        : [],
    [
      customEnd,
      customStart,
      flowType,
      period,
      selectedDrilldown,
      selectedMonth,
      snapshot.transactions,
      snapshot.wallets,
    ]
  );

  const progressColor =
    budgetStatus.percentUsed >= 100
      ? "bg-rose-600"
      : budgetStatus.percentUsed >= 75
        ? "bg-amber-500"
        : "bg-[#059669]";

  const handleSaveBudget = async (event: React.FormEvent) => {
    event.preventDefault();
    const numeric = Number(budgetInput.replace(/[^\d]/g, "")) || 0;
    await updateMonthlyBudget(selectedMonth, numeric);
    setEditingBudget(false);
  };

  return (
    <div className="space-y-4">
      {/* Thẻ Ngân sách hàng tháng + Mức chi an toàn mỗi ngày */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900">
              Ngân sách tháng {selectedMonth.split("-")[1]}/{selectedMonth.split("-")[0]}
            </h2>
            <p className="text-[12px] text-slate-500">
              Còn {budgetStatus.daysLeftInMonth} ngày · An toàn ~
              <span className="font-semibold text-slate-800 tabular-money">
                {formatVnd(budgetStatus.safeDailySpend)}
              </span>
              /ngày
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setBudgetInput(String(budgetStatus.limit));
              setEditingBudget((prev) => !prev);
            }}
            aria-label="Chỉnh sửa ngân sách tháng"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-[#059669] flex items-center justify-center cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>

        {editingBudget && (
          <form onSubmit={handleSaveBudget} className="flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Hạn mức ngân sách tháng"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value.replace(/[^\d]/g, ""))}
              placeholder="Ví dụ: 8000000"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] tabular-money focus:border-[#059669] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#059669] px-3.5 py-2 text-[12px] font-semibold text-white cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Lưu
            </button>
          </form>
        )}

        <div className="space-y-1.5">
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${progressColor}`}
              style={{ width: `${Math.min(100, budgetStatus.percentUsed)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[12px] tabular-money">
            <span className="text-slate-600">
              Đã chi: <strong className="text-rose-600">{formatVnd(budgetStatus.spent)}</strong>
            </span>
            <span className="text-slate-600">
              {budgetStatus.remaining >= 0 ? "Còn lại: " : "Vượt: "}
              <strong
                className={
                  budgetStatus.remaining >= 0 ? "text-[#059669]" : "text-rose-600"
                }
              >
                {formatVnd(Math.abs(budgetStatus.remaining))}
              </strong>
            </span>
          </div>
        </div>
      </section>

      {/* Bộ lọc kỳ thống kê & chuyển đổi Chi tiêu / Thu nhập */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {(
              [
                { key: "expense", label: "Chi tiêu" },
                { key: "income", label: "Thu nhập" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFlowType(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
                  flowType === tab.key
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {PERIOD_TABS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                  period === p.key
                    ? "bg-[#059669] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {period === "custom" && (
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              aria-label="Từ ngày"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12px]"
            />
            <input
              type="date"
              aria-label="Đến ngày"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12px]"
            />
          </div>
        )}

        {/* Biểu đồ vòng Donut SVG (bấm để xem toàn bộ giao dịch trong kỳ) */}
        <button
          type="button"
          onClick={() => {
            if (totalBreakdownAmount <= 0) return;
            setSelectedDrilldown({
              categoryId: "__all__",
              title:
                flowType === "expense"
                  ? "Chi tiết toàn bộ khoản chi"
                  : "Chi tiết toàn bộ khoản thu",
              totalAmount: totalBreakdownAmount,
            });
          }}
          aria-label={
            flowType === "expense"
              ? "Xem chi tiết toàn bộ khoản chi"
              : "Xem chi tiết toàn bộ khoản thu"
          }
          className="w-full py-2 rounded-2xl hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <DonutChart
            items={breakdown}
            centerLabel={flowType === "expense" ? "Tổng chi" : "Tổng thu"}
            totalAmount={totalBreakdownAmount}
          />
        </button>

        {/* Bảng xếp hạng tỷ trọng danh mục (bấm vào từng mục để xem chi tiết giao dịch) */}
        {breakdown.length > 0 ? (
          <div className="space-y-2 pt-1">
            {breakdown.map((item) => (
              <button
                key={item.categoryId}
                type="button"
                onClick={() =>
                  setSelectedDrilldown({
                    categoryId: item.categoryId,
                    title: item.categoryName,
                    totalAmount: item.amount,
                  })
                }
                aria-label={`Xem chi tiết danh mục ${item.categoryName}`}
                className="w-full text-left rounded-xl p-2 -mx-2 hover:bg-slate-50 transition-colors space-y-1.5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: item.color }}
                    >
                      <CategoryIcon name={item.icon} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-900 truncate">
                        {item.categoryName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.count} giao dịch · {item.percentage}% · Chạm để xem chi tiết
                      </p>
                    </div>
                  </div>
                  <span className="text-[13px] font-bold text-slate-900 tabular-money shrink-0">
                    {formatVnd(item.amount)}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${item.percentage}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-center text-[13px] text-slate-500 py-4">
            Chưa có dữ liệu phát sinh trong khoảng thời gian đã chọn.
          </p>
        )}
      </section>

      <TransactionDrilldownModal
        open={Boolean(selectedDrilldown)}
        title={selectedDrilldown?.title || ""}
        subtitle={`${drilldownTransactions.length} giao dịch`}
        summaryCards={
          selectedDrilldown
            ? [
                {
                  label: flowType === "expense" ? "Tổng chi" : "Tổng thu",
                  value: formatVnd(selectedDrilldown.totalAmount),
                  tone: flowType === "expense" ? "negative" : "positive",
                },
                {
                  label: "Số lượng",
                  value: `${drilldownTransactions.length} khoản`,
                  tone: "neutral",
                },
              ]
            : undefined
        }
        transactions={drilldownTransactions}
        wallets={snapshot.wallets}
        categories={snapshot.categories}
        onClose={() => setSelectedDrilldown(null)}
        onSelectTransaction={(tx) => {
          setSelectedDrilldown(null);
          openComposer(tx);
        }}
      />
    </div>
  );
};

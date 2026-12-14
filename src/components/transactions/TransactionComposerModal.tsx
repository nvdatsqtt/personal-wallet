import React, { useEffect, useMemo, useState } from "react";
import { Sparkles, Trash2, X } from "lucide-react";
import type { TransactionType } from "../../../shared/ledger.types";
import { parseQuickTransactionText } from "../../services/quick-parser.service";
import { useLedger } from "../../state/ledger-context";
import { formatVnd, toLocalDateKey } from "../../utils/currency";
import { CategoryIcon } from "../common/CategoryIcon";

const QUICK_MULTIPLIERS = [
  { label: ".000 ₫", factor: 1_000 },
  { label: "00.000 ₫", factor: 100_000 },
  { label: "000.000 ₫", factor: 1_000_000 },
];

/**
 * Hộp thoại ghi chép & chỉnh sửa giao dịch hỗ trợ 2 chế độ:
 * 1) Gõ nhanh 1 dòng thông minh ("ăn tối 80k mb", "mb -> spay 2.1tr")
 * 2) Biểu mẫu trực quan 3 tab không cắt chữ kèm nút nhân mệnh giá 1 chạm (.000 / 00.000)
 */
export const TransactionComposerModal: React.FC = () => {
  const {
    composerOpen,
    editingTransaction,
    closeComposer,
    snapshot,
    saveTransaction,
    deleteTransaction,
  } = useLedger();

  const activeWallets = useMemo(
    () => snapshot.wallets.filter((w) => !w.deletedAt && !w.isArchived),
    [snapshot.wallets]
  );
  const defaultWallet = useMemo(
    () => activeWallets.find((w) => w.isDefault) ?? activeWallets[0],
    [activeWallets]
  );

  const [quickText, setQuickText] = useState("");
  const [type, setType] = useState<TransactionType>("expense");
  const [rawAmount, setRawAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [note, setNote] = useState("");
  const [occurredOn, setOccurredOn] = useState(() => toLocalDateKey());
  const [error, setError] = useState<string | null>(null);

  const availableCategories = useMemo(
    () =>
      snapshot.categories.filter(
        (c) => !c.deletedAt && !c.isArchived && c.type === (type === "income" ? "income" : "expense")
      ),
    [snapshot.categories, type]
  );

  useEffect(() => {
    if (!composerOpen) return;
    setError(null);
    setQuickText("");

    if (editingTransaction) {
      setType(editingTransaction.type);
      setRawAmount(String(editingTransaction.amount));
      setAccountId(editingTransaction.accountId);
      const fallbackToWallet = activeWallets.find(
        (w) => w.id !== editingTransaction.accountId
      );
      setToAccountId(editingTransaction.toAccountId || fallbackToWallet?.id || "");
      setCategoryId(editingTransaction.categoryId || "");
      setNote(editingTransaction.note);
      setOccurredOn(editingTransaction.occurredOn);
      return;
    }

    setType("expense");
    setRawAmount("");
    setAccountId(defaultWallet?.id || "");
    const secondWallet = activeWallets.find((w) => w.id !== defaultWallet?.id);
    setToAccountId(secondWallet?.id || "");
    const firstExpenseCat = snapshot.categories.find(
      (c) => !c.deletedAt && !c.isArchived && c.type === "expense"
    );
    setCategoryId(firstExpenseCat?.id || "");
    setNote("");
    setOccurredOn(toLocalDateKey());
  }, [activeWallets, composerOpen, defaultWallet, editingTransaction, snapshot.categories]);

  // Tự đồng bộ danh mục hợp lệ khi người dùng chuyển giữa Chi tiêu và Thu nhập
  useEffect(() => {
    if (type === "transfer") return;
    const valid = availableCategories.some((c) => c.id === categoryId);
    if (!valid && availableCategories.length > 0) {
      setCategoryId(availableCategories[0].id);
    }
  }, [availableCategories, categoryId, type]);

  // Tự đồng bộ ví đích hợp lệ (khác ví nguồn) khi chuyển sang Chuyển ví hoặc khi ví nguồn trùng ví đích
  useEffect(() => {
    if (type !== "transfer" || activeWallets.length === 0) return;
    const isToWalletValid = activeWallets.some((w) => w.id === toAccountId);
    if (!toAccountId || !isToWalletValid || toAccountId === accountId) {
      const fallbackWallet = activeWallets.find((w) => w.id !== accountId);
      if (fallbackWallet) {
        setToAccountId(fallbackWallet.id);
      }
    }
  }, [accountId, activeWallets, toAccountId, type]);

  if (!composerOpen) return null;

  const numericAmount = Number(rawAmount.replace(/[^\d]/g, "")) || 0;

  const handleApplyQuickText = () => {
    const parsed = parseQuickTransactionText(
      quickText,
      snapshot.wallets,
      snapshot.categories
    );
    if (!parsed) {
      setError("Chưa nhận diện được số tiền. Ví dụ: ăn tối 80k hoặc mb -> spay 2.1tr");
      return;
    }
    setError(null);
    setType(parsed.type);
    setRawAmount(String(parsed.amount));
    setNote(parsed.note);
    if (parsed.matchedAccountId) setAccountId(parsed.matchedAccountId);
    if (parsed.matchedToAccountId) setToAccountId(parsed.matchedToAccountId);
    if (parsed.matchedCategoryId) setCategoryId(parsed.matchedCategoryId);
  };

  const handleMultiplyAmount = (factor: number) => {
    const base = numericAmount > 0 ? numericAmount : 1;
    // Tránh nhân tràn nếu số đã lớn hơn hàng triệu
    const nextVal = base < 10_000 ? base * factor : base;
    setRawAmount(String(nextVal));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      await saveTransaction({
        id: editingTransaction?.id,
        type,
        amount: numericAmount,
        accountId,
        toAccountId: type === "transfer" ? toAccountId : undefined,
        categoryId: type === "transfer" ? undefined : categoryId,
        note: note.trim() || (type === "transfer" ? "Chuyển khoản nội bộ" : ""),
        occurredOn,
      });
      closeComposer();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu giao dịch.");
    }
  };

  const handleDelete = async () => {
    if (!editingTransaction) return;
    await deleteTransaction(editingTransaction.id);
    closeComposer();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingTransaction ? "Chỉnh sửa giao dịch" : "Ghi chép giao dịch mới"}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-[440px] max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
        {/* Phần đầu cố định: Tiêu đề, gõ nhanh & 3 tab loại giao dịch */}
        <div className="shrink-0 px-4 pt-4 pb-2 space-y-3 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-bold text-slate-900">
              {editingTransaction ? "Chỉnh sửa giao dịch" : "Ghi chép giao dịch"}
            </h2>
            <div className="flex items-center gap-1">
              {editingTransaction && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  aria-label="Xóa giao dịch này"
                  className="w-9 h-9 rounded-xl text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={closeComposer}
                aria-label="Đóng hộp thoại"
                className="w-9 h-9 rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Ô gõ nhanh 1 dòng thông minh */}
          {!editingTransaction && (
            <div className="flex items-center gap-2 rounded-2xl bg-emerald-50/80 border border-emerald-200 p-2">
              <Sparkles className="w-4 h-4 text-[#059669] shrink-0 ml-1" />
              <input
                type="text"
                aria-label="Gõ nhanh 1 dòng"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplyQuickText();
                  }
                }}
                placeholder="Gõ nhanh: ăn tối 80k mb, mb -> spay 2.1tr"
                className="flex-1 bg-transparent text-[13px] text-slate-900 placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleApplyQuickText}
                className="rounded-xl bg-[#059669] px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
              >
                Điền
              </button>
            </div>
          )}

          {/* 3 tab loại giao dịch rõ chữ, hoặc thẻ thông báo nếu là bản ghi điều chỉnh số dư */}
          {type === "adjustment" ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] font-medium text-amber-800">
              Bản ghi điều chỉnh số dư ví ({categoryId === "adj_minus" ? "Giảm bớt" : "Cộng thêm"}) — không tính vào tổng Thu/Chi tháng.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1">
              {(
                [
                  { key: "expense", label: "Chi tiêu", active: "bg-rose-600 text-white" },
                  { key: "income", label: "Thu nhập", active: "bg-[#059669] text-white" },
                  { key: "transfer", label: "Chuyển ví", active: "bg-sky-600 text-white" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setType(tab.key)}
                  className={`rounded-xl py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                    type === tab.key ? tab.active : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <form
          id="tx-composer-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5"
        >
          {/* Ô nhập số tiền + Nút gợi ý mệnh giá nhanh */}
          <div className="space-y-2">
            <label
              htmlFor="tx-amount-input"
              className="block text-[12px] font-semibold text-slate-600"
            >
              Số tiền (VND)
            </label>
            <input
              id="tx-amount-input"
              type="text"
              inputMode="numeric"
              value={numericAmount > 0 ? formatVnd(numericAmount, { hideSymbol: true }) : ""}
              onChange={(e) => setRawAmount(e.target.value.replace(/[^\d]/g, ""))}
              placeholder="0"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-[24px] font-bold text-slate-900 tabular-money focus:border-[#059669] focus:bg-white focus:outline-none"
            />
            <div className="flex items-center gap-2">
              {QUICK_MULTIPLIERS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => handleMultiplyAmount(chip.factor)}
                  className="rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 px-3 py-1.5 text-[12px] font-semibold text-slate-700 cursor-pointer"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Lưới chọn danh mục có màu sắc & icon riêng biệt */}
          {type !== "transfer" && type !== "adjustment" && (
            <div className="space-y-1.5">
              <span className="block text-[12px] font-semibold text-slate-600">
                Danh mục
              </span>
              <div className="grid grid-cols-4 gap-2">
                {availableCategories.map((cat) => {
                  const selected = cat.id === categoryId;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`flex flex-col items-center justify-center rounded-2xl border p-2 text-center transition-colors cursor-pointer ${
                        selected
                          ? "border-[#059669] bg-emerald-50/70"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center text-white"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon name={cat.icon} className="w-4 h-4" />
                      </span>
                      <span className="mt-1 text-[11px] font-medium text-slate-700 line-clamp-1">
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Chọn ví nguồn / ví đích */}
          <div className={`grid gap-2.5 ${type === "transfer" ? "grid-cols-2" : "grid-cols-1"}`}>
            <div className="space-y-1">
              <label
                htmlFor="tx-wallet-from"
                className="block text-[12px] font-semibold text-slate-600"
              >
                {type === "income"
                  ? "Ví nhận tiền"
                  : type === "transfer"
                    ? "Từ ví"
                    : type === "adjustment"
                      ? "Ví điều chỉnh"
                      : "Ví thanh toán"}
              </label>
              <select
                id="tx-wallet-from"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] font-medium text-slate-800 focus:border-[#059669] focus:outline-none"
              >
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                    {w.isDefault ? " (Mặc định)" : ""}
                  </option>
                ))}
              </select>
            </div>

            {type === "transfer" && (
              <div className="space-y-1">
                <label
                  htmlFor="tx-wallet-to"
                  className="block text-[12px] font-semibold text-slate-600"
                >
                  Đến ví
                </label>
                <select
                  id="tx-wallet-to"
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] font-medium text-slate-800 focus:border-[#059669] focus:outline-none"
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

          {/* Ghi chú & Ngày phát sinh */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="tx-note-input"
                className="block text-[12px] font-semibold text-slate-600"
              >
                Ghi chú
              </label>
              <input
                id="tx-note-input"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: Cơm trưa, Cafe..."
                maxLength={200}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-900 focus:border-[#059669] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="tx-date-input"
                className="block text-[12px] font-semibold text-slate-600"
              >
                Ngày
              </label>
              <input
                id="tx-date-input"
                type="date"
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-900 focus:border-[#059669] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

        </form>

        {/* Chân hộp thoại cố định kèm đệm đáy an toàn tránh thanh điều hướng Android */}
        <div className="shrink-0 border-t border-slate-100 bg-white px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+48px)] sm:pb-5 space-y-2">
          {error && (
            <p role="alert" className="text-[12px] font-medium text-rose-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            form="tx-composer-form"
            className="w-full rounded-2xl bg-[#059669] hover:bg-[#047857] py-3 text-[14px] font-bold text-white transition-colors cursor-pointer"
          >
            {editingTransaction ? "Cập nhật giao dịch" : "Lưu giao dịch"}
          </button>
        </div>
      </div>
    </div>
  );
};

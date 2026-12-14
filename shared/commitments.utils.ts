import type {
  CommitmentDueItem,
  LedgerTransaction,
  RecurringCommitment,
  WalletAccount,
} from "./ledger.types.js";

/** Thứ tự ưu tiên hiển thị các trạng thái đến hạn của khoản cam kết định kỳ */
const URGENCY_ORDER: Record<CommitmentDueItem["urgency"], number> = {
  overdue: 0,
  due_soon: 1,
  upcoming: 2,
  no_balance: 3,
  paid: 4,
};

/**
 * Tính số dư tức thời tất định của từng ví từ `initialBalance` và danh sách giao dịch chưa xóa.
 * Hàm thuần dùng chung cho cả Frontend Vite và Backend Vercel Serverless (Node ESM).
 *
 * @param wallets - Danh sách ví tài khoản
 * @param transactions - Danh sách giao dịch Thu / Chi / Chuyển ví
 * @returns Bản đồ `walletId -> số dư hiện tại (VND)`
 */
export function computeWalletBalancesShared(
  wallets: WalletAccount[],
  transactions: LedgerTransaction[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const w of wallets) {
    if (!w.deletedAt) {
      balances[w.id] = Math.round(w.initialBalance);
    }
  }

  for (const tx of transactions) {
    if (tx.deletedAt) continue;
    const amt = Math.round(tx.amount);
    const fee = Math.round(tx.fee || 0);

    if (tx.type === "income") {
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] += amt;
      }
    } else if (tx.type === "expense") {
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] -= amt;
      }
    } else if (tx.type === "transfer") {
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] -= amt + fee;
      }
      if (tx.toAccountId && balances[tx.toAccountId] !== undefined) {
        balances[tx.toAccountId] += amt;
      }
    } else if (tx.type === "adjustment") {
      // Giao dịch điều chỉnh số dư: adj_minus trừ bớt, ngược lại cộng thêm vào số dư ví
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] += tx.categoryId === "adj_minus" ? -amt : amt;
      }
    }
  }

  return balances;
}

/**
 * Đánh giá trạng thái đến hạn trong tháng cho danh sách khoản cam kết định kỳ
 * (Trả góp có kỳ hạn, Trả sau biến động PayLater, Chi phí cố định hàng tháng).
 *
 * @param options - Tham số gồm danh sách cam kết, số dư ví, ngày tham chiếu và số ngày nhắc trước
 * @returns Danh sách `CommitmentDueItem` đã sắp xếp theo mức độ khẩn cấp tăng dần
 */
export function evaluateCommitmentsForDate(options: {
  commitments: RecurringCommitment[];
  walletBalances: Record<string, number>;
  referenceDate?: Date;
  leadDays?: number;
}): CommitmentDueItem[] {
  const {
    commitments,
    walletBalances,
    referenceDate = new Date(),
    leadDays = 3,
  } = options;

  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1;
  const todayDay = referenceDate.getDate();
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const daysInMonth = new Date(year, month, 0).getDate();

  const items: CommitmentDueItem[] = [];

  for (const c of commitments) {
    if (c.deletedAt || !c.isActive) continue;

    const clampedDueDay = Math.min(Math.max(1, Math.round(c.dueDay || 1)), daysInMonth);
    const daysUntilDue = clampedDueDay - todayDay;

    let amountDue = Math.max(0, Math.round(c.amount || 0));
    let remainingTerms: number | undefined;
    let remainingPrincipal: number | undefined;
    let totalAmount: number | undefined;
    let paidAmount: number | undefined;
    let isCompletedAllTerms = false;
    let isPaidForMonth = c.lastPaidMonth === monthKey;
    let urgency: CommitmentDueItem["urgency"];

    if (c.kind === "installment") {
      const totalTerms = Math.max(0, Math.round(c.totalTerms ?? 0));
      const paidTerms = Math.max(0, Math.round(c.paidTerms ?? 0));
      if (totalTerms > 0) {
        isCompletedAllTerms = paidTerms >= totalTerms;
        remainingTerms = Math.max(0, totalTerms - paidTerms);
        remainingPrincipal = remainingTerms * amountDue;
        if (isCompletedAllTerms) {
          amountDue = 0;
        }
      }
      isPaidForMonth = isCompletedAllTerms || c.lastPaidMonth === monthKey;
      urgency = isPaidForMonth
        ? "paid"
        : daysUntilDue < 0
          ? "overdue"
          : daysUntilDue <= leadDays
            ? "due_soon"
            : "upcoming";
    } else if (c.kind === "personal_debt") {
      totalAmount = Math.max(0, Math.round(c.amount || 0));
      const targetBal = c.targetAccountId
        ? (walletBalances[c.targetAccountId] ?? -totalAmount)
        : -totalAmount;
      const remaining = targetBal < 0 ? Math.abs(Math.round(targetBal)) : 0;
      amountDue = remaining;
      remainingPrincipal = remaining;
      paidAmount = Math.max(0, totalAmount - remaining);
      isCompletedAllTerms = remaining <= 0;
      isPaidForMonth = isCompletedAllTerms;
      urgency = isCompletedAllTerms ? "paid" : "upcoming";
    } else if (c.kind === "lending") {
      totalAmount = Math.max(0, Math.round(c.amount || 0));
      const targetBal = c.targetAccountId
        ? (walletBalances[c.targetAccountId] ?? totalAmount)
        : totalAmount;
      const remaining = targetBal > 0 ? Math.round(targetBal) : 0;
      amountDue = remaining;
      remainingPrincipal = remaining;
      paidAmount = Math.max(0, totalAmount - remaining);
      isCompletedAllTerms = remaining <= 0;
      isPaidForMonth = isCompletedAllTerms;
      urgency = isCompletedAllTerms ? "paid" : "upcoming";
    } else if (c.kind === "revolving_credit") {
      const targetBal = c.targetAccountId ? (walletBalances[c.targetAccountId] ?? 0) : 0;
      amountDue = targetBal < 0 ? Math.abs(Math.round(targetBal)) : 0;
      urgency = isPaidForMonth
        ? "paid"
        : amountDue <= 0
          ? "no_balance"
          : daysUntilDue < 0
            ? "overdue"
            : daysUntilDue <= leadDays
              ? "due_soon"
              : "upcoming";
    } else {
      urgency = isPaidForMonth
        ? "paid"
        : daysUntilDue < 0
          ? "overdue"
          : daysUntilDue <= leadDays
            ? "due_soon"
            : "upcoming";
    }

    items.push({
      commitment: c,
      amountDue,
      remainingTerms,
      remainingPrincipal,
      totalAmount,
      paidAmount,
      effectiveDueDay: clampedDueDay,
      daysUntilDue,
      isPaidForMonth,
      isCompletedAllTerms,
      urgency,
    });
  }

  return items.sort((a, b) => {
    const orderDiff = URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency];
    if (orderDiff !== 0) return orderDiff;
    return a.daysUntilDue - b.daysUntilDue;
  });
}

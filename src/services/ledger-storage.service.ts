import type {
  AnalyticsPeriod,
  AppCloudSettings,
  BudgetStatus,
  CategoryBreakdownItem,
  CategoryItem,
  CommitmentKind,
  LedgerSnapshot,
  LedgerTransaction,
  MonthlyBudget,
  MonthlyCashflowSummary,
  NetWorthSummary,
  RecurringCommitment,
  TransactionType,
  WalletAccount,
  WalletKind,
} from "../../shared/ledger.types";
import type { PlatformAdapter } from "../adapters/platform.adapter";
import { expenseEnv } from "../config/env";
import { toLocalDateKey, toMonthKey } from "../utils/currency";

const SNAPSHOT_KEY = "ledger_snapshot_v1";
const CLOUD_SETTINGS_KEY = "cloud_settings_v1";

export const MAX_NOTE_LENGTH = 200;
export const MAX_AMOUNT_VND = 100_000_000_000;

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/**
 * Bộ ví và danh mục mặc định gọn gàng, sát thói quen sử dụng hàng ngày tại Việt Nam.
 */
export function createDefaultSeedSnapshot(nowIso: string = new Date().toISOString()): LedgerSnapshot {
  const today = toLocalDateKey(new Date(nowIso));
  const currentMonth = toMonthKey(new Date(nowIso));

  const wallets: WalletAccount[] = [
    {
      id: "wallet_mb",
      name: "MB Bank",
      kind: "bank_ewallet",
      initialBalance: 5_000_000,
      icon: "landmark",
      color: "#0284C7",
      isDefault: true,
      excludeFromTotal: false,
      isArchived: false,
      updatedAt: nowIso,
    },
    {
      id: "wallet_cash",
      name: "Tiền mặt",
      kind: "cash",
      initialBalance: 650_000,
      icon: "banknote",
      color: "#059669",
      isDefault: false,
      excludeFromTotal: false,
      isArchived: false,
      updatedAt: nowIso,
    },
    {
      id: "wallet_zalopay",
      name: "ZaloPay",
      kind: "bank_ewallet",
      initialBalance: 350_000,
      icon: "wallet",
      color: "#0068FF",
      isDefault: false,
      excludeFromTotal: false,
      isArchived: false,
      updatedAt: nowIso,
    },
    {
      id: "wallet_spay",
      name: "Shopee PayLater",
      kind: "credit",
      initialBalance: -950_000,
      icon: "credit-card",
      color: "#EA580C",
      isDefault: false,
      excludeFromTotal: false,
      isArchived: false,
      updatedAt: nowIso,
    },
    {
      id: "wallet_fund",
      name: "Quỹ chung",
      kind: "bank_ewallet",
      initialBalance: 2_500_000,
      icon: "piggy-bank",
      color: "#7C3AED",
      isDefault: false,
      excludeFromTotal: true,
      isArchived: false,
      updatedAt: nowIso,
    },
  ];

  const categories: CategoryItem[] = [
    { id: "cat_food", name: "Ăn uống", type: "expense", icon: "utensils", color: "#F97316", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_coffee", name: "Cafe & Đồ uống", type: "expense", icon: "coffee", color: "#B45309", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_transport", name: "Di chuyển", type: "expense", icon: "car", color: "#0284C7", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_shopping", name: "Mua sắm", type: "expense", icon: "shopping-bag", color: "#EC4899", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_family", name: "Gia đình & Hóa đơn", type: "expense", icon: "home", color: "#16A34A", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_work", name: "Học tập & Công việc", type: "expense", icon: "briefcase", color: "#4F46E5", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_personal", name: "Cá nhân", type: "expense", icon: "sparkles", color: "#8B5CF6", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_gift", name: "Hiếu hỉ & Đóng góp", type: "expense", icon: "heart-handshake", color: "#E11D48", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_reserve", name: "Dự phòng", type: "expense", icon: "shield", color: "#0D9488", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_lend", name: "Cho mượn", type: "expense", icon: "banknote", color: "#EA580C", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_salary", name: "Lương", type: "income", icon: "wallet", color: "#059669", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_bonus", name: "Thưởng & Phụ cấp", type: "income", icon: "trending-up", color: "#0EA5E9", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_collect_debt", name: "Thu nợ", type: "income", icon: "banknote", color: "#059669", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_borrow", name: "Đi vay / Mượn tiền", type: "income", icon: "credit-card", color: "#DC2626", isSystem: true, isArchived: false, updatedAt: nowIso },
    { id: "cat_other_in", name: "Thu khác", type: "income", icon: "gift", color: "#8B5CF6", isSystem: true, isArchived: false, updatedAt: nowIso },
  ];

  const transactions: LedgerTransaction[] = [
    {
      id: "tx_seed_income",
      type: "income",
      amount: 10_000_000,
      accountId: "wallet_mb",
      categoryId: "cat_salary",
      note: "Lương tháng",
      occurredOn: today,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "tx_seed_dinner",
      type: "expense",
      amount: 80_000,
      accountId: "wallet_cash",
      categoryId: "cat_food",
      note: "Ăn tối",
      occurredOn: today,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "tx_seed_transfer",
      type: "transfer",
      amount: 500_000,
      accountId: "wallet_mb",
      toAccountId: "wallet_spay",
      note: "Trả một phần Shopee PayLater",
      occurredOn: today,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const budgets: MonthlyBudget[] = [
    {
      id: `budget_${currentMonth}`,
      monthKey: currentMonth,
      amount: 8_000_000,
      updatedAt: nowIso,
    },
  ];

  return { wallets, categories, transactions, budgets, commitments: [] };
}

/**
 * Hợp nhất hai mảng thực thể có `id` và `updatedAt` theo quy tắc Last-Write-Wins (LWW).
 * Bản ghi có mốc `updatedAt` mới hơn sẽ thắng (bao gồm cả trạng thái xóa mềm `deletedAt`).
 */
export function mergeEntitiesLww<T extends { id: string; updatedAt: string }>(
  localItems: T[],
  remoteItems: T[]
): T[] {
  const merged = new Map<string, T>();
  for (const item of localItems) {
    merged.set(item.id, item);
  }
  for (const remote of remoteItems) {
    const existing = merged.get(remote.id);
    if (!existing || remote.updatedAt > existing.updatedAt) {
      merged.set(remote.id, remote);
    }
  }
  return Array.from(merged.values());
}

/**
 * Hợp nhất toàn bộ hai bản chụp Sổ Thu Chi (cục bộ và đám mây Turso).
 */
export function mergeSnapshotsLww(
  local: LedgerSnapshot,
  remote: LedgerSnapshot
): LedgerSnapshot {
  return {
    wallets: mergeEntitiesLww(local.wallets, remote.wallets),
    categories: mergeEntitiesLww(local.categories, remote.categories),
    transactions: mergeEntitiesLww(local.transactions, remote.transactions),
    budgets: mergeEntitiesLww(local.budgets, remote.budgets),
    commitments: mergeEntitiesLww(local.commitments ?? [], remote.commitments ?? []),
  };
}

/**
 * Tính số dư tức thời tất định của từng ví từ `initialBalance` + toàn bộ giao dịch chưa xóa.
 *
 * @param wallets - Danh sách ví
 * @param transactions - Danh sách giao dịch
 * @returns Bản đồ `walletId -> số dư hiện tại (VND)`
 */
export function computeWalletBalances(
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
 * Xác định một giao dịch chuyển khoản có phải là lệnh Trả nợ / Trả góp hay không:
 * tiền đi từ ví chi tiêu thông thường sang ví tín dụng / nợ (`toWallet.kind === "credit"`).
 * Chuyển sang ví chi tiêu khác (vd MB -> ZaloPay) hoặc sang quỹ ngoài (vd MB -> Viettel) trả về `false`.
 */
export function isDebtRepaymentTransfer(
  tx: LedgerTransaction,
  walletMap: ReadonlyMap<string, WalletAccount>
): boolean {
  if (tx.type !== "transfer" || !tx.toAccountId) return false;
  const toWallet = walletMap.get(tx.toAccountId);
  const fromWallet = walletMap.get(tx.accountId);
  return toWallet?.kind === "credit" && fromWallet?.kind !== "credit";
}

/**
 * Xác định lệnh chuyển khoản đi cất tích lũy:
 * tiền đi từ ví chi tiêu thông thường sang ví ngoài tổng (`toWallet.excludeFromTotal === true`, vd MB -> Viettel).
 */
export function isSavingsOutflowTransfer(
  tx: LedgerTransaction,
  walletMap: ReadonlyMap<string, WalletAccount>
): boolean {
  if (tx.type !== "transfer" || !tx.toAccountId) return false;
  const fromWallet = walletMap.get(tx.accountId);
  const toWallet = walletMap.get(tx.toAccountId);
  return (
    Boolean(toWallet?.excludeFromTotal) &&
    !fromWallet?.excludeFromTotal &&
    fromWallet?.kind !== "credit"
  );
}

/**
 * Xác định lệnh rút tiền từ ví cất tích lũy (`excludeFromTotal === true`) quay lại ví chi tiêu thông thường.
 */
export function isSavingsInflowTransfer(
  tx: LedgerTransaction,
  walletMap: ReadonlyMap<string, WalletAccount>
): boolean {
  if (tx.type !== "transfer" || !tx.toAccountId) return false;
  const fromWallet = walletMap.get(tx.accountId);
  const toWallet = walletMap.get(tx.toAccountId);
  return (
    Boolean(fromWallet?.excludeFromTotal) &&
    !toWallet?.excludeFromTotal &&
    toWallet?.kind !== "credit"
  );
}

/**
 * Tính dòng tiền Thu (đã trừ cất tích lũy) / Chi (+ Trả nợ) / Chênh lệch của riêng 1 tháng (`YYYY-MM`).
 * - `totalIncome` = `grossIncome` (thu vào ví chi tiêu) - `savingsOutflow` (chuyển sang ví `excludeFromTotal`).
 * - `totalExpense` = `directExpense` (`expense`) + `debtRepayment` (chuyển khoản trả nợ vào ví `credit`).
 * - Chuyển nội bộ giữa các ví chi tiêu (vd `MB -> ZaloPay`) giữ nguyên, không làm đổi Thu hay Chi.
 */
export function computeMonthlyCashflow(
  transactions: LedgerTransaction[],
  monthKey: string,
  wallets: WalletAccount[] = []
): MonthlyCashflowSummary {
  const walletMap = new Map(wallets.map((w) => [w.id, w]));
  let grossIncome = 0;
  let savingsOutflow = 0;
  let directExpense = 0;
  let debtRepayment = 0;
  let transactionCount = 0;

  for (const tx of transactions) {
    if (tx.deletedAt || !tx.occurredOn.startsWith(monthKey)) continue;
    transactionCount += 1;
    if (tx.type === "income") {
      // Nếu có danh sách ví, chỉ tính thu nhập chảy vào nhóm ví chi tiêu (không tính tiền đổ thẳng vào quỹ giữ hộ)
      if (wallets.length === 0 || !walletMap.get(tx.accountId)?.excludeFromTotal) {
        grossIncome += Math.round(tx.amount);
      }
    } else if (tx.type === "expense") {
      // Giao dịch chi lẻ bằng ví tín dụng/trả sau chỉ làm tăng dư nợ ví đó,
      // chỉ tính vào thực chi khi người dùng chuyển khoản trả nợ vào ví credit
      const isCreditExpense =
        wallets.length > 0 && walletMap.get(tx.accountId)?.kind === "credit";
      if (!isCreditExpense) {
        directExpense += Math.round(tx.amount);
      }
    } else if (wallets.length > 0) {
      if (isDebtRepaymentTransfer(tx, walletMap)) {
        debtRepayment += Math.round(tx.amount) + Math.round(tx.fee || 0);
      } else if (isSavingsOutflowTransfer(tx, walletMap)) {
        savingsOutflow += Math.round(tx.amount) + Math.round(tx.fee || 0);
      } else if (isSavingsInflowTransfer(tx, walletMap)) {
        savingsOutflow -= Math.round(tx.amount);
      }
    }
  }

  const totalIncome = grossIncome - savingsOutflow;
  const totalExpense = directExpense + debtRepayment;

  return {
    monthKey,
    totalIncome,
    grossIncome,
    savingsOutflow,
    totalExpense,
    directExpense,
    debtRepayment,
    netCashflow: totalIncome - totalExpense,
    transactionCount,
  };
}

/**
 * Tính Tài sản có, Nợ phải trả và Tài sản ròng (tôn trọng cờ `excludeFromTotal`).
 */
export function computeNetWorth(
  wallets: WalletAccount[],
  balances: Record<string, number>
): NetWorthSummary {
  let totalAssets = 0;
  let totalLiabilities = 0;
  let excludedTotal = 0;

  for (const w of wallets) {
    if (w.deletedAt || w.isArchived) continue;
    const bal = balances[w.id] ?? w.initialBalance;

    if (w.excludeFromTotal) {
      excludedTotal += bal;
      continue;
    }

    if (bal >= 0) {
      totalAssets += bal;
    } else {
      totalLiabilities += Math.abs(bal);
    }
  }

  return {
    totalAssets,
    totalLiabilities,
    netWorth: totalAssets - totalLiabilities,
    excludedTotal,
  };
}

/**
 * Tính tỷ trọng danh mục trong kỳ thống kê (`week` | `month` | `year` | `custom`).
 * Khi `type === "expense"` và có truyền `wallets`, các lệnh chuyển khoản trả nợ vào ví `credit`
 * sẽ được gom thành nhóm "Trả nợ & Trả góp" để tổng chi biểu đồ khớp 100% với Dòng tiền tháng.
 */
export function computeCategoryBreakdown(options: {
  transactions: LedgerTransaction[];
  categories: CategoryItem[];
  wallets?: WalletAccount[];
  type: "expense" | "income";
  period: AnalyticsPeriod;
  monthKey: string;
  customStart?: string;
  customEnd?: string;
  referenceDate?: Date;
}): CategoryBreakdownItem[] {
  const {
    transactions,
    categories,
    wallets = [],
    type,
    period,
    monthKey,
    customStart,
    customEnd,
    referenceDate = new Date(),
  } = options;

  const yearPrefix = monthKey.slice(0, 4);

  // Xác định khung 7 ngày gần nhất cho chế độ "Tuần"
  const weekStartDate = new Date(referenceDate);
  weekStartDate.setDate(weekStartDate.getDate() - 6);
  const weekStartKey = toLocalDateKey(weekStartDate);
  const weekEndKey = toLocalDateKey(referenceDate);

  const catMap = new Map<string, CategoryItem>();
  for (const c of categories) {
    catMap.set(c.id, c);
  }
  const walletMap = new Map(wallets.map((w) => [w.id, w]));

  const totals = new Map<string, { amount: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.deletedAt) continue;

    const isCreditExpense =
      type === "expense" &&
      tx.type === "expense" &&
      wallets.length > 0 &&
      walletMap.get(tx.accountId)?.kind === "credit";
    if (isCreditExpense) continue;

    const isDebtRepay =
      type === "expense" &&
      wallets.length > 0 &&
      isDebtRepaymentTransfer(tx, walletMap);
    if (tx.type !== type && !isDebtRepay) continue;

    let inRange = false;
    if (period === "month") {
      inRange = tx.occurredOn.startsWith(monthKey);
    } else if (period === "year") {
      inRange = tx.occurredOn.startsWith(yearPrefix);
    } else if (period === "week") {
      inRange = tx.occurredOn >= weekStartKey && tx.occurredOn <= weekEndKey;
    } else if (period === "custom") {
      const startOk = !customStart || tx.occurredOn >= customStart;
      const endOk = !customEnd || tx.occurredOn <= customEnd;
      inRange = startOk && endOk;
    }

    if (!inRange) continue;

    const key = isDebtRepay ? "debt_repayment" : tx.categoryId || "uncategorized";
    const entryAmount = isDebtRepay
      ? Math.round(tx.amount) + Math.round(tx.fee || 0)
      : Math.round(tx.amount);
    const entry = totals.get(key) ?? { amount: 0, count: 0 };
    entry.amount += entryAmount;
    entry.count += 1;
    totals.set(key, entry);
    grandTotal += entryAmount;
  }

  if (grandTotal === 0) return [];

  return Array.from(totals.entries())
    .map(([categoryId, data]) => {
      if (categoryId === "debt_repayment" && !catMap.has(categoryId)) {
        return {
          categoryId,
          categoryName: "Trả nợ & Trả góp",
          icon: "credit-card",
          color: "#E11D48",
          amount: data.amount,
          percentage: Number(((data.amount / grandTotal) * 100).toFixed(1)),
          count: data.count,
        };
      }
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        categoryName: cat?.name ?? "Khác",
        icon: cat?.icon ?? "tag",
        color: cat?.color ?? "#64748B",
        amount: data.amount,
        percentage: Number(((data.amount / grandTotal) * 100).toFixed(1)),
        count: data.count,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Lọc danh sách giao dịch chi tiết khớp với 1 mục trên biểu đồ Phân tích (hoặc "__all__" cho toàn bộ kỳ).
 */
export function filterTransactionsForCategoryBreakdown(options: {
  transactions: LedgerTransaction[];
  wallets?: WalletAccount[];
  type: "expense" | "income";
  period: AnalyticsPeriod;
  monthKey: string;
  categoryId: string;
  customStart?: string;
  customEnd?: string;
  referenceDate?: Date;
}): LedgerTransaction[] {
  const {
    transactions,
    wallets = [],
    type,
    period,
    monthKey,
    categoryId,
    customStart,
    customEnd,
    referenceDate = new Date(),
  } = options;

  const yearPrefix = monthKey.slice(0, 4);
  const weekStartDate = new Date(referenceDate);
  weekStartDate.setDate(weekStartDate.getDate() - 6);
  const weekStartKey = toLocalDateKey(weekStartDate);
  const weekEndKey = toLocalDateKey(referenceDate);
  const walletMap = new Map(wallets.map((w) => [w.id, w]));

  return transactions
    .filter((tx) => {
      if (tx.deletedAt) return false;

      const isCreditExpense =
        type === "expense" &&
        tx.type === "expense" &&
        wallets.length > 0 &&
        walletMap.get(tx.accountId)?.kind === "credit";
      if (isCreditExpense) return false;

      const isDebtRepay =
        type === "expense" &&
        wallets.length > 0 &&
        isDebtRepaymentTransfer(tx, walletMap);
      if (tx.type !== type && !isDebtRepay) return false;

      let inRange = false;
      if (period === "month") {
        inRange = tx.occurredOn.startsWith(monthKey);
      } else if (period === "year") {
        inRange = tx.occurredOn.startsWith(yearPrefix);
      } else if (period === "week") {
        inRange = tx.occurredOn >= weekStartKey && tx.occurredOn <= weekEndKey;
      } else if (period === "custom") {
        const startOk = !customStart || tx.occurredOn >= customStart;
        const endOk = !customEnd || tx.occurredOn <= customEnd;
        inRange = startOk && endOk;
      }
      if (!inRange) return false;

      if (categoryId === "__all__") return true;
      const key = isDebtRepay ? "debt_repayment" : tx.categoryId || "uncategorized";
      return key === categoryId;
    })
    .sort((a, b) => {
      if (a.occurredOn !== b.occurredOn) {
        return b.occurredOn.localeCompare(a.occurredOn);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
}

/**
 * Lọc toàn bộ giao dịch chưa xóa liên quan trực tiếp đến một ví (chi, thu, chuyển đi, chuyển đến).
 */
export function filterTransactionsForWallet(
  transactions: LedgerTransaction[],
  walletId: string
): LedgerTransaction[] {
  return transactions
    .filter(
      (tx) =>
        !tx.deletedAt &&
        (tx.accountId === walletId ||
          (tx.type === "transfer" && tx.toAccountId === walletId))
    )
    .sort((a, b) => {
      if (a.occurredOn !== b.occurredOn) {
        return b.occurredOn.localeCompare(a.occurredOn);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
}

/**
 * Tính trạng thái Ngân sách tháng và mức chi an toàn mỗi ngày còn lại (tính gồm Chi tiêu + Trả nợ).
 */
export function computeBudgetStatus(
  budgets: MonthlyBudget[],
  transactions: LedgerTransaction[],
  monthKey: string,
  referenceDate: Date = new Date(),
  wallets: WalletAccount[] = []
): BudgetStatus {
  const activeBudgets = budgets.filter((b) => !b.deletedAt);
  const specific = activeBudgets.find((b) => b.monthKey === monthKey);
  const fallback = activeBudgets.find((b) => b.monthKey === "default");
  const cashflow = computeMonthlyCashflow(transactions, monthKey, wallets);
  const configuredLimit = specific?.amount ?? fallback?.amount ?? 0;
  // Khi chưa đặt hạn mức thủ công cho tháng, tự lấy ngân sách thu nhập thực dùng (đã trừ cất tích lũy)
  const limit = configuredLimit > 0 ? configuredLimit : Math.max(0, cashflow.totalIncome);
  const spent = cashflow.totalExpense;
  const remaining = limit - spent;
  const percentUsed =
    limit > 0 ? Number(((spent / limit) * 100).toFixed(1)) : 0;

  const [y, m] = monthKey.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const isCurrentMonth = toMonthKey(referenceDate) === monthKey;
  const daysLeftInMonth = isCurrentMonth
    ? Math.max(1, daysInMonth - referenceDate.getDate() + 1)
    : daysInMonth;

  const safeDailySpend =
    remaining > 0 ? Math.floor(remaining / daysLeftInMonth) : 0;

  return {
    monthKey,
    limit,
    spent,
    remaining,
    percentUsed,
    daysLeftInMonth,
    safeDailySpend,
  };
}

/**
 * Xuất danh sách giao dịch sang chuỗi CSV có UTF-8 BOM để mở trực tiếp bằng Excel không lỗi tiếng Việt.
 */
export function exportTransactionsToCsv(snapshot: LedgerSnapshot): string {
  const walletMap = new Map(snapshot.wallets.map((w) => [w.id, w.name]));
  const catMap = new Map(snapshot.categories.map((c) => [c.id, c.name]));

  const escapeCsv = (value: string): string => {
    const safe = value.replace(/"/g, '""');
    return /[",\n]/.test(safe) ? `"${safe}"` : safe;
  };

  const rows = [
    ["Ngày", "Loại", "Danh mục", "Ví nguồn", "Ví đích", "Số tiền (VND)", "Ghi chú"].join(","),
  ];

  const activeTx = snapshot.transactions
    .filter((t) => !t.deletedAt)
    .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));

  for (const tx of activeTx) {
    const typeLabel =
      tx.type === "income"
        ? "Thu nhập"
        : tx.type === "expense"
          ? "Chi tiêu"
          : "Chuyển ví";
    rows.push(
      [
        tx.occurredOn,
        typeLabel,
        escapeCsv(tx.categoryId ? catMap.get(tx.categoryId) || "" : "Chuyển khoản"),
        escapeCsv(walletMap.get(tx.accountId) || ""),
        escapeCsv(tx.toAccountId ? walletMap.get(tx.toAccountId) || "" : ""),
        String(tx.amount),
        escapeCsv(tx.note),
      ].join(",")
    );
  }

  return `\uFEFF${rows.join("\n")}`;
}

/**
 * Dịch vụ lưu trữ Local-First trên `NativeStorage` / `localStorage` cho Sổ Thu Chi.
 */
export class LedgerStorageService {
  private readonly adapter: PlatformAdapter;

  constructor(adapter: PlatformAdapter) {
    this.adapter = adapter;
  }

  /**
   * Đọc toàn bộ bản chụp dữ liệu cục bộ; tự khởi tạo dữ liệu mẫu gọn nhẹ nếu lần đầu mở app.
   */
  async loadOrSeedSnapshot(): Promise<LedgerSnapshot> {
    const stored = await this.adapter.getStorageItem<Partial<LedgerSnapshot>>(SNAPSHOT_KEY);
    if (
      stored &&
      Array.isArray(stored.wallets) &&
      Array.isArray(stored.categories) &&
      Array.isArray(stored.transactions)
    ) {
      return {
        wallets: stored.wallets,
        categories: stored.categories,
        transactions: stored.transactions,
        budgets: Array.isArray(stored.budgets) ? stored.budgets : [],
        commitments: Array.isArray(stored.commitments) ? stored.commitments : [],
      };
    }

    const seeded = createDefaultSeedSnapshot();
    await this.saveSnapshot(seeded);
    return seeded;
  }

  async saveSnapshot(snapshot: LedgerSnapshot): Promise<void> {
    await this.adapter.setStorageItem(SNAPSHOT_KEY, snapshot);
  }

  /**
   * Thêm mới hoặc cập nhật một giao dịch (kiểm tra số tiền nguyên dương, ví hợp lệ).
   */
  async upsertTransaction(
    snapshot: LedgerSnapshot,
    input: {
      id?: string;
      type: TransactionType;
      amount: number;
      accountId: string;
      toAccountId?: string;
      fee?: number;
      categoryId?: string;
      note: string;
      occurredOn: string;
    }
  ): Promise<LedgerSnapshot> {
    const amount = Math.round(input.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT_VND) {
      throw new Error("Số tiền giao dịch phải lớn hơn 0 và nằm trong giới hạn hợp lệ.");
    }
    if (!input.accountId) {
      throw new Error("Vui lòng chọn ví thanh toán.");
    }
    if (input.type === "transfer") {
      if (!input.toAccountId || input.toAccountId === input.accountId) {
        throw new Error("Ví đích chuyển khoản phải khác ví nguồn.");
      }
    }

    const now = new Date().toISOString();
    const cleanNote = input.note.trim().slice(0, MAX_NOTE_LENGTH);

    const existing = input.id
      ? snapshot.transactions.find((t) => t.id === input.id)
      : undefined;

    const record: LedgerTransaction = {
      id: existing?.id ?? generateId("tx"),
      type: input.type,
      amount,
      accountId: input.accountId,
      toAccountId: input.type === "transfer" ? input.toAccountId : undefined,
      fee: input.type === "transfer" ? Math.max(0, Math.round(input.fee || 0)) : undefined,
      categoryId: input.type === "transfer" ? undefined : input.categoryId,
      note: cleanNote,
      occurredOn: input.occurredOn || toLocalDateKey(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const nextTransactions = existing
      ? snapshot.transactions.map((t) => (t.id === record.id ? record : t))
      : [record, ...snapshot.transactions];

    // Tự động khớp tiến độ khoản trả góp / trả sau khi thêm mới lệnh chuyển khoản vào ví nợ
    let nextCommitments = snapshot.commitments ?? [];
    if (!existing && record.type === "transfer" && record.toAccountId) {
      const monthKey = record.occurredOn.slice(0, 7);
      nextCommitments = nextCommitments.map((c) => {
        if (
          c.deletedAt ||
          !c.isActive ||
          (c.kind !== "installment" && c.kind !== "revolving_credit") ||
          c.targetAccountId !== record.toAccountId ||
          c.lastPaidMonth === monthKey
        ) {
          return c;
        }
        const nextPaidTerms =
          c.kind === "installment"
            ? c.totalTerms && c.totalTerms > 0
              ? Math.min(c.totalTerms, (c.paidTerms ?? 0) + 1)
              : (c.paidTerms ?? 0) + 1
            : c.paidTerms;
        return {
          ...c,
          paidTerms: nextPaidTerms,
          lastPaidMonth: monthKey,
          updatedAt: now,
        };
      });
    }

    const next = {
      ...snapshot,
      transactions: nextTransactions,
      commitments: nextCommitments,
    };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Xóa mềm giao dịch (gắn `deletedAt`) để đồng bộ xóa chuẩn xác lên Turso Cloud.
   */
  async softDeleteTransaction(
    snapshot: LedgerSnapshot,
    txId: string
  ): Promise<LedgerSnapshot> {
    const now = new Date().toISOString();
    const nextTransactions = snapshot.transactions.map((tx) =>
      tx.id === txId ? { ...tx, deletedAt: now, updatedAt: now } : tx
    );
    const next = { ...snapshot, transactions: nextTransactions };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Thêm hoặc cập nhật thông tin ví / tài khoản (hỗ trợ ghim mặc định, cờ không tính vào tổng
   * và tự động ghi nhận giao dịch điều chỉnh số dư vào lịch sử nếu có `adjustTargetBalance`).
   */
  async upsertWallet(
    snapshot: LedgerSnapshot,
    input: {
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
    }
  ): Promise<LedgerSnapshot> {
    const name = input.name.trim();
    if (!name) {
      throw new Error("Tên ví không được để trống.");
    }

    const now = new Date().toISOString();
    const existing = input.id
      ? snapshot.wallets.find((w) => w.id === input.id)
      : undefined;

    // Nếu đang sửa ví kèm mục tiêu số dư mới, giữ nguyên initialBalance để phần chênh lệch được ghi vào lịch sử
    const resolvedInitialBalance =
      existing && input.adjustTargetBalance !== undefined
        ? existing.initialBalance
        : Math.round(input.initialBalance);

    const record: WalletAccount = {
      id: existing?.id ?? generateId("wallet"),
      name: name.slice(0, 48),
      kind: input.kind,
      initialBalance: resolvedInitialBalance,
      icon: input.icon || "wallet",
      color: input.color || "#059669",
      isDefault: input.isDefault,
      excludeFromTotal: input.excludeFromTotal,
      isArchived: false,
      updatedAt: now,
    };

    let nextWallets = existing
      ? snapshot.wallets.map((w) => (w.id === record.id ? record : w))
      : [...snapshot.wallets, record];

    // Nếu ví này được ghim mặc định, bỏ ghim ở các ví khác để luôn có duy nhất 1 ví mặc định
    if (record.isDefault) {
      nextWallets = nextWallets.map((w) =>
        w.id === record.id
          ? w
          : w.isDefault
            ? { ...w, isDefault: false, updatedAt: now }
            : w
      );
    }

    let nextTransactions = snapshot.transactions;
    if (existing && input.adjustTargetBalance !== undefined) {
      const balances = computeWalletBalances(nextWallets, snapshot.transactions);
      const currentBalance = balances[record.id] ?? record.initialBalance;
      const delta = Math.round(input.adjustTargetBalance) - currentBalance;
      if (delta !== 0) {
        const adjTx: LedgerTransaction = {
          id: generateId("tx"),
          type: "adjustment",
          amount: Math.abs(delta),
          accountId: record.id,
          categoryId: delta > 0 ? "adj_plus" : "adj_minus",
          note: (input.adjustNote?.trim() || "Điều chỉnh số dư ví").slice(0, MAX_NOTE_LENGTH),
          occurredOn: new Date().toLocaleDateString("en-CA"),
          createdAt: now,
          updatedAt: now,
        };
        nextTransactions = [adjTx, ...snapshot.transactions];
      }
    }

    const next = { ...snapshot, wallets: nextWallets, transactions: nextTransactions };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Điều chỉnh số dư thực tế của ví về mức `targetBalance` bằng cách ghi một giao dịch `"adjustment"`
   * vào lịch sử (không tính vào tổng thu/chi tháng).
   */
  async adjustWalletBalance(
    snapshot: LedgerSnapshot,
    input: {
      walletId: string;
      targetBalance: number;
      note?: string;
      occurredOn?: string;
    }
  ): Promise<LedgerSnapshot> {
    const wallet = snapshot.wallets.find((w) => w.id === input.walletId && !w.deletedAt);
    if (!wallet) {
      throw new Error("Không tìm thấy ví cần điều chỉnh.");
    }
    const balances = computeWalletBalances(snapshot.wallets, snapshot.transactions);
    const currentBalance = balances[wallet.id] ?? wallet.initialBalance;
    const delta = Math.round(input.targetBalance) - currentBalance;
    if (delta === 0) {
      return snapshot;
    }

    const now = new Date().toISOString();
    const adjTx: LedgerTransaction = {
      id: generateId("tx"),
      type: "adjustment",
      amount: Math.abs(delta),
      accountId: wallet.id,
      categoryId: delta > 0 ? "adj_plus" : "adj_minus",
      note: (input.note?.trim() || "Điều chỉnh số dư ví").slice(0, MAX_NOTE_LENGTH),
      occurredOn: input.occurredOn || new Date().toLocaleDateString("en-CA"),
      createdAt: now,
      updatedAt: now,
    };

    const next = { ...snapshot, transactions: [adjTx, ...snapshot.transactions] };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Xóa mềm ví / tài khoản (giữ lại ít nhất 1 ví hoạt động và tự chuyển cờ mặc định nếu cần).
   */
  async softDeleteWallet(
    snapshot: LedgerSnapshot,
    walletId: string
  ): Promise<LedgerSnapshot> {
    const activeWallets = snapshot.wallets.filter((w) => !w.deletedAt && !w.isArchived);
    if (activeWallets.length <= 1 && activeWallets.some((w) => w.id === walletId)) {
      throw new Error("Cần giữ lại ít nhất 1 ví đang hoạt động.");
    }

    const now = new Date().toISOString();
    const target = snapshot.wallets.find((w) => w.id === walletId);
    let nextWallets = snapshot.wallets.map((w) =>
      w.id === walletId
        ? { ...w, isDefault: false, deletedAt: now, updatedAt: now }
        : w
    );

    if (target?.isDefault) {
      const replacement = nextWallets.find((w) => !w.deletedAt && !w.isArchived);
      if (replacement) {
        nextWallets = nextWallets.map((w) =>
          w.id === replacement.id
            ? { ...w, isDefault: true, updatedAt: now }
            : w
        );
      }
    }

    const next = { ...snapshot, wallets: nextWallets };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Thêm mới hoặc cập nhật thông tin danh mục Thu / Chi.
   */
  async upsertCategory(
    snapshot: LedgerSnapshot,
    input: {
      id?: string;
      name: string;
      type: "expense" | "income";
      icon: string;
      color: string;
    }
  ): Promise<LedgerSnapshot> {
    const name = input.name.trim();
    if (!name) {
      throw new Error("Tên danh mục không được để trống.");
    }
    const now = new Date().toISOString();
    const existing = input.id
      ? snapshot.categories.find((c) => c.id === input.id)
      : undefined;

    const record: CategoryItem = {
      id: existing?.id ?? generateId("cat"),
      name: name.slice(0, 40),
      type: input.type,
      icon: input.icon || "tag",
      color: input.color || "#059669",
      isSystem: existing?.isSystem ?? false,
      isArchived: existing?.isArchived ?? false,
      updatedAt: now,
      deletedAt: undefined,
    };

    const nextCategories = existing
      ? snapshot.categories.map((c) => (c.id === record.id ? record : c))
      : [...snapshot.categories, record];

    const next = { ...snapshot, categories: nextCategories };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Thêm danh mục Thu hoặc Chi mới tùy chỉnh.
   */
  async addCategory(
    snapshot: LedgerSnapshot,
    input: { name: string; type: "expense" | "income"; icon: string; color: string }
  ): Promise<LedgerSnapshot> {
    return this.upsertCategory(snapshot, input);
  }

  /**
   * Xóa mềm danh mục Thu / Chi để đồng bộ xóa lên Supabase.
   */
  async softDeleteCategory(
    snapshot: LedgerSnapshot,
    categoryId: string
  ): Promise<LedgerSnapshot> {
    const now = new Date().toISOString();
    const nextCategories = snapshot.categories.map((c) =>
      c.id === categoryId ? { ...c, deletedAt: now, updatedAt: now } : c
    );
    const next = { ...snapshot, categories: nextCategories };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Ẩn hoặc hiện lại danh mục.
   */
  async toggleArchiveCategory(
    snapshot: LedgerSnapshot,
    categoryId: string
  ): Promise<LedgerSnapshot> {
    const now = new Date().toISOString();
    const nextCategories = snapshot.categories.map((c) =>
      c.id === categoryId
        ? { ...c, isArchived: !c.isArchived, updatedAt: now }
        : c
    );
    const next = { ...snapshot, categories: nextCategories };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Cập nhật hạn mức ngân sách cho một tháng cụ thể (`YYYY-MM`).
   */
  async setMonthlyBudget(
    snapshot: LedgerSnapshot,
    monthKey: string,
    amount: number
  ): Promise<LedgerSnapshot> {
    const cleanAmount = Math.max(0, Math.round(amount));
    const now = new Date().toISOString();
    const id = `budget_${monthKey}`;
    const existing = snapshot.budgets.find((b) => b.id === id || b.monthKey === monthKey);

    const record: MonthlyBudget = {
      id: existing?.id ?? id,
      monthKey,
      amount: cleanAmount,
      updatedAt: now,
    };

    const nextBudgets = existing
      ? snapshot.budgets.map((b) => (b.id === record.id ? record : b))
      : [...snapshot.budgets, record];

    const next = { ...snapshot, budgets: nextBudgets };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Thêm mới hoặc cập nhật một khoản cam kết định kỳ (Trả góp, Trả sau biến động hoặc Chi phí cố định).
   */
  async upsertCommitment(
    snapshot: LedgerSnapshot,
    input: {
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
    }
  ): Promise<LedgerSnapshot> {
    const title = input.title.trim();
    if (!title) {
      throw new Error("Tên khoản định kỳ không được để trống.");
    }
    if (!input.sourceAccountId) {
      throw new Error("Vui lòng chọn ví trích tiền thanh toán.");
    }

    const amount = Math.max(0, Math.round(input.amount || 0));
    const initialDebtAmount =
      input.initialDebtAmount && input.initialDebtAmount > 0
        ? Math.round(input.initialDebtAmount)
        : undefined;
    if (input.kind !== "revolving_credit" && amount <= 0 && !initialDebtAmount) {
      throw new Error("Số tiền định kỳ phải lớn hơn 0.");
    }

    const totalTerms =
      input.kind === "installment" && input.totalTerms && input.totalTerms > 0
        ? Math.round(input.totalTerms)
        : undefined;
    const list = snapshot.commitments ?? [];
    const existing = input.id ? list.find((c) => c.id === input.id) : undefined;
    const paidTerms =
      input.kind === "installment"
        ? Math.max(0, Math.round(input.paidTerms ?? existing?.paidTerms ?? 0))
        : undefined;

    const dueDay = Math.min(31, Math.max(1, Math.round(input.dueDay || 1)));
    const now = new Date().toISOString();

    let nextWallets = snapshot.wallets;
    let nextTransactions = snapshot.transactions;
    let resolvedTargetAccountId =
      input.kind === "fixed_expense" ? undefined : input.targetAccountId;

    // Nếu tạo mới khoản trả góp và bật tùy chọn tự tạo ví nợ riêng -> tạo ví credit mang dư nợ còn lại
    if (
      !existing &&
      input.kind === "installment" &&
      input.autoCreateDebtWallet
    ) {
      const remainingTerms =
        totalTerms && totalTerms > 0 ? Math.max(0, totalTerms - (paidTerms ?? 0)) : 1;
      const remainingDebt =
        initialDebtAmount !== undefined ? initialDebtAmount : remainingTerms * amount;
      const newWalletId = generateId("wallet");
      const debtWallet: WalletAccount = {
        id: newWalletId,
        name: `Nợ: ${title}`.slice(0, 48),
        kind: "credit",
        initialBalance: -remainingDebt,
        icon: "credit-card",
        color: "#EA580C",
        isDefault: false,
        excludeFromTotal: false,
        isArchived: false,
        updatedAt: now,
      };
      nextWallets = [...snapshot.wallets, debtWallet];
      resolvedTargetAccountId = newWalletId;
    } else if (!existing && input.kind === "personal_debt") {
      // Nợ đơn thuần: tạo ví nợ riêng với initialBalance = 0 và ghi giao dịch đầu tiên vào lịch sử để lưu dấu ngày & ghi chú
      const newWalletId = generateId("wallet");
      const debtWallet: WalletAccount = {
        id: newWalletId,
        name: `Nợ: ${title}`.slice(0, 48),
        kind: "credit",
        initialBalance: 0,
        icon: "credit-card",
        color: "#DC2626",
        isDefault: false,
        excludeFromTotal: false,
        isArchived: false,
        updatedAt: now,
      };
      nextWallets = [...snapshot.wallets, debtWallet];
      resolvedTargetAccountId = newWalletId;

      const initTx: LedgerTransaction = input.disburseFromSource
        ? {
            id: generateId("tx"),
            type: "transfer",
            amount,
            accountId: newWalletId,
            toAccountId: input.sourceAccountId,
            note: (input.note?.trim() || `Vay tiền: ${title}`).slice(0, MAX_NOTE_LENGTH),
            occurredOn: toLocalDateKey(),
            createdAt: now,
            updatedAt: now,
          }
        : {
            id: generateId("tx"),
            type: "adjustment",
            amount,
            accountId: newWalletId,
            categoryId: "adj_minus",
            note: (input.note?.trim() || `Ghi nhận nợ: ${title}`).slice(0, MAX_NOTE_LENGTH),
            occurredOn: toLocalDateKey(),
            createdAt: now,
            updatedAt: now,
          };
      nextTransactions = [initTx, ...snapshot.transactions];
    } else if (!existing && input.kind === "lending") {
      // Cho mượn: tạo ví theo dõi khoản phải thu với initialBalance = 0 và ghi nhận giao dịch đầu tiên kèm ghi chú
      const newWalletId = generateId("wallet");
      const lendingWallet: WalletAccount = {
        id: newWalletId,
        name: `Cho mượn: ${title}`.slice(0, 48),
        kind: "bank_ewallet",
        initialBalance: 0,
        icon: "banknote",
        color: "#0284C7",
        isDefault: false,
        excludeFromTotal: true,
        isArchived: false,
        updatedAt: now,
      };
      nextWallets = [...snapshot.wallets, lendingWallet];
      resolvedTargetAccountId = newWalletId;

      const initTx: LedgerTransaction = input.disburseFromSource
        ? {
            id: generateId("tx"),
            type: "transfer",
            amount,
            accountId: input.sourceAccountId,
            toAccountId: newWalletId,
            note: (input.note?.trim() || `Cho mượn: ${title}`).slice(0, MAX_NOTE_LENGTH),
            occurredOn: toLocalDateKey(),
            createdAt: now,
            updatedAt: now,
          }
        : {
            id: generateId("tx"),
            type: "adjustment",
            amount,
            accountId: newWalletId,
            categoryId: "adj_plus",
            note: (input.note?.trim() || `Ghi nhận cho mượn: ${title}`).slice(0, MAX_NOTE_LENGTH),
            occurredOn: toLocalDateKey(),
            createdAt: now,
            updatedAt: now,
          };
      nextTransactions = [initTx, ...snapshot.transactions];
    }

    if (
      (input.kind === "installment" ||
        input.kind === "personal_debt" ||
        input.kind === "lending" ||
        input.kind === "revolving_credit") &&
      (!resolvedTargetAccountId || resolvedTargetAccountId === input.sourceAccountId)
    ) {
      throw new Error("Ví nợ / trả sau / cho mượn phải khác ví nguồn thanh toán.");
    }

    const record: RecurringCommitment = {
      id: existing?.id ?? input.id ?? generateId("cmt"),
      title: title.slice(0, 80),
      kind: input.kind,
      amount: input.kind === "revolving_credit" ? 0 : amount,
      dueDay,
      sourceAccountId: input.sourceAccountId,
      targetAccountId: resolvedTargetAccountId,
      categoryId: input.kind === "fixed_expense" ? input.categoryId : undefined,
      totalTerms,
      paidTerms,
      lastPaidMonth:
        input.lastPaidMonth !== undefined
          ? input.lastPaidMonth || undefined
          : existing?.lastPaidMonth,
      note: input.note?.trim().slice(0, MAX_NOTE_LENGTH) || undefined,
      isActive: input.isActive ?? existing?.isActive ?? true,
      updatedAt: now,
    };

    const nextCommitments = existing
      ? list.map((c) => (c.id === record.id ? record : c))
      : [...list, record];

    const next = {
      ...snapshot,
      wallets: nextWallets,
      transactions: nextTransactions,
      commitments: nextCommitments,
    };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Xóa mềm một khoản cam kết định kỳ (gắn `deletedAt`) để đồng bộ xóa chuẩn xác lên Cloud.
   */
  async softDeleteCommitment(
    snapshot: LedgerSnapshot,
    commitmentId: string
  ): Promise<LedgerSnapshot> {
    const now = new Date().toISOString();
    const nextCommitments = (snapshot.commitments ?? []).map((c) =>
      c.id === commitmentId ? { ...c, deletedAt: now, updatedAt: now } : c
    );
    const next = { ...snapshot, commitments: nextCommitments };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Đặt lại trạng thái "Chưa đóng" trong tháng cho một khoản định kỳ (dùng khi cần hoàn tác đánh dấu).
   */
  async resetCommitmentMonthStatus(
    snapshot: LedgerSnapshot,
    commitmentId: string
  ): Promise<LedgerSnapshot> {
    const now = new Date().toISOString();
    const nextCommitments = (snapshot.commitments ?? []).map((c) =>
      c.id === commitmentId
        ? { ...c, lastPaidMonth: undefined, updatedAt: now }
        : c
    );
    const next = { ...snapshot, commitments: nextCommitments };
    await this.saveSnapshot(next);
    return next;
  }

  /**
   * Thực thi thanh toán 1 chạm cho một khoản định kỳ:
   * - `installment`: Tạo giao dịch Chuyển ví (`source -> target`), tăng `paidTerms` và đánh dấu `lastPaidMonth`.
   * - `revolving_credit`: Tự tính dư nợ âm hiện tại của ví trả sau, tạo Chuyển ví tất toán và đánh dấu `lastPaidMonth`.
   * - `fixed_expense`: Tạo giao dịch Chi tiêu vào đúng danh mục và đánh dấu `lastPaidMonth`.
   */
  async settleCommitment(
    snapshot: LedgerSnapshot,
    options: {
      commitmentId: string;
      customAmount?: number;
      occurredOn?: string;
      note?: string;
    }
  ): Promise<{ snapshot: LedgerSnapshot; transaction: LedgerTransaction }> {
    const list = snapshot.commitments ?? [];
    const commitment = list.find(
      (c) => c.id === options.commitmentId && !c.deletedAt && c.isActive
    );
    if (!commitment) {
      throw new Error("Không tìm thấy khoản định kỳ cần thanh toán.");
    }

    const occurredOn = options.occurredOn || toLocalDateKey();
    const monthKey = occurredOn.slice(0, 7);
    const now = new Date().toISOString();

    let txType: TransactionType = "expense";
    let txAmount = Math.round(options.customAmount ?? commitment.amount);
    let txNote = `${commitment.title} (${monthKey})`;
    let fromAccountId = commitment.sourceAccountId;
    let toAccountId: string | undefined;
    let categoryId: string | undefined = commitment.categoryId;
    let nextPaidTerms = commitment.paidTerms;

    if (commitment.kind === "installment") {
      if (!commitment.targetAccountId || commitment.targetAccountId === commitment.sourceAccountId) {
        throw new Error("Khoản trả góp thiếu ví nợ nhận tiền hợp lệ.");
      }
      txType = "transfer";
      toAccountId = commitment.targetAccountId;
      categoryId = undefined;
      const updatedPaid = (commitment.paidTerms ?? 0) + 1;
      nextPaidTerms = updatedPaid;
      txNote =
        commitment.totalTerms && commitment.totalTerms > 0
          ? `${commitment.title} (Kỳ ${updatedPaid}/${commitment.totalTerms})`
          : `${commitment.title} (${monthKey})`;
    } else if (commitment.kind === "personal_debt") {
      if (!commitment.targetAccountId || commitment.targetAccountId === commitment.sourceAccountId) {
        throw new Error("Khoản nợ thiếu ví theo dõi dư nợ hợp lệ.");
      }
      const balances = computeWalletBalances(snapshot.wallets, snapshot.transactions);
      const targetBal = balances[commitment.targetAccountId] ?? 0;
      const autoDue = targetBal < 0 ? Math.abs(targetBal) : 0;
      txAmount = Math.round(options.customAmount ?? autoDue);
      if (txAmount <= 0) {
        throw new Error("Khoản nợ này đã được trả hết.");
      }
      txType = "transfer";
      fromAccountId = commitment.sourceAccountId;
      toAccountId = commitment.targetAccountId;
      categoryId = undefined;
      txNote =
        txAmount >= autoDue
          ? `Tất toán nợ: ${commitment.title}`
          : `Trả nợ: ${commitment.title}`;
    } else if (commitment.kind === "lending") {
      if (!commitment.targetAccountId || commitment.targetAccountId === commitment.sourceAccountId) {
        throw new Error("Khoản cho mượn thiếu ví theo dõi hợp lệ.");
      }
      const balances = computeWalletBalances(snapshot.wallets, snapshot.transactions);
      const targetBal = balances[commitment.targetAccountId] ?? 0;
      const autoDue = targetBal > 0 ? targetBal : 0;
      txAmount = Math.round(options.customAmount ?? autoDue);
      if (txAmount <= 0) {
        throw new Error("Khoản cho mượn này đã được thu hồi đủ.");
      }
      txType = "transfer";
      fromAccountId = commitment.targetAccountId;
      toAccountId = commitment.sourceAccountId;
      categoryId = undefined;
      txNote =
        txAmount >= autoDue
          ? `Thu hồi hết nợ: ${commitment.title}`
          : `Nhận trả nợ: ${commitment.title}`;
    } else if (commitment.kind === "revolving_credit") {
      if (!commitment.targetAccountId || commitment.targetAccountId === commitment.sourceAccountId) {
        throw new Error("Khoản trả sau thiếu ví tín dụng/PayLater hợp lệ.");
      }
      const balances = computeWalletBalances(snapshot.wallets, snapshot.transactions);
      const targetBal = balances[commitment.targetAccountId] ?? 0;
      const autoDue = targetBal < 0 ? Math.abs(targetBal) : 0;
      txAmount = Math.round(options.customAmount ?? (autoDue > 0 ? autoDue : commitment.amount));
      if (txAmount <= 0) {
        throw new Error("Ví trả sau hiện không có dư nợ cần thanh toán.");
      }
      txType = "transfer";
      toAccountId = commitment.targetAccountId;
      categoryId = undefined;
      txNote = `Tất toán ${commitment.title} (${monthKey})`;
    } else {
      if (txAmount <= 0) {
        throw new Error("Số tiền thanh toán phải lớn hơn 0.");
      }
      txType = "expense";
    }

    if (!Number.isFinite(txAmount) || txAmount <= 0 || txAmount > MAX_AMOUNT_VND) {
      throw new Error("Số tiền thanh toán vượt ngoài giới hạn hợp lệ.");
    }

    if (options.note?.trim()) {
      txNote = options.note.trim();
    }

    const transaction: LedgerTransaction = {
      id: generateId("tx"),
      type: txType,
      amount: txAmount,
      accountId: fromAccountId,
      toAccountId,
      categoryId,
      note: txNote.slice(0, MAX_NOTE_LENGTH),
      occurredOn,
      createdAt: now,
      updatedAt: now,
    };

    const nextCommitments = list.map((c) =>
      c.id === commitment.id
        ? {
            ...c,
            paidTerms: nextPaidTerms,
            lastPaidMonth: monthKey,
            updatedAt: now,
          }
        : c
    );

    const nextSnapshot: LedgerSnapshot = {
      ...snapshot,
      transactions: [transaction, ...snapshot.transactions],
      commitments: nextCommitments,
    };

    await this.saveSnapshot(nextSnapshot);
    return { snapshot: nextSnapshot, transaction };
  }

  /**
   * Ghi nhận giao dịch liên kết 1 bước từ hộp thoại `+` cho 5 nghiệp vụ:
   * - `lend`: Cho mượn từ ví nguồn (tạo mới hoặc cộng dồn vào khoản cho mượn).
   * - `collect_lending`: Thu nợ về ví nhận và trừ giảm khoản cho mượn tương ứng.
   * - `borrow_to_wallet`: Vay tiền chuyển thẳng vào ví nhận và tăng/tạo khoản nợ.
   * - `borrow_expense`: Mua chịu / nhờ trả hộ trực tiếp cho 1 khoản chi (ghi tăng nợ, không trừ ví cá nhân).
   * - `repay_debt`: Trả nợ / trả góp từ ví nguồn vào đúng khoản nợ hoặc trả góp đã chọn.
   */
  async recordLinkedTransaction(
    snapshot: LedgerSnapshot,
    input: {
      mode: "lend" | "collect_lending" | "borrow_to_wallet" | "borrow_expense" | "repay_debt";
      amount: number;
      accountId: string;
      categoryId?: string;
      commitmentId?: string;
      newTitle?: string;
      counterparty?: string;
      note: string;
      occurredOn: string;
    }
  ): Promise<LedgerSnapshot> {
    const amount = Math.round(input.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT_VND) {
      throw new Error("Số tiền giao dịch phải lớn hơn 0 và nằm trong giới hạn hợp lệ.");
    }
    if (!input.accountId && input.mode !== "borrow_expense") {
      throw new Error("Vui lòng chọn ví giao dịch.");
    }

    const now = new Date().toISOString();
    const list = snapshot.commitments ?? [];
    let nextWallets = snapshot.wallets;
    let nextCommitments = list;
    let targetCommitment = input.commitmentId
      ? list.find((c) => c.id === input.commitmentId && !c.deletedAt)
      : undefined;

    const ensureChildWallet = (
      kind: "personal_debt" | "lending",
      title: string,
      sourceAccountId: string
    ): RecurringCommitment => {
      const cleanTitle = title.trim().slice(0, 80);
      if (!cleanTitle) {
        throw new Error(
          kind === "lending"
            ? "Vui lòng nhập tên người mượn hoặc khoản cho mượn."
            : "Vui lòng nhập tên chủ nợ hoặc khoản nợ."
        );
      }
      const newWalletId = generateId("wallet");
      const childWallet: WalletAccount =
        kind === "lending"
          ? {
              id: newWalletId,
              name: `Cho mượn: ${cleanTitle}`.slice(0, 48),
              kind: "bank_ewallet",
              initialBalance: 0,
              icon: "banknote",
              color: "#0284C7",
              isDefault: false,
              excludeFromTotal: true,
              isArchived: false,
              updatedAt: now,
            }
          : {
              id: newWalletId,
              name: `Nợ: ${cleanTitle}`.slice(0, 48),
              kind: "credit",
              initialBalance: 0,
              icon: "credit-card",
              color: "#DC2626",
              isDefault: false,
              excludeFromTotal: false,
              isArchived: false,
              updatedAt: now,
            };
      nextWallets = [...nextWallets, childWallet];
      const created: RecurringCommitment = {
        id: generateId("cmt"),
        title: cleanTitle,
        kind,
        amount: 0,
        dueDay: Number(input.occurredOn.slice(8, 10)) || 1,
        sourceAccountId,
        targetAccountId: newWalletId,
        note: input.counterparty?.trim().slice(0, MAX_NOTE_LENGTH) || undefined,
        isActive: true,
        updatedAt: now,
      };
      nextCommitments = [...nextCommitments, created];
      return created;
    };

    let tx: LedgerTransaction;

    if (input.mode === "lend") {
      if (!targetCommitment) {
        targetCommitment = ensureChildWallet(
          "lending",
          input.newTitle || input.counterparty || "",
          input.accountId
        );
      }
      if (!targetCommitment.targetAccountId || targetCommitment.targetAccountId === input.accountId) {
        throw new Error("Ví cho mượn phải khác ví xuất tiền.");
      }
      nextCommitments = nextCommitments.map((c) =>
        c.id === targetCommitment!.id
          ? { ...c, amount: Math.round(c.amount + amount), updatedAt: now }
          : c
      );
      tx = {
        id: generateId("tx"),
        type: "transfer",
        amount,
        accountId: input.accountId,
        toAccountId: targetCommitment.targetAccountId,
        note: (input.note.trim() || `Cho mượn: ${targetCommitment.title}`).slice(0, MAX_NOTE_LENGTH),
        occurredOn: input.occurredOn,
        createdAt: now,
        updatedAt: now,
      };
    } else if (input.mode === "collect_lending") {
      if (!targetCommitment || !targetCommitment.targetAccountId) {
        throw new Error("Vui lòng chọn khoản cho mượn cần thu nợ.");
      }
      if (targetCommitment.targetAccountId === input.accountId) {
        throw new Error("Ví nhận tiền phải khác sổ theo dõi khoản cho mượn.");
      }
      tx = {
        id: generateId("tx"),
        type: "transfer",
        amount,
        accountId: targetCommitment.targetAccountId,
        toAccountId: input.accountId,
        note: (input.note.trim() || `Nhận trả nợ: ${targetCommitment.title}`).slice(0, MAX_NOTE_LENGTH),
        occurredOn: input.occurredOn,
        createdAt: now,
        updatedAt: now,
      };
    } else if (input.mode === "borrow_to_wallet") {
      if (!targetCommitment) {
        targetCommitment = ensureChildWallet(
          "personal_debt",
          input.newTitle || input.counterparty || "",
          input.accountId
        );
      }
      if (!targetCommitment.targetAccountId || targetCommitment.targetAccountId === input.accountId) {
        throw new Error("Ví nhận tiền vay phải khác sổ theo dõi nợ.");
      }
      nextCommitments = nextCommitments.map((c) =>
        c.id === targetCommitment!.id
          ? { ...c, amount: Math.round(c.amount + amount), updatedAt: now }
          : c
      );
      tx = {
        id: generateId("tx"),
        type: "transfer",
        amount,
        accountId: targetCommitment.targetAccountId,
        toAccountId: input.accountId,
        note: (input.note.trim() || `Vay tiền: ${targetCommitment.title}`).slice(0, MAX_NOTE_LENGTH),
        occurredOn: input.occurredOn,
        createdAt: now,
        updatedAt: now,
      };
    } else if (input.mode === "borrow_expense") {
      const defaultSrc =
        nextWallets.find((w) => !w.deletedAt && w.isDefault)?.id ??
        nextWallets.find((w) => !w.deletedAt)?.id ??
        "";
      if (!targetCommitment) {
        targetCommitment = ensureChildWallet(
          "personal_debt",
          input.newTitle || input.counterparty || "",
          defaultSrc
        );
      }
      if (!targetCommitment.targetAccountId) {
        throw new Error("Khoản nợ thiếu sổ theo dõi dư nợ.");
      }
      nextCommitments = nextCommitments.map((c) =>
        c.id === targetCommitment!.id
          ? { ...c, amount: Math.round(c.amount + amount), updatedAt: now }
          : c
      );
      tx = {
        id: generateId("tx"),
        type: "expense",
        amount,
        accountId: targetCommitment.targetAccountId,
        categoryId: input.categoryId,
        note: (input.note.trim() || `Ghi nợ: ${targetCommitment.title}`).slice(0, MAX_NOTE_LENGTH),
        occurredOn: input.occurredOn,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      // repay_debt
      if (!targetCommitment || !targetCommitment.targetAccountId) {
        throw new Error("Vui lòng chọn khoản nợ hoặc trả góp cần thanh toán.");
      }
      if (targetCommitment.targetAccountId === input.accountId) {
        throw new Error("Ví nguồn trả nợ phải khác sổ nợ đích.");
      }
      const monthKey = input.occurredOn.slice(0, 7);
      if (targetCommitment.kind === "installment") {
        nextCommitments = nextCommitments.map((c) =>
          c.id === targetCommitment!.id
            ? {
                ...c,
                paidTerms: (c.paidTerms ?? 0) + 1,
                lastPaidMonth: monthKey,
                updatedAt: now,
              }
            : c
        );
      }
      tx = {
        id: generateId("tx"),
        type: "transfer",
        amount,
        accountId: input.accountId,
        toAccountId: targetCommitment.targetAccountId,
        note: (input.note.trim() || `Trả nợ: ${targetCommitment.title}`).slice(0, MAX_NOTE_LENGTH),
        occurredOn: input.occurredOn,
        createdAt: now,
        updatedAt: now,
      };
    }

    const nextSnapshot: LedgerSnapshot = {
      ...snapshot,
      wallets: nextWallets,
      transactions: [tx, ...snapshot.transactions],
      commitments: nextCommitments,
    };
    await this.saveSnapshot(nextSnapshot);
    return nextSnapshot;
  }

  /**
   * Đọc cấu hình đồng bộ Cloud (Vercel + Supabase).
   */
  async getCloudSettings(): Promise<AppCloudSettings> {
    const stored = await this.adapter.getStorageItem<Partial<AppCloudSettings>>(
      CLOUD_SETTINGS_KEY
    );
    return {
      syncApiUrl: stored?.syncApiUrl ?? expenseEnv.syncApiUrl,
      syncPasskey: stored?.syncPasskey ?? "",
      syncUserId: stored?.syncUserId ?? expenseEnv.defaultSyncUserId,
      lastSyncedAt: stored?.lastSyncedAt,
      autoSyncOnChange: Boolean(stored?.autoSyncOnChange),
    };
  }

  /**
   * Lưu cấu hình đồng bộ Cloud.
   */
  async saveCloudSettings(
    patch: Partial<AppCloudSettings>
  ): Promise<AppCloudSettings> {
    const current = await this.getCloudSettings();
    const merged: AppCloudSettings = {
      ...current,
      ...patch,
      syncApiUrl:
        patch.syncApiUrl !== undefined
          ? patch.syncApiUrl.trim().replace(/\/+$/, "")
          : current.syncApiUrl,
      syncPasskey:
        patch.syncPasskey !== undefined
          ? patch.syncPasskey.trim()
          : current.syncPasskey ?? "",
      syncUserId:
        patch.syncUserId !== undefined
          ? patch.syncUserId.trim() || expenseEnv.defaultSyncUserId
          : current.syncUserId ?? expenseEnv.defaultSyncUserId,
    };
    await this.adapter.setStorageItem(CLOUD_SETTINGS_KEY, merged);
    return merged;
  }
}

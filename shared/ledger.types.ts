/** Loại giao dịch tài chính cốt lõi trong Sổ Thu Chi */
export type TransactionType = "expense" | "income" | "transfer" | "adjustment";

/** Phân loại nguồn tiền / ví thanh toán */
export type WalletKind = "cash" | "bank_ewallet" | "credit";

/** Kỳ lọc biểu đồ phân tích */
export type AnalyticsPeriod = "week" | "month" | "year" | "custom";

/** Thông tin ví / tài khoản tài chính (Tiền mặt, Ngân hàng, Ví điện tử, Tín dụng / Trả sau) */
export interface WalletAccount {
  id: string;
  name: string;
  kind: WalletKind;
  /** Số dư ban đầu tính bằng số nguyên VND */
  initialBalance: number;
  icon: string;
  color: string;
  /** Đánh dấu ví được chọn sẵn mỗi khi thêm giao dịch mới */
  isDefault: boolean;
  /** Bật cờ này cho quỹ giữ hộ / quỹ chung để không làm sai lệch Tài sản ròng cá nhân */
  excludeFromTotal: boolean;
  isArchived: boolean;
  updatedAt: string;
  deletedAt?: string;
}

/** Danh mục Thu hoặc Chi có icon vector và màu sắc riêng biệt */
export interface CategoryItem {
  id: string;
  name: string;
  type: "expense" | "income";
  icon: string;
  color: string;
  isSystem: boolean;
  isArchived: boolean;
  updatedAt: string;
  deletedAt?: string;
}

/** Bản ghi giao dịch Thu / Chi / Chuyển khoản nội bộ */
export interface LedgerTransaction {
  id: string;
  type: TransactionType;
  /** Số tiền giao dịch tính bằng số nguyên dương VND */
  amount: number;
  /** Mã ví nguồn (với expense/transfer) hoặc ví nhận (với income) */
  accountId: string;
  /** Mã ví đích nhận tiền (chỉ sử dụng khi type === "transfer") */
  toAccountId?: string;
  /** Phí chuyển khoản nội bộ tùy chọn (số nguyên VND >= 0) */
  fee?: number;
  /** Mã danh mục (sử dụng với expense/income, bỏ trống với transfer) */
  categoryId?: string;
  note: string;
  /** Ngày phát sinh giao dịch theo định dạng nội địa YYYY-MM-DD */
  occurredOn: string;
  createdAt: string;
  updatedAt: string;
  /** Dấu xóa mềm (tombstone) để đồng bộ xóa chính xác giữa nhiều thiết bị qua Turso */
  deletedAt?: string;
}

/** Hạn mức ngân sách chi tiêu theo tháng (YYYY-MM hoặc "default") */
export interface MonthlyBudget {
  id: string;
  /** Chuỗi "YYYY-MM" cho từng tháng cụ thể hoặc "default" làm hạn mức mặc định */
  monthKey: string;
  /** Số tiền hạn mức nguyên đồng VND */
  amount: number;
  updatedAt: string;
  deletedAt?: string;
}

/** Phân loại khoản cam kết tài chính định kỳ hàng tháng */
export type CommitmentKind =
  | "installment"
  | "personal_debt"
  | "lending"
  | "revolving_credit"
  | "fixed_expense";

/** Khoản cam kết định kỳ: Trả góp có kỳ hạn, Trả sau biến động (PayLater) hoặc Chi phí cố định hàng tháng */
export interface RecurringCommitment {
  id: string;
  title: string;
  kind: CommitmentKind;
  /** Số tiền định kỳ mỗi tháng (VND); với revolving_credit có thể đặt 0 vì tự đọc theo dư nợ ví targetAccountId */
  amount: number;
  /** Ngày đến hạn hàng tháng (1..31) */
  dueDay: number;
  /** Mã ví nguồn dùng để trích tiền thanh toán (ví dụ: wallet_mb) */
  sourceAccountId: string;
  /** Mã ví nợ/trả sau nhận tiền giảm dư nợ (dùng cho installment và revolving_credit) */
  targetAccountId?: string;
  /** Mã danh mục chi tiêu (dùng cho fixed_expense) */
  categoryId?: string;
  /** Tổng số kỳ trả góp (dùng cho installment, ví dụ: 12) */
  totalTerms?: number;
  /** Số kỳ đã thanh toán (dùng cho installment, ví dụ: 9) */
  paidTerms?: number;
  /** Khóa tháng gần nhất đã thanh toán theo định dạng YYYY-MM để không nhắc trùng trong cùng tháng */
  lastPaidMonth?: string;
  /** Ghi chú phụ tùy chọn */
  note?: string;
  isActive: boolean;
  updatedAt: string;
  deletedAt?: string;
}

/** Trạng thái đến hạn của một khoản cam kết định kỳ tại ngày tham chiếu */
export interface CommitmentDueItem {
  commitment: RecurringCommitment;
  /** Số tiền cần thanh toán thực tế kỳ này (với revolving_credit lấy từ trị tuyệt đối số dư âm của ví đích) */
  amountDue: number;
  /** Số kỳ còn lại đối với khoản trả góp có tổng kỳ hạn */
  remainingTerms?: number;
  /** Tổng dư nợ gốc ước tính còn lại của khoản trả góp / nợ / cho mượn */
  remainingPrincipal?: number;
  /** Tổng giá trị ban đầu của khoản nợ đơn thuần hoặc khoản cho mượn */
  totalAmount?: number;
  /** Số tiền đã trả (với nợ) hoặc đã thu hồi (với cho mượn) */
  paidAmount?: number;
  /** Ngày đến hạn hiệu lực trong tháng hiện tại (đã kẹp theo số ngày của tháng) */
  effectiveDueDay: number;
  /** Số ngày còn lại tới ngày đến hạn trong tháng hiện tại (< 0 nghĩa là đã quá hạn) */
  daysUntilDue: number;
  /** Đã hoàn tất đóng trong tháng tham chiếu (YYYY-MM) hoặc đã tất toán đủ kỳ hạn */
  isPaidForMonth: boolean;
  /** Đã tất toán toàn bộ hợp đồng trả góp (paidTerms >= totalTerms) */
  isCompletedAllTerms: boolean;
  /** Mức độ ưu tiên hiển thị & nhắc hạn */
  urgency: "paid" | "overdue" | "due_soon" | "upcoming" | "no_balance";
}

/** Bản chụp toàn bộ dữ liệu Sổ Thu Chi phục vụ đồng bộ hai chiều và sao lưu JSON */
export interface LedgerSnapshot {
  wallets: WalletAccount[];
  categories: CategoryItem[];
  transactions: LedgerTransaction[];
  budgets: MonthlyBudget[];
  /** Danh sách khoản trả góp, hạn trả sau và chi phí cố định hàng tháng (tùy chọn để tương thích ngược) */
  commitments?: RecurringCommitment[];
}

/** Gói tin yêu cầu đồng bộ gửi từ Mini App lên Vercel Serverless API */
export interface SyncRequestPayload {
  clientSyncedAt?: string;
  snapshot: LedgerSnapshot;
}

/** Phản hồi sau khi Backend hợp nhất dữ liệu với Turso Cloud */
export interface SyncResponsePayload {
  ok: boolean;
  syncedAt?: string;
  zaloUserId?: string;
  snapshot?: LedgerSnapshot;
  message: string;
  statusCode?: number;
}

/** Tóm tắt dòng tiền trong tháng đang xem (Thu nhập đã trừ cất tích lũy; Chi tiêu gồm chi trực tiếp + trả nợ) */
export interface MonthlyCashflowSummary {
  monthKey: string;
  /** Ngân sách thu thực dùng trong tháng = grossIncome - savingsOutflow */
  totalIncome: number;
  /** Tổng thu nhập gộp trước khi trừ phần chuyển cất tích lũy */
  grossIncome: number;
  /** Phần tiền ròng chuyển sang ví tích lũy / ngoài tổng (excludeFromTotal = true) */
  savingsOutflow: number;
  /** Tổng thực chi trong tháng = directExpense + debtRepayment */
  totalExpense: number;
  /** Chi tiêu trực tiếp (type === "expense") */
  directExpense: number;
  /** Chuyển khoản trả nợ / trả góp vào ví tín dụng (toWallet.kind === "credit") */
  debtRepayment: number;
  netCashflow: number;
  transactionCount: number;
}

/** Tóm tắt tài sản thực và nợ phải trả (tôn trọng cờ excludeFromTotal) */
export interface NetWorthSummary {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  excludedTotal: number;
}

/** Tỷ trọng từng danh mục phục vụ biểu đồ Donut và danh sách xếp hạng */
export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  icon: string;
  color: string;
  amount: number;
  percentage: number;
  count: number;
}

/** Trạng thái ngân sách hàng tháng và mức chi an toàn mỗi ngày */
export interface BudgetStatus {
  monthKey: string;
  limit: number;
  spent: number;
  remaining: number;
  percentUsed: number;
  daysLeftInMonth: number;
  safeDailySpend: number;
}

/** Hồ sơ người dùng trả về từ Platform Adapter */
export interface ZaloUserProfile {
  id: string;
  name: string;
  avatar: string;
  isAuthorized: boolean;
  source: "tauri" | "web" | "zalo" | "mock";
}

/** Cấu hình đồng bộ cục bộ trên thiết bị */
export interface AppCloudSettings {
  syncApiUrl: string;
  /** Mã khóa đồng bộ cá nhân (Sync PIN / Passkey) khớp với biến SYNC_PASSKEY trên Vercel */
  syncPasskey?: string;
  /** Mã hồ sơ đồng bộ gửi qua header X-Zalo-User-Id để dùng chung dữ liệu với Zalo Mini App */
  syncUserId?: string;
  lastSyncedAt?: string;
  autoSyncOnChange: boolean;
}

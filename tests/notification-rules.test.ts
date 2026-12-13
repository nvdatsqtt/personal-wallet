import { describe, expect, it } from "vitest";
import type { CategoryItem, WalletAccount } from "../shared/ledger.types";
import {
  DEFAULT_NOTIFICATION_FILTER_RULES,
  normalizeNotificationFilterRules,
  parseNotificationPayloadWithDiagnostics,
} from "../shared/notification-rules";

const SAMPLE_WALLETS: WalletAccount[] = [
  {
    id: "wallet_mb",
    name: "MB Bank",
    kind: "bank_ewallet",
    initialBalance: 0,
    icon: "landmark",
    color: "#0284C7",
    isDefault: true,
    excludeFromTotal: false,
    isArchived: false,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "wallet_viettel",
    name: "Viettel Money",
    kind: "bank_ewallet",
    initialBalance: 0,
    icon: "smartphone",
    color: "#DC2626",
    isDefault: false,
    excludeFromTotal: false,
    isArchived: false,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "wallet_momo",
    name: "MoMo",
    kind: "bank_ewallet",
    initialBalance: 0,
    icon: "wallet",
    color: "#DB2777",
    isDefault: false,
    excludeFromTotal: false,
    isArchived: false,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
];

const SAMPLE_CATEGORIES: CategoryItem[] = [
  {
    id: "cat_food",
    name: "Đồ ăn",
    type: "expense",
    icon: "utensils",
    color: "#059669",
    isSystem: true,
    isArchived: false,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "cat_salary",
    name: "Lương",
    type: "income",
    icon: "banknote",
    color: "#10B981",
    isSystem: true,
    isArchived: false,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
];

describe("Bộ lọc & bóc tách thông báo biến động số dư (NotificationFilterRules)", () => {
  it("chặn chính xác các thông báo quảng cáo, voucher, OTP, nhắc hạn thanh toán", () => {
    const spamSamples = [
      "MBBank: Tặng voucher 50.000đ khi mở thẻ tín dụng mới ngay hôm nay!",
      "MoMo: Ưu đãi giảm ngay 100.000đ cho đơn hàng đầu tiên, săn deal ngay!",
      "Mã OTP xác thực giao dịch 500.000đ là 829104. Tuyệt đối không chia sẻ.",
      "Shopee PayLater: Khoản vay 1.200.000đ của bạn sắp đến hạn thanh toán ngày 15.",
      "Viettel Money: Cơ hội trúng thưởng 50.000.000đ khi giới thiệu bạn bè.",
    ];

    for (const text of spamSamples) {
      const res = parseNotificationPayloadWithDiagnostics(
        { source: "com.mbmobile", text },
        SAMPLE_WALLETS,
        SAMPLE_CATEGORIES,
        DEFAULT_NOTIFICATION_FILTER_RULES
      );
      expect(res.accepted).toBe(false);
      expect(res.parsed).toBeNull();
    }
  });

  it("chặn thông báo có số tiền nhưng không có dấu +/- hay từ khóa biến động khi bật strictBalanceOnly", () => {
    const res = parseNotificationPayloadWithDiagnostics(
      {
        source: "com.mbmobile",
        text: "Hạn mức khả dụng hiện tại của bạn là 20.000.000đ tại MB Bank.",
      },
      SAMPLE_WALLETS,
      SAMPLE_CATEGORIES,
      { ...DEFAULT_NOTIFICATION_FILTER_RULES, ignoreKeywords: [], strictBalanceOnly: true }
    );
    expect(res.accepted).toBe(false);
    expect(res.rejectedBy).toBe("no_balance_pattern");
  });

  it("khớp chuẩn giao dịch chi tiêu và thu nhập thật từ MB Bank và Viettel Money", () => {
    const expense = parseNotificationPayloadWithDiagnostics(
      {
        source: "com.mbmobile",
        text: "MBBank: TK 1234 GD -85,000VND luc 11:20. SD: 2,450,000VND. ND: Com trua van phong",
      },
      SAMPLE_WALLETS,
      SAMPLE_CATEGORIES,
      DEFAULT_NOTIFICATION_FILTER_RULES
    );
    expect(expense.accepted).toBe(true);
    expect(expense.parsed?.type).toBe("expense");
    expect(expense.parsed?.amount).toBe(85_000);
    expect(expense.parsed?.accountId).toBe("wallet_mb");
    expect(expense.parsed?.note).toContain("Com trua");

    const income = parseNotificationPayloadWithDiagnostics(
      {
        source: "com.bplus.vtpay",
        text: "Viettel Money: Tai khoan vua tang +1.500.000đ. So du: 3.000.000đ. ND: Hoan tien luong",
      },
      SAMPLE_WALLETS,
      SAMPLE_CATEGORIES,
      DEFAULT_NOTIFICATION_FILTER_RULES
    );
    expect(income.accepted).toBe(true);
    expect(income.parsed?.type).toBe("income");
    expect(income.parsed?.amount).toBe(1_500_000);
    expect(income.parsed?.accountId).toBe("wallet_viettel");
  });

  it("ưu tiên ánh xạ nguồn -> ví tùy chỉnh, kiểm tra ngưỡng minAmount và allowedSources", () => {
    const customRules = normalizeNotificationFilterRules({
      strictBalanceOnly: true,
      minAmount: 10_000,
      allowedSources: ["com.mservice.momotransfer", "tpbank"],
      sourceWalletMappings: [{ sourcePattern: "tpbank", walletId: "wallet_viettel" }],
    });

    const mapped = parseNotificationPayloadWithDiagnostics(
      {
        source: "vn.tpbank.mobile",
        text: "TPBank: GD -45.000đ thanh toán cafe sáng",
      },
      SAMPLE_WALLETS,
      SAMPLE_CATEGORIES,
      customRules
    );
    expect(mapped.accepted).toBe(true);
    expect(mapped.parsed?.accountId).toBe("wallet_viettel");

    const belowMin = parseNotificationPayloadWithDiagnostics(
      {
        source: "com.mservice.momotransfer",
        text: "MoMo: Bạn vừa thanh toán -5.000đ phí dịch vụ",
      },
      SAMPLE_WALLETS,
      SAMPLE_CATEGORIES,
      customRules
    );
    expect(belowMin.accepted).toBe(false);
    expect(belowMin.rejectedBy).toBe("below_min_amount");

    const blockedSource = parseNotificationPayloadWithDiagnostics(
      {
        source: "com.unknown.ads",
        text: "GD -50.000đ",
      },
      SAMPLE_WALLETS,
      SAMPLE_CATEGORIES,
      customRules
    );
    expect(blockedSource.accepted).toBe(false);
    expect(blockedSource.rejectedBy).toBe("source_not_allowed");
  });
});

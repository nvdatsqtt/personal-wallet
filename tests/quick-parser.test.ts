import { describe, expect, it } from "vitest";
import { createDefaultSeedSnapshot } from "../src/services/ledger-storage.service";
import {
  parseQuickTransactionText,
  parseVietnameseAmount,
} from "../src/services/quick-parser.service";

describe("QuickParserService — Phân tích nhập nhanh 1 dòng tiếng Việt", () => {
  const seed = createDefaultSeedSnapshot("2026-12-07T08:00:00.000Z");

  it("chuyển đổi đúng các hậu tố tiền tệ tiếng Việt (k, n, tr, củ, dấu ngăn nghìn)", () => {
    expect(parseVietnameseAmount("80k")).toBe(80_000);
    expect(parseVietnameseAmount("45n")).toBe(45_000);
    expect(parseVietnameseAmount("2.1tr")).toBe(2_100_000);
    expect(parseVietnameseAmount("2,5tr")).toBe(2_500_000);
    expect(parseVietnameseAmount("+10tr")).toBe(10_000_000);
    expect(parseVietnameseAmount("1.5củ")).toBe(1_500_000);
    expect(parseVietnameseAmount("80.000")).toBe(80_000);
    expect(parseVietnameseAmount("1.250.000")).toBe(1_250_000);
    expect(parseVietnameseAmount("abc")).toBeNull();
  });

  it("nhận diện đúng chi tiêu, tự khớp danh mục Ăn uống và ví MB Bank", () => {
    const parsed = parseQuickTransactionText(
      "ăn tối 80k mb",
      seed.wallets,
      seed.categories
    );

    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe("expense");
    expect(parsed?.amount).toBe(80_000);
    expect(parsed?.note).toBe("ăn tối");
    expect(parsed?.matchedCategoryId).toBe("cat_food");
    expect(parsed?.matchedAccountId).toBe("wallet_mb");
  });

  it("nhận diện đúng thu nhập với dấu + hoặc từ khóa lương/thưởng", () => {
    const parsed = parseQuickTransactionText(
      "lương tháng 12 +10tr mb",
      seed.wallets,
      seed.categories
    );

    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe("income");
    expect(parsed?.amount).toBe(10_000_000);
    expect(parsed?.matchedCategoryId).toBe("cat_salary");
    expect(parsed?.matchedAccountId).toBe("wallet_mb");
  });

  it("nhận diện đúng chuyển khoản nội bộ giữa hai ví (MB -> Shopee PayLater)", () => {
    const parsed = parseQuickTransactionText(
      "mb -> spay 2.1tr trả nợ",
      seed.wallets,
      seed.categories
    );

    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe("transfer");
    expect(parsed?.amount).toBe(2_100_000);
    expect(parsed?.matchedAccountId).toBe("wallet_mb");
    expect(parsed?.matchedToAccountId).toBe("wallet_spay");
    expect(parsed?.note).toBe("trả nợ");
  });

  it("hỗ trợ gõ tiếng Việt không dấu linh hoạt theo ví và danh mục động, không khớp nhầm ví tên ngắn", () => {
    const customWallets = [
      ...seed.wallets,
      {
        id: "wallet_debt",
        name: "Nợ",
        kind: "credit" as const,
        initialBalance: -5_395_000,
        icon: "credit-card",
        color: "#E11D48",
        isDefault: false,
        excludeFromTotal: false,
        isArchived: false,
        updatedAt: "2026-12-07T08:00:00.000Z",
      },
    ];
    const customCategories = [
      ...seed.categories,
      {
        id: "cat_p215",
        name: "P215",
        type: "expense" as const,
        icon: "home",
        color: "#0284C7",
        isSystem: false,
        isArchived: false,
        updatedAt: "2026-12-07T08:00:00.000Z",
      },
    ];

    const dinnerNoAccent = parseQuickTransactionText(
      "an toi 80k tien mat",
      customWallets,
      customCategories
    );
    expect(dinnerNoAccent?.type).toBe("expense");
    expect(dinnerNoAccent?.amount).toBe(80_000);
    expect(dinnerNoAccent?.matchedAccountId).toBe("wallet_cash");
    expect(dinnerNoAccent?.matchedCategoryId).toBe("cat_food");

    const partyFee = parseQuickTransactionText(
      "dong gop 125k mb",
      customWallets,
      customCategories
    );
    expect(partyFee?.matchedCategoryId).toBe("cat_gift");
    expect(partyFee?.matchedAccountId).toBe("wallet_mb");

    const customCat = parseQuickTransactionText(
      "p215 300k mb",
      customWallets,
      customCategories
    );
    expect(customCat?.matchedCategoryId).toBe("cat_p215");

    const transferToDebt = parseQuickTransactionText(
      "mb -> no 972k gop xe ky 10",
      customWallets,
      customCategories
    );
    expect(transferToDebt?.type).toBe("transfer");
    expect(transferToDebt?.amount).toBe(972_000);
    expect(transferToDebt?.matchedAccountId).toBe("wallet_mb");
    expect(transferToDebt?.matchedToAccountId).toBe("wallet_debt");

    // Từ "non" không được khớp nhầm vào ví "Nợ" ("no")
    const noFalsePositive = parseQuickTransactionText(
      "mua mu 50k non",
      customWallets,
      customCategories
    );
    expect(noFalsePositive?.matchedAccountId).toBe("wallet_mb");
  });
});

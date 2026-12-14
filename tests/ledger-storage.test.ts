import { describe, expect, it } from "vitest";
import { evaluateCommitmentsForDate } from "../shared/commitments.utils";
import { createPlatformAdapter } from "../src/adapters/platform.adapter";
import {
  LedgerStorageService,
  computeBudgetStatus,
  computeCategoryBreakdown,
  computeMonthlyCashflow,
  computeNetWorth,
  computeWalletBalances,
  createDefaultSeedSnapshot,
  exportTransactionsToCsv,
  mergeSnapshotsLww,
} from "../src/services/ledger-storage.service";

describe("LedgerStorageService — Kế toán Tất định & Local-First", () => {
  it("tính chính xác số dư từng ví, tách bạch Dòng tiền tháng với Chuyển khoản và Nợ trả sau", () => {
    const snapshot = createDefaultSeedSnapshot("2026-12-07T08:00:00.000Z");
    const balances = computeWalletBalances(snapshot.wallets, snapshot.transactions);

    // MB Bank: 5.000.000 (đầu kỳ) + 10.000.000 (lương) - 500.000 (chuyển trả SPayLater) = 14.500.000
    expect(balances.wallet_mb).toBe(14_500_000);
    // Tiền mặt: 650.000 - 80.000 = 570.000
    expect(balances.wallet_cash).toBe(570_000);
    // Shopee PayLater: -950.000 + 500.000 = -450.000 (còn nợ 450.000)
    expect(balances.wallet_spay).toBe(-450_000);

    // Dòng tiền tháng 12: tính Chi tiêu trực tiếp (80k) + Trả nợ sang ví credit SPayLater (500k) = 580k;
    // KHÔNG tính chuyển sang ZaloPay (để dành chi tiêu) hay chuyển sang Quỹ chung (cất quỹ ngoài tổng)
    const txWithInternalAndFund = [
      ...snapshot.transactions,
      {
        id: "tx_internal_zlp",
        type: "transfer" as const,
        amount: 1_000_000,
        accountId: "wallet_mb",
        toAccountId: "wallet_zalopay",
        note: "MB → ZaloPay",
        occurredOn: "2026-12-07",
        createdAt: "2026-12-07T08:00:00.000Z",
        updatedAt: "2026-12-07T08:00:00.000Z",
      },
      {
        id: "tx_save_fund",
        type: "transfer" as const,
        amount: 5_000_000,
        accountId: "wallet_mb",
        toAccountId: "wallet_fund",
        note: "MB → Quỹ chung",
        occurredOn: "2026-12-07",
        createdAt: "2026-12-07T08:00:00.000Z",
        updatedAt: "2026-12-07T08:00:00.000Z",
      },
    ];
    // Dòng tiền tháng 12:
    // - Thu nhập thực dùng = 10.000.000 (Lương) - 5.000.000 (cất tích lũy sang Quỹ chung excludeFromTotal) = 5.000.000
    // - Chi tiêu = 80.000 (chi trực tiếp) + 500.000 (trả nợ sang ví credit SPayLater) = 580.000
    // - Chuyển sang ZaloPay (1.000.000) là phần để dành chi tiêu -> KHÔNG trừ vào Thu nhập và KHÔNG cộng vào Chi tiêu
    const cashflow = computeMonthlyCashflow(
      txWithInternalAndFund,
      "2026-12",
      snapshot.wallets
    );
    expect(cashflow.grossIncome).toBe(10_000_000);
    expect(cashflow.savingsOutflow).toBe(5_000_000);
    expect(cashflow.totalIncome).toBe(5_000_000);
    expect(cashflow.directExpense).toBe(80_000);
    expect(cashflow.debtRepayment).toBe(500_000);
    expect(cashflow.totalExpense).toBe(580_000);
    expect(cashflow.netCashflow).toBe(4_420_000);

    // Tài sản ròng: Quỹ chung (2.500.000, excludeFromTotal: true) KHÔNG tính vào Tài sản có
    const netWorth = computeNetWorth(snapshot.wallets, balances);
    expect(netWorth.totalAssets).toBe(14_500_000 + 570_000 + 350_000);
    expect(netWorth.totalLiabilities).toBe(450_000);
    expect(netWorth.netWorth).toBe(14_970_000);
    expect(netWorth.excludedTotal).toBe(2_500_000);
  });

  it("tính đúng tỷ trọng danh mục, trạng thái ngân sách và xuất CSV UTF-8 BOM", () => {
    const snapshot = createDefaultSeedSnapshot("2026-12-07T08:00:00.000Z");

    const breakdown = computeCategoryBreakdown({
      transactions: snapshot.transactions,
      categories: snapshot.categories,
      type: "expense",
      period: "month",
      monthKey: "2026-12",
    });
    expect(breakdown).toHaveLength(1);
    expect(breakdown[0].categoryName).toBe("Ăn uống");
    expect(breakdown[0].percentage).toBe(100);

    const budget = computeBudgetStatus(
      snapshot.budgets,
      snapshot.transactions,
      "2026-12",
      new Date("2026-12-07T08:00:00.000Z")
    );
    expect(budget.limit).toBe(8_000_000);
    expect(budget.spent).toBe(80_000);
    expect(budget.remaining).toBe(7_920_000);
    expect(budget.percentUsed).toBe(1);
    expect(budget.safeDailySpend).toBeGreaterThan(0);

    const csv = exportTransactionsToCsv(snapshot);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Ăn tối");
    expect(csv).toContain("Shopee PayLater");
  });

  it("hợp nhất hai chiều Last-Write-Wins (LWW) tôn trọng bản ghi mới hơn và xóa mềm tombstone", async () => {
    const adapter = createPlatformAdapter({ forceWebMode: true });
    const service = new LedgerStorageService(adapter);

    const local = await service.loadOrSeedSnapshot();
    const deletedLocal = await service.softDeleteTransaction(local, "tx_seed_dinner");

    const olderRemote = createDefaultSeedSnapshot("2026-01-01T00:00:00.000Z");
    const merged = mergeSnapshotsLww(deletedLocal, olderRemote);

    const dinner = merged.transactions.find((t) => t.id === "tx_seed_dinner");
    expect(dinner?.deletedAt).toBeDefined();
  });

  it("không tính chi tiêu lẻ trên ví credit vào Tổng chi/Phân tích; tự tạo ví nợ và tự khớp kỳ khi chuyển khoản trả nợ", async () => {
    const adapter = createPlatformAdapter({ forceWebMode: true });
    const service = new LedgerStorageService(adapter);

    let snap = createDefaultSeedSnapshot("2026-12-07T08:00:00.000Z");

    // 1. Giao dịch chi lẻ trên ví credit (SPayLater) chỉ làm tăng dư nợ ví, KHÔNG tính vào directExpense / Phân tích
    snap = await service.upsertTransaction(snap, {
      type: "expense",
      amount: 300_000,
      accountId: "wallet_spay",
      categoryId: "cat_food",
      note: "Mua sắm trả sau",
      occurredOn: "2026-12-08",
    });

    const cashflow = computeMonthlyCashflow(snap.transactions, "2026-12", snap.wallets);
    expect(cashflow.directExpense).toBe(80_000);
    expect(cashflow.debtRepayment).toBe(500_000);

    const breakdown = computeCategoryBreakdown({
      transactions: snap.transactions,
      categories: snap.categories,
      wallets: snap.wallets,
      type: "expense",
      period: "month",
      monthKey: "2026-12",
    });
    const foodItem = breakdown.find((b) => b.categoryId === "cat_food");
    expect(foodItem?.amount).toBe(80_000);

    // 2. Tạo khoản trả góp tự tạo ví nợ riêng (còn 3 kỳ * 1.000.000 = -3.000.000)
    snap = await service.upsertCommitment(snap, {
      title: "Góp Laptop",
      kind: "installment",
      amount: 1_000_000,
      dueDay: 15,
      sourceAccountId: "wallet_mb",
      autoCreateDebtWallet: true,
      totalTerms: 12,
      paidTerms: 9,
    });

    const laptopWallet = snap.wallets.find((w) => w.name === "Nợ: Góp Laptop");
    expect(laptopWallet).toBeDefined();
    expect(laptopWallet?.kind).toBe("credit");
    expect(laptopWallet?.initialBalance).toBe(-3_000_000);

    // 3. Chuyển khoản thủ công từ MB -> ví Nợ: Góp Laptop -> trừ giảm nợ còn -2.000.000 & tự tăng paidTerms lên 10
    snap = await service.upsertTransaction(snap, {
      type: "transfer",
      amount: 1_000_000,
      accountId: "wallet_mb",
      toAccountId: laptopWallet!.id,
      note: "Chuyển trả góp Laptop kỳ 10",
      occurredOn: "2026-12-14",
    });

    const balances = computeWalletBalances(snap.wallets, snap.transactions);
    expect(balances[laptopWallet!.id]).toBe(-2_000_000);

    const updatedCmt = snap.commitments?.find((c) => c.title === "Góp Laptop");
    expect(updatedCmt?.paidTerms).toBe(10);
    expect(updatedCmt?.lastPaidMonth).toBe("2026-12");
  });

  it("điều chỉnh số dư ví ghi nhận lịch sử adjustment nhưng không ảnh hưởng tổng thu/chi và hỗ trợ khoản nợ riêng", async () => {
    const adapter = createPlatformAdapter({ forceWebMode: true });
    const service = new LedgerStorageService(adapter);

    let snap = createDefaultSeedSnapshot("2026-12-07T08:00:00.000Z");
    const cashflowBefore = computeMonthlyCashflow(
      snap.transactions,
      "2026-12",
      snap.wallets
    );
    const balancesBefore = computeWalletBalances(snap.wallets, snap.transactions);
    const currentMb = balancesBefore["wallet_mb"] ?? 0;

    // 1. Điều chỉnh số dư MB tăng thêm 1.500.000đ qua upsertWallet
    snap = await service.upsertWallet(snap, {
      id: "wallet_mb",
      name: "MB Bank",
      kind: "bank_ewallet",
      initialBalance: 0,
      icon: "landmark",
      color: "#0284C7",
      isDefault: true,
      excludeFromTotal: false,
      adjustTargetBalance: currentMb + 1_500_000,
      adjustNote: "Đối soát số dư thực tế",
    });

    const adjTx = snap.transactions.find((t) => t.type === "adjustment");
    expect(adjTx).toBeDefined();
    expect(adjTx?.amount).toBe(1_500_000);
    expect(adjTx?.categoryId).toBe("adj_plus");
    expect(adjTx?.note).toBe("Đối soát số dư thực tế");

    const balancesAfterAdj = computeWalletBalances(snap.wallets, snap.transactions);
    expect(balancesAfterAdj["wallet_mb"]).toBe(currentMb + 1_500_000);

    // Kiểm tra tổng thu/chi tháng không bị biến động bởi giao dịch điều chỉnh
    const cashflowAfter = computeMonthlyCashflow(
      snap.transactions,
      "2026-12",
      snap.wallets
    );
    expect(cashflowAfter.totalIncome).toBe(cashflowBefore.totalIncome);
    expect(cashflowAfter.totalExpense).toBe(cashflowBefore.totalExpense);

    // 2. Tạo khoản nợ riêng không chia kỳ hạn (5.000.000đ) và trả một phần 2.000.000đ
    snap = await service.upsertCommitment(snap, {
      title: "Nợ anh Minh",
      kind: "installment",
      amount: 0,
      dueDay: 20,
      sourceAccountId: "wallet_mb",
      autoCreateDebtWallet: true,
      initialDebtAmount: 5_000_000,
    });

    const personalDebtWallet = snap.wallets.find((w) => w.name === "Nợ: Nợ anh Minh");
    expect(personalDebtWallet).toBeDefined();
    expect(personalDebtWallet?.initialBalance).toBe(-5_000_000);

    snap = await service.upsertTransaction(snap, {
      type: "transfer",
      amount: 2_000_000,
      accountId: "wallet_mb",
      toAccountId: personalDebtWallet!.id,
      note: "Trả bớt nợ anh Minh",
      occurredOn: "2026-12-14",
    });

    const balancesAfterRepay = computeWalletBalances(snap.wallets, snap.transactions);
    expect(balancesAfterRepay[personalDebtWallet!.id]).toBe(-3_000_000);
  });

  it("theo dõi từng khoản Nợ đơn thuần (personal_debt) và Cho mượn (lending) đến khi trả/thu hết", async () => {
    const adapter = createPlatformAdapter({ forceWebMode: true });
    const service = new LedgerStorageService(adapter);

    let snap = createDefaultSeedSnapshot("2026-12-07T08:00:00.000Z");
    const mbBefore = computeWalletBalances(snap.wallets, snap.transactions)["wallet_mb"];

    // 1. Tạo khoản Nợ đơn thuần 5.000.000đ -> trả 1 phần 2.000.000đ -> tất toán 3.000.000đ
    snap = await service.upsertCommitment(snap, {
      title: "Vay anh Nam",
      kind: "personal_debt",
      amount: 5_000_000,
      dueDay: 15,
      sourceAccountId: "wallet_mb",
    });

    const debtCmt = snap.commitments?.find((c) => c.title === "Vay anh Nam");
    expect(debtCmt).toBeDefined();

    let evalDebt = evaluateCommitmentsForDate({
      commitments: snap.commitments ?? [],
      walletBalances: computeWalletBalances(snap.wallets, snap.transactions),
    }).find((i) => i.commitment.id === debtCmt!.id)!;
    expect(evalDebt.amountDue).toBe(5_000_000);
    expect(evalDebt.paidAmount).toBe(0);
    expect(evalDebt.isCompletedAllTerms).toBe(false);

    // Trả 1 phần 2.000.000đ
    snap = (
      await service.settleCommitment(snap, {
        commitmentId: debtCmt!.id,
        customAmount: 2_000_000,
        occurredOn: "2026-12-14",
      })
    ).snapshot;

    evalDebt = evaluateCommitmentsForDate({
      commitments: snap.commitments ?? [],
      walletBalances: computeWalletBalances(snap.wallets, snap.transactions),
    }).find((i) => i.commitment.id === debtCmt!.id)!;
    expect(evalDebt.amountDue).toBe(3_000_000);
    expect(evalDebt.paidAmount).toBe(2_000_000);
    expect(evalDebt.isCompletedAllTerms).toBe(false);

    // Trả hết phần còn lại 3.000.000đ
    snap = (
      await service.settleCommitment(snap, {
        commitmentId: debtCmt!.id,
        occurredOn: "2026-12-14",
      })
    ).snapshot;

    evalDebt = evaluateCommitmentsForDate({
      commitments: snap.commitments ?? [],
      walletBalances: computeWalletBalances(snap.wallets, snap.transactions),
    }).find((i) => i.commitment.id === debtCmt!.id)!;
    expect(evalDebt.amountDue).toBe(0);
    expect(evalDebt.paidAmount).toBe(5_000_000);
    expect(evalDebt.isCompletedAllTerms).toBe(true);

    // 2. Tạo khoản Cho mượn 3.000.000đ (trích từ MB Bank) -> thu 1.000.000đ -> thu hết 2.000.000đ
    snap = await service.upsertCommitment(snap, {
      title: "Bạn Hùng mượn",
      kind: "lending",
      amount: 3_000_000,
      dueDay: 20,
      sourceAccountId: "wallet_mb",
      disburseFromSource: true,
    });

    const lendCmt = snap.commitments?.find((c) => c.title === "Bạn Hùng mượn");
    expect(lendCmt).toBeDefined();

    // MB Bank giảm 5tr (trả nợ anh Nam) + 3tr (cho Hùng mượn) = giảm 8tr
    let balances = computeWalletBalances(snap.wallets, snap.transactions);
    expect(balances["wallet_mb"]).toBe(mbBefore - 8_000_000);

    let evalLend = evaluateCommitmentsForDate({
      commitments: snap.commitments ?? [],
      walletBalances: balances,
    }).find((i) => i.commitment.id === lendCmt!.id)!;
    expect(evalLend.amountDue).toBe(3_000_000);
    expect(evalLend.paidAmount).toBe(0);
    expect(evalLend.isCompletedAllTerms).toBe(false);

    // Nhận trả 1 phần 1.000.000đ vào MB Bank
    snap = (
      await service.settleCommitment(snap, {
        commitmentId: lendCmt!.id,
        customAmount: 1_000_000,
        occurredOn: "2026-12-14",
      })
    ).snapshot;

    balances = computeWalletBalances(snap.wallets, snap.transactions);
    expect(balances["wallet_mb"]).toBe(mbBefore - 7_000_000);

    evalLend = evaluateCommitmentsForDate({
      commitments: snap.commitments ?? [],
      walletBalances: balances,
    }).find((i) => i.commitment.id === lendCmt!.id)!;
    expect(evalLend.amountDue).toBe(2_000_000);
    expect(evalLend.paidAmount).toBe(1_000_000);
    expect(evalLend.isCompletedAllTerms).toBe(false);

    // Thu hết phần còn lại 2.000.000đ
    snap = (
      await service.settleCommitment(snap, {
        commitmentId: lendCmt!.id,
        occurredOn: "2026-12-14",
      })
    ).snapshot;

    balances = computeWalletBalances(snap.wallets, snap.transactions);
    expect(balances["wallet_mb"]).toBe(mbBefore - 5_000_000);

    evalLend = evaluateCommitmentsForDate({
      commitments: snap.commitments ?? [],
      walletBalances: balances,
    }).find((i) => i.commitment.id === lendCmt!.id)!;
    expect(evalLend.amountDue).toBe(0);
    expect(evalLend.paidAmount).toBe(3_000_000);
    expect(evalLend.isCompletedAllTerms).toBe(true);
  });

  it("hỗ trợ 5 nghiệp vụ liên kết 1 bước kèm ghi chú (recordLinkedTransaction) và không tính trùng thu/chi", async () => {
    const adapter = createPlatformAdapter({ forceWebMode: true });
    const service = new LedgerStorageService(adapter);

    let snap = createDefaultSeedSnapshot("2026-12-07T08:00:00.000Z");
    const cashflowBefore = computeMonthlyCashflow(snap.transactions, "2026-12", snap.wallets);
    const mbBefore = computeWalletBalances(snap.wallets, snap.transactions)["wallet_mb"];

    // 1. Cho mượn 2.000.000đ từ MB Bank (tạo mới khoản cho mượn kèm ghi chú)
    snap = await service.recordLinkedTransaction(snap, {
      mode: "lend",
      amount: 2_000_000,
      accountId: "wallet_mb",
      newTitle: "Hùng mượn đóng học",
      counterparty: "Anh Hùng",
      note: "Chuyển MB cho Hùng mượn đợt 1",
      occurredOn: "2026-12-14",
    });

    const lendCmt = snap.commitments?.find((c) => c.title === "Hùng mượn đóng học");
    expect(lendCmt).toBeDefined();
    expect(lendCmt?.note).toBe("Anh Hùng");
    expect(snap.transactions[0]?.note).toBe("Chuyển MB cho Hùng mượn đợt 1");

    // 2. Thu nợ 1.000.000đ vào MB Bank -> còn lại 1.000.000đ
    snap = await service.recordLinkedTransaction(snap, {
      mode: "collect_lending",
      amount: 1_000_000,
      accountId: "wallet_mb",
      commitmentId: lendCmt!.id,
      note: "Hùng CK trả đợt 1",
      occurredOn: "2026-12-14",
    });

    let balances = computeWalletBalances(snap.wallets, snap.transactions);
    expect(balances[lendCmt!.targetAccountId!]).toBe(1_000_000);
    expect(snap.transactions[0]?.note).toBe("Hùng CK trả đợt 1");

    // 3. Đi vay 3.000.000đ chuyển vào MB Bank (không tính vào Thu nhập tháng)
    snap = await service.recordLinkedTransaction(snap, {
      mode: "borrow_to_wallet",
      amount: 3_000_000,
      accountId: "wallet_mb",
      newTitle: "Vay anh Tuấn",
      counterparty: "Anh Tuấn",
      note: "Vay tiền mặt đóng tiền nhà",
      occurredOn: "2026-12-14",
    });

    const debtCmt = snap.commitments?.find((c) => c.title === "Vay anh Tuấn");
    expect(debtCmt).toBeDefined();
    expect(snap.transactions[0]?.note).toBe("Vay tiền mặt đóng tiền nhà");

    // 4. Mua chịu / nhờ chủ nợ trả hộ 500.000đ (cộng dồn vào khoản Vay anh Tuấn, không trừ ví MB)
    snap = await service.recordLinkedTransaction(snap, {
      mode: "borrow_expense",
      amount: 500_000,
      accountId: "",
      categoryId: "cat_food",
      commitmentId: debtCmt!.id,
      note: "Anh Tuấn trả hộ tiền ăn trưa",
      occurredOn: "2026-12-14",
    });

    balances = computeWalletBalances(snap.wallets, snap.transactions);
    expect(balances[debtCmt!.targetAccountId!]).toBe(-3_500_000);
    // MB Bank: -2tr (cho mượn) + 1tr (thu nợ) + 3tr (vay) = +2tr
    expect(balances["wallet_mb"]).toBe(mbBefore + 2_000_000);

    // Kiểm tra tổng Thu/Chi tháng không bị cộng nhầm tiền đi vay hay mua chịu
    // (totalIncome giảm đúng 1.000.000đ ròng đã xuất sang ví Cho mượn ngoài tổng: 2tr cho mượn - 1tr thu hồi)
    const cashflowMid = computeMonthlyCashflow(snap.transactions, "2026-12", snap.wallets);
    expect(cashflowMid.totalIncome).toBe(cashflowBefore.totalIncome - 1_000_000);
    expect(cashflowMid.totalExpense).toBe(cashflowBefore.totalExpense);

    // 5. Trả nợ 1.500.000đ từ MB Bank cho anh Tuấn -> còn nợ 2.000.000đ, tính vào Chi trả nợ tháng
    snap = await service.recordLinkedTransaction(snap, {
      mode: "repay_debt",
      amount: 1_500_000,
      accountId: "wallet_mb",
      commitmentId: debtCmt!.id,
      note: "Trả anh Tuấn đợt 1",
      occurredOn: "2026-12-14",
    });

    balances = computeWalletBalances(snap.wallets, snap.transactions);
    expect(balances[debtCmt!.targetAccountId!]).toBe(-2_000_000);
    expect(snap.transactions[0]?.note).toBe("Trả anh Tuấn đợt 1");

    const cashflowAfter = computeMonthlyCashflow(snap.transactions, "2026-12", snap.wallets);
    expect(cashflowAfter.debtRepayment).toBe(cashflowBefore.debtRepayment + 1_500_000);
  });
});

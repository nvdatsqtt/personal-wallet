import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { createPlatformAdapter } from "../src/adapters/platform.adapter";
import { ExpenseMiniAppShell } from "../src/app";
import { LedgerProvider } from "../src/state/ledger-context";

function renderExpenseApp(initialRoute = "/") {
  const adapter = createPlatformAdapter({ forceWebMode: true });
  return render(
    <LedgerProvider adapter={adapter}>
      <MemoryRouter
        initialEntries={[initialRoute]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <ExpenseMiniAppShell />
      </MemoryRouter>
    </LedgerProvider>
  );
}

describe("Zalo Expense Mini App — Integration Flow 4 Màn hình", () => {
  it("hiển thị Sổ Thu Chi với dòng tiền tháng tách bạch và cho phép gõ nhanh 1 dòng", async () => {
    const user = userEvent.setup();
    renderExpenseApp("/");

    expect(await screen.findByText("Ăn tối")).toBeInTheDocument();

    const quickInput = screen.getByLabelText("Nhập nhanh giao dịch");
    await user.type(quickInput, "cafe sáng 45k mb");
    await user.click(screen.getByRole("button", { name: /Lưu nhanh giao dịch/i }));

    expect(await screen.findByText("cafe sáng")).toBeInTheDocument();
  });

  it("chuyển sang Phân tích hiển thị Ngân sách tháng & Biểu đồ Donut", async () => {
    const user = userEvent.setup();
    renderExpenseApp("/");

    await screen.findByText("Ăn tối");
    await user.click(screen.getByRole("link", { name: /Phân tích/i }));

    expect(await screen.findByText(/Ngân sách tháng/i)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Biểu đồ Tổng chi/i })).toBeInTheDocument();
  });

  it("chuyển sang Ví & Tài sản hiển thị Tài sản ròng, Nợ trả sau và thêm ví mới", async () => {
    const user = userEvent.setup();
    renderExpenseApp("/wallets");

    expect(await screen.findByText("Tài sản ròng cá nhân")).toBeInTheDocument();
    expect(screen.getByText("Shopee PayLater")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Thêm ví/i }));
    await user.type(screen.getByLabelText("Tên ví mới"), "Momo");
    await user.click(screen.getByRole("button", { name: /Lưu ví mới/i }));

    expect(await screen.findByText("Momo")).toBeInTheDocument();
  });

  it("mở hộp thoại ghi chép nhanh bằng nút + trung tâm và thêm giao dịch với chip .000 ₫", async () => {
    const user = userEvent.setup();
    renderExpenseApp("/");

    await screen.findByText("Ăn tối");
    await user.click(screen.getByRole("button", { name: /Ghi chép giao dịch mới/i }));

    const amountInput = await screen.findByLabelText("Số tiền (VND)");
    await user.type(amountInput, "65");
    await user.click(screen.getByRole("button", { name: ".000 ₫" }));
    await user.type(screen.getByLabelText("Ghi chú"), "Phở bò sáng");
    await user.click(screen.getByRole("button", { name: /Lưu giao dịch/i }));

    expect(await screen.findByText("Phở bò sáng")).toBeInTheDocument();
  });

  it("mở Trang Hướng dẫn Ghi nhanh (/guide) từ nút ? trên Trang chủ và hiển thị ví động", async () => {
    const user = userEvent.setup();
    renderExpenseApp("/");

    await screen.findByText("Ăn tối");
    await user.click(screen.getByRole("link", { name: /Hướng dẫn ghi chép nhanh/i }));

    expect(await screen.findByText("Thử nghiệm ghi nhanh trực tiếp")).toBeInTheDocument();
    expect(screen.getByText(/Từ khóa động theo ví của bạn/i)).toBeInTheDocument();
    expect(screen.getByText(/Tự động ghi chi tiêu từ thông báo ngân hàng/i)).toBeInTheDocument();
  });

  it("thêm khoản trả góp Góp xe (9/12 kỳ) và bấm Đóng kỳ 10 trong 1 chạm trên trang Ví", async () => {
    const user = userEvent.setup();
    renderExpenseApp("/wallets");

    await screen.findByText("Tài sản ròng cá nhân");
    await user.click(screen.getByRole("button", { name: /Thêm khoản/i }));

    await user.type(screen.getByLabelText("Tên khoản định kỳ"), "Góp xe");
    await user.selectOptions(screen.getByLabelText("Phân loại khoản định kỳ"), "installment");
    await user.type(screen.getByLabelText("Số tiền định kỳ (VND)"), "972000");
    await user.clear(screen.getByLabelText("Số kỳ đã trả"));
    await user.type(screen.getByLabelText("Số kỳ đã trả"), "9");
    await user.clear(screen.getByLabelText("Tổng số kỳ"));
    await user.type(screen.getByLabelText("Tổng số kỳ"), "12");
    await user.click(screen.getByRole("button", { name: /Lưu khoản định kỳ/i }));

    expect(await screen.findByText("Góp xe")).toBeInTheDocument();
    expect(screen.getByText("Đã trả 9/12 kỳ")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Đóng kỳ 10/i }));
    expect(await screen.findByText("Đã trả 10/12 kỳ")).toBeInTheDocument();
  });

  it("chuyển giao dịch chi tiêu đang chỉnh sửa sang Chuyển ví và cập nhật không bị lỗi ví đích", async () => {
    const user = userEvent.setup();
    renderExpenseApp("/");

    const expenseItem = await screen.findByText("Ăn tối");
    await user.click(expenseItem);

    expect(await screen.findByRole("dialog", { name: /Chỉnh sửa giao dịch/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Chuyển ví" }));

    const fromSelect = screen.getByLabelText("Từ ví") as HTMLSelectElement;
    const toSelect = screen.getByLabelText("Đến ví") as HTMLSelectElement;
    expect(toSelect.value).not.toBe("");
    expect(toSelect.value).not.toBe(fromSelect.value);

    await user.click(screen.getByRole("button", { name: /Cập nhật giao dịch/i }));

    expect(screen.queryByText("Ví đích chuyển khoản phải khác ví nguồn.")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("cho phép điều chỉnh thủ công số dư thực tế của ví mà không tạo giao dịch mới", async () => {
    const user = userEvent.setup();
    renderExpenseApp("/wallets");

    expect(await screen.findByText("Tài sản ròng cá nhân")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Điều chỉnh số dư: MB Bank/i }));
    const adjustInput = await screen.findByLabelText("Số dư thực tế hiện có (VND)");
    await user.clear(adjustInput);
    await user.type(adjustInput, "10000000");
    await user.click(screen.getByRole("button", { name: /Cập nhật số dư/i }));

    expect(await screen.findByText("10.000.000 ₫")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

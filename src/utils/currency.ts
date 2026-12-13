/**
 * Định dạng số nguyên VND theo chuẩn dấu chấm phân tách hàng nghìn Việt Nam.
 *
 * @param amount - Số tiền nguyên đồng VND (có thể âm hoặc dương)
 * @param options - Tùy chọn hiển thị dấu cộng hoặc bỏ hậu tố ₫
 * @returns Chuỗi tiền tệ đã định dạng (ví dụ: "809.000 ₫", "+10.000.000 ₫")
 */
export function formatVnd(
  amount: number,
  options?: { showSign?: boolean; hideSymbol?: boolean }
): string {
  const rounded = Math.round(amount);
  const absFormatted = new Intl.NumberFormat("vi-VN").format(Math.abs(rounded));
  const prefix =
    rounded < 0 ? "-" : options?.showSign && rounded > 0 ? "+" : "";
  const suffix = options?.hideSymbol ? "" : " ₫";
  return `${prefix}${absFormatted}${suffix}`;
}

/**
 * Định dạng rút gọn tiền tệ cho tâm biểu đồ Donut hoặc thẻ không gian hẹp.
 *
 * @param amount - Số tiền nguyên đồng VND
 * @returns Chuỗi ngắn gọn (ví dụ: "809k", "10,5 tr", "1,2 tỷ")
 */
export function formatCompactVnd(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? "-" : "";

  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(".", ",")} tỷ`;
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(1).replace(/\.0$/, "").replace(".", ",");
    return `${sign}${val} tr`;
  }
  if (abs >= 1_000) {
    const val = Math.round(abs / 1_000);
    return `${sign}${new Intl.NumberFormat("vi-VN").format(val)}k`;
  }
  return `${sign}${abs} ₫`;
}

/**
 * Chuyển đối tượng Date thành chuỗi ngày nội địa `YYYY-MM-DD`.
 *
 * @param date - Ngày cần chuyển đổi (mặc định là ngày hiện tại)
 * @returns Chuỗi `YYYY-MM-DD`
 */
export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Chuyển đối tượng Date thành khóa tháng `YYYY-MM`.
 *
 * @param date - Ngày tham chiếu
 * @returns Chuỗi `YYYY-MM`
 */
export function toMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * Dịch chuyển khóa tháng `YYYY-MM` tiến hoặc lùi theo số tháng `delta`.
 *
 * @param monthKey - Khóa tháng hiện tại (ví dụ "2026-12")
 * @param delta - Số tháng cộng thêm (`-1` là tháng trước, `+1` là tháng sau)
 * @returns Khóa tháng mới `YYYY-MM`
 */
export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const date = new Date(Number(yearStr), Number(monthStr) - 1 + delta, 1);
  return toMonthKey(date);
}

/**
 * Hiển thị tiêu đề ngày tiếng Việt dễ đọc (ví dụ: "Thứ hai, 07/12").
 *
 * @param dateKey - Chuỗi ngày `YYYY-MM-DD`
 * @returns Chuỗi hiển thị tiếng Việt
 */
export function formatDateHeaderVi(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const weekdays = [
    "Chủ nhật",
    "Thứ hai",
    "Thứ ba",
    "Thứ tư",
    "Thứ năm",
    "Thứ sáu",
    "Thứ bảy",
  ];
  return `${weekdays[date.getDay()]}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

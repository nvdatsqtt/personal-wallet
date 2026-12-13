export interface ExpenseEnvConfig {
  appName: string;
  syncApiUrl: string;
  defaultSyncUserId: string;
}

const DEFAULT_SYNC_API_URL = "https://zalo-expense-miniapp.vercel.app";
const DEFAULT_SYNC_USER_ID = "owner_default";

/**
 * Đọc và chuẩn hóa các biến môi trường Vite cho ứng dụng Sổ Thu Chi độc lập.
 *
 * @param source - Nguồn biến môi trường (mặc định là `import.meta.env`)
 * @returns Cấu hình ứng dụng đã làm sạch
 */
export function loadExpenseEnv(
  source: Partial<Record<string, string | undefined>> = import.meta.env as Partial<
    Record<string, string | undefined>
  >
): ExpenseEnvConfig {
  const rawUrl = (source.VITE_SYNC_API_URL ?? DEFAULT_SYNC_API_URL)
    .trim()
    .replace(/\/+$/, "");
  const rawUserId = (source.VITE_SYNC_USER_ID ?? DEFAULT_SYNC_USER_ID).trim();

  return {
    appName: (source.VITE_APP_NAME || "Sổ Thu Chi").trim() || "Sổ Thu Chi",
    syncApiUrl: rawUrl || DEFAULT_SYNC_API_URL,
    defaultSyncUserId: rawUserId || DEFAULT_SYNC_USER_ID,
  };
}

export const expenseEnv: ExpenseEnvConfig = loadExpenseEnv();

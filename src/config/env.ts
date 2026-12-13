export interface ExpenseEnvConfig {
  appName: string;
  syncApiUrl: string;
  defaultSyncUserId: string;
}

const DEFAULT_SYNC_API_URL = "https://personal-wallet-livid.vercel.app";
const DEFAULT_SYNC_USER_ID = "owner_default";

function resolveWebSameOriginFallback(): string {
  if (typeof window === "undefined") return DEFAULT_SYNC_API_URL;
  const isTauri = "__TAURI_INTERNALS__" in window;
  if (isTauri) return DEFAULT_SYNC_API_URL;
  const { protocol, hostname, origin } = window.location;
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  if (protocol === "https:" && !isLocal && origin) {
    return origin.replace(/\/+$/, "");
  }
  return DEFAULT_SYNC_API_URL;
}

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
  const rawUrl = (source.VITE_SYNC_API_URL ?? "").trim().replace(/\/+$/, "");
  const rawUserId = (source.VITE_SYNC_USER_ID ?? DEFAULT_SYNC_USER_ID).trim();

  return {
    appName: (source.VITE_APP_NAME || "Sổ Thu Chi").trim() || "Sổ Thu Chi",
    syncApiUrl: rawUrl || resolveWebSameOriginFallback(),
    defaultSyncUserId: rawUserId || DEFAULT_SYNC_USER_ID,
  };
}

export const expenseEnv: ExpenseEnvConfig = loadExpenseEnv();

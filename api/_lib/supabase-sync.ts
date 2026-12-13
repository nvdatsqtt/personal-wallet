import type { LedgerSnapshot } from "../../shared/ledger.types.js";

/** Tùy chọn kết nối Supabase PostgREST phục vụ cả production và unit test */
export interface SupabaseClientOptions {
  url?: string;
  serviceRoleKey?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Kiểm tra cấu hình môi trường có đang bật Supabase Cloud hay không.
 */
export function hasSupabaseConfig(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    (env.SUPABASE_URL || "").trim() && (env.SUPABASE_SERVICE_ROLE_KEY || "").trim()
  );
}

function resolveSupabaseCredentials(options?: SupabaseClientOptions): {
  url: string;
  key: string;
  fetchImpl: typeof fetch;
} {
  const url = (options?.url ?? process.env.SUPABASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  const key = (
    options?.serviceRoleKey ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    ""
  ).trim();

  if (!url || !key) {
    throw new Error("Máy chủ chưa cấu hình SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.");
  }

  return {
    url,
    key,
    fetchImpl: options?.fetchImpl ?? globalThis.fetch.bind(globalThis),
  };
}

/**
 * Kiểm tra kết nối HTTPS tới Supabase PostgREST và xác minh bảng `zma_users` đã sẵn sàng.
 */
export async function checkSupabaseHealth(
  options?: SupabaseClientOptions
): Promise<void> {
  const { url, key, fetchImpl } = resolveSupabaseCredentials(options);
  const response = await fetchImpl(
    `${url}/rest/v1/zma_users?select=zalo_user_id&limit=1`,
    {
      method: "GET",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    }
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Supabase không phản hồi hợp lệ (HTTP ${response.status})${detail ? `: ${detail.slice(0, 120)}` : ""}`
    );
  }
}

/**
 * Thực thi đồng bộ hai chiều Last-Write-Wins nguyên tử qua hàm RPC `public.zma_sync_ledger` trên Supabase.
 *
 * @param zaloUserId - Mã người dùng Zalo đã được xác thực
 * @param displayName - Tên hiển thị Zalo
 * @param clientSnapshot - Bản chụp dữ liệu Sổ Thu Chi từ thiết bị gửi lên
 * @param options - Tùy chọn cấu hình (phục vụ kiểm thử đơn vị)
 * @returns Bản chụp hợp nhất mới nhất cùng mốc thời gian đồng bộ
 */
export async function syncLedgerWithSupabase(
  zaloUserId: string,
  displayName: string,
  clientSnapshot: LedgerSnapshot,
  options?: SupabaseClientOptions
): Promise<{ syncedAt: string; snapshot: LedgerSnapshot }> {
  const { url, key, fetchImpl } = resolveSupabaseCredentials(options);

  const response = await fetchImpl(`${url}/rest/v1/rpc/zma_sync_ledger`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      p_zalo_user_id: zaloUserId,
      p_display_name: displayName,
      p_snapshot: clientSnapshot,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Lỗi đồng bộ Supabase RPC (HTTP ${response.status})${detail ? `: ${detail.slice(0, 160)}` : ""}`
    );
  }

  const merged = (await response.json()) as LedgerSnapshot;
  return {
    syncedAt: new Date().toISOString(),
    snapshot: {
      wallets: Array.isArray(merged?.wallets) ? merged.wallets : [],
      categories: Array.isArray(merged?.categories) ? merged.categories : [],
      transactions: Array.isArray(merged?.transactions) ? merged.transactions : [],
      budgets: Array.isArray(merged?.budgets) ? merged.budgets : [],
      commitments: Array.isArray(merged?.commitments) ? merged.commitments : [],
    },
  };
}

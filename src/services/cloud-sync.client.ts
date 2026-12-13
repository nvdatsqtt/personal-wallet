import type {
  LedgerSnapshot,
  SyncRequestPayload,
  SyncResponsePayload,
} from "../../shared/ledger.types";
import type { NotificationFilterRules } from "../../shared/notification-rules";
import type {
  IngestLogRecord,
  PlatformAdapter,
} from "../adapters/platform.adapter";

const DEFAULT_SYNC_TIMEOUT_MS = 12_000;

/**
 * Kiểm tra URL máy chủ đồng bộ Vercel có dùng giao thức an toàn (HTTPS hoặc localhost) hay không.
 */
export function validateCloudApiUrl(rawUrl: string): string {
  const clean = rawUrl.trim().replace(/\/+$/, "");
  if (!clean) {
    throw new Error("Chưa cấu hình URL máy chủ Vercel để đồng bộ Cloud DB.");
  }

  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error("URL máy chủ đồng bộ không đúng định dạng.");
  }

  const isLocal =
    parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
    throw new Error("URL đồng bộ bắt buộc sử dụng HTTPS (chỉ cho phép HTTP trên localhost).");
  }
  return clean;
}

/**
 * Khách đồng bộ gọi endpoint `/api/sync` trên Vercel để hợp nhất dữ liệu với Supabase Cloud.
 * Tự động định tuyến qua Rust `reqwest` khi chạy trên Tauri Android để tránh CORS trên WebView.
 */
export class CloudSyncClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly adapter?: PlatformAdapter;

  constructor(options: {
    baseUrl: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
    adapter?: PlatformAdapter;
  }) {
    this.baseUrl = options.baseUrl.trim().replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? DEFAULT_SYNC_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.adapter = options.adapter;
  }

  /**
   * Đẩy bản chụp cục bộ lên Vercel API và nhận lại bản chụp hợp nhất mới nhất từ Cloud DB.
   */
  async syncBidirectional(
    _accessToken: string | null,
    snapshot: LedgerSnapshot,
    clientSyncedAt?: string,
    authExtras?: { syncPasskey?: string; zaloUserId?: string }
  ): Promise<SyncResponsePayload> {
    let validUrl: string;
    try {
      validUrl = validateCloudApiUrl(this.baseUrl);
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "URL không hợp lệ.",
      };
    }

    const cleanPasskey = (authExtras?.syncPasskey || "").trim();
    if (!cleanPasskey) {
      return {
        ok: false,
        message:
          "Vui lòng nhập Mã khóa đồng bộ (Sync Passkey) ở mục Cài đặt trước khi đồng bộ.",
      };
    }

    const cleanUserId = (authExtras?.zaloUserId || "").trim() || "owner_default";
    const payload: SyncRequestPayload = { clientSyncedAt, snapshot };

    // Ưu tiên gọi qua tầng Rust native trên Tauri Android/Desktop để vượt qua hạn chế CORS WebView
    if (this.adapter?.isNativeTauri()) {
      try {
        return await this.adapter.cloudSync({
          baseUrl: validUrl,
          syncPasskey: cleanPasskey,
          userId: cleanUserId,
          payload,
        });
      } catch (error) {
        return {
          ok: false,
          message:
            error instanceof Error
              ? error.message
              : "Lỗi đồng bộ từ lõi Rust. Dữ liệu vẫn được giữ an toàn cục bộ.",
        };
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Sync-Passkey": cleanPasskey,
        "X-Zalo-User-Id": cleanUserId,
      };

      const response = await this.fetchImpl(`${validUrl}/api/sync`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as SyncResponsePayload | null;
      if (!response.ok || !data?.ok) {
        return {
          ok: false,
          statusCode: response.status,
          message:
            data?.message || `Máy chủ đồng bộ từ chối yêu cầu (HTTP ${response.status}).`,
        };
      }

      return {
        ...data,
        statusCode: response.status,
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return {
          ok: false,
          message: "Quá thời gian chờ đồng bộ (Vercel cold-start hoặc mạng chậm). Vui lòng thử lại.",
        };
      }
      return {
        ok: false,
        message: "Không thể kết nối tới máy chủ đồng bộ. Dữ liệu vẫn được giữ an toàn cục bộ.",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Tải 10 bản ghi nhật ký thông báo gần nhất mà Webhook `/api/ingest-notification` đã nhận.
   */
  async fetchIngestLogs(auth: {
    syncPasskey?: string;
    zaloUserId?: string;
    limit?: number;
  }): Promise<{
    ok: boolean;
    logs: IngestLogRecord[];
    message: string;
  }> {
    let validUrl: string;
    try {
      validUrl = validateCloudApiUrl(this.baseUrl);
    } catch (error) {
      return {
        ok: false,
        logs: [],
        message: error instanceof Error ? error.message : "URL không hợp lệ.",
      };
    }

    const cleanPasskey = (auth.syncPasskey || "").trim();
    if (!cleanPasskey) {
      return {
        ok: false,
        logs: [],
        message: "Vui lòng nhập Mã khóa đồng bộ (Sync Passkey) trước khi xem nhật ký.",
      };
    }

    const cleanUserId = (auth.zaloUserId || "").trim() || "owner_default";
    const limit = auth.limit ?? 10;

    if (this.adapter?.isNativeTauri()) {
      try {
        return await this.adapter.fetchIngestLogs({
          baseUrl: validUrl,
          syncPasskey: cleanPasskey,
          userId: cleanUserId,
          limit,
        });
      } catch (error) {
        return {
          ok: false,
          logs: [],
          message:
            error instanceof Error
              ? error.message
              : "Không tải được nhật ký thông báo từ Rust.",
        };
      }
    }

    try {
      const headers: Record<string, string> = {
        "X-Sync-Passkey": cleanPasskey,
        "X-Zalo-User-Id": cleanUserId,
      };
      const response = await this.fetchImpl(
        `${validUrl}/api/ingest-notification?limit=${limit}`,
        { method: "GET", headers }
      );
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        logs?: IngestLogRecord[];
        message?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        return {
          ok: false,
          logs: [],
          message: data?.message || `Không tải được nhật ký (HTTP ${response.status}).`,
        };
      }
      return {
        ok: true,
        logs: Array.isArray(data.logs) ? data.logs : [],
        message: data.message || "Đã tải nhật ký thông báo tự động.",
      };
    } catch {
      return {
        ok: false,
        logs: [],
        message: "Không thể kết nối máy chủ để tải nhật ký thông báo.",
      };
    }
  }

  /**
   * Tải bộ quy tắc lọc chống thông báo rác từ Cloud (`/api/notification-rules`).
   */
  async getNotificationRules(auth: {
    syncPasskey?: string;
    zaloUserId?: string;
  }): Promise<{
    ok: boolean;
    rules?: NotificationFilterRules;
    message: string;
  }> {
    let validUrl: string;
    try {
      validUrl = validateCloudApiUrl(this.baseUrl);
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "URL không hợp lệ.",
      };
    }

    const cleanPasskey = (auth.syncPasskey || "").trim();
    if (!cleanPasskey) {
      return {
        ok: false,
        message: "Vui lòng nhập Mã khóa đồng bộ (Sync Passkey) trước khi tải quy tắc lọc.",
      };
    }

    const cleanUserId = (auth.zaloUserId || "").trim() || "owner_default";
    if (this.adapter?.isNativeTauri()) {
      try {
        return await this.adapter.getNotificationRules({
          baseUrl: validUrl,
          syncPasskey: cleanPasskey,
          userId: cleanUserId,
        });
      } catch (error) {
        return {
          ok: false,
          message:
            error instanceof Error
              ? error.message
              : "Không tải được quy tắc lọc từ Rust.",
        };
      }
    }

    try {
      const response = await this.fetchImpl(`${validUrl}/api/notification-rules`, {
        method: "GET",
        headers: {
          "X-Sync-Passkey": cleanPasskey,
          "X-Zalo-User-Id": cleanUserId,
        },
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        rules?: NotificationFilterRules;
        message?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        return {
          ok: false,
          message: data?.message || `Không tải được quy tắc lọc (HTTP ${response.status}).`,
        };
      }
      return {
        ok: true,
        rules: data.rules,
        message: data.message || "Đã tải bộ quy tắc lọc thông báo.",
      };
    } catch {
      return {
        ok: false,
        message: "Không thể kết nối máy chủ để tải quy tắc lọc.",
      };
    }
  }

  /**
   * Lưu bộ quy tắc lọc chống thông báo rác lên Cloud (`PUT /api/notification-rules`).
   */
  async saveNotificationRules(auth: {
    syncPasskey?: string;
    zaloUserId?: string;
    rules: NotificationFilterRules;
  }): Promise<{
    ok: boolean;
    rules?: NotificationFilterRules;
    message: string;
  }> {
    let validUrl: string;
    try {
      validUrl = validateCloudApiUrl(this.baseUrl);
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "URL không hợp lệ.",
      };
    }

    const cleanPasskey = (auth.syncPasskey || "").trim();
    if (!cleanPasskey) {
      return {
        ok: false,
        message: "Vui lòng nhập Mã khóa đồng bộ (Sync Passkey) trước khi lưu quy tắc lọc.",
      };
    }

    const cleanUserId = (auth.zaloUserId || "").trim() || "owner_default";
    if (this.adapter?.isNativeTauri()) {
      try {
        return await this.adapter.saveNotificationRules({
          baseUrl: validUrl,
          syncPasskey: cleanPasskey,
          userId: cleanUserId,
          rules: auth.rules,
        });
      } catch (error) {
        return {
          ok: false,
          message:
            error instanceof Error
              ? error.message
              : "Không lưu được quy tắc lọc từ Rust.",
        };
      }
    }

    try {
      const response = await this.fetchImpl(`${validUrl}/api/notification-rules`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Sync-Passkey": cleanPasskey,
          "X-Zalo-User-Id": cleanUserId,
        },
        body: JSON.stringify({ rules: auth.rules }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        rules?: NotificationFilterRules;
        message?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        return {
          ok: false,
          message: data?.message || `Không lưu được quy tắc lọc (HTTP ${response.status}).`,
        };
      }
      return {
        ok: true,
        rules: data.rules,
        message: data.message || "Đã lưu bộ quy tắc lọc lên Cloud.",
      };
    } catch {
      return {
        ok: false,
        message: "Không thể kết nối máy chủ để lưu quy tắc lọc.",
      };
    }
  }
}

import type { NotificationFilterRules } from "../shared/notification-rules.js";
import { verifySyncPasskeyIdentity } from "./_lib/auth.js";
import { handleCorsPreflight, jsonResponse } from "./_lib/cors.js";
import {
  loadNotificationRulesFromSupabase,
  saveNotificationRulesToSupabase,
} from "./_lib/notification-rules-store.js";
import { hasSupabaseConfig } from "./_lib/supabase-sync.js";

function getSupabaseRestConfig(): { url: string; key: string } {
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) {
    throw new Error("Máy chủ chưa cấu hình SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.");
  }
  return { url, key };
}

/**
 * Endpoint đọc (`GET`) và cập nhật (`PUT`) bộ quy tắc lọc chống thông báo rác trên Supabase.
 * Đường dẫn: `/api/notification-rules`
 */
export default {
  async fetch(request: Request): Promise<Response> {
    const origin = request.headers.get("origin");
    if (request.method === "OPTIONS") {
      return handleCorsPreflight(origin);
    }

    if (request.method !== "GET" && request.method !== "PUT") {
      return jsonResponse(
        { ok: false, message: "Chỉ hỗ trợ phương thức GET hoặc PUT." },
        405,
        origin
      );
    }

    let identity;
    try {
      identity = verifySyncPasskeyIdentity(
        request.headers.get("x-sync-passkey"),
        request.headers.get("x-user-id") ||
          request.headers.get("x-zalo-user-id") ||
          process.env.ZALO_REMINDER_USER_ID ||
          null
      );
    } catch (error) {
      return jsonResponse(
        {
          ok: false,
          message:
            error instanceof Error ? error.message : "Xác thực cấu hình lọc thất bại.",
        },
        401,
        origin
      );
    }

    if (!hasSupabaseConfig()) {
      return jsonResponse(
        { ok: false, message: "Máy chủ chưa cấu hình Supabase Cloud." },
        503,
        origin
      );
    }

    const { url, key } = getSupabaseRestConfig();

    if (request.method === "GET") {
      try {
        const rules = await loadNotificationRulesFromSupabase({
          supabaseUrl: url,
          serviceRoleKey: key,
          zaloUserId: identity.zaloUserId,
        });
        return jsonResponse(
          {
            ok: true,
            rules,
            message: "Đã tải bộ quy tắc lọc thông báo từ Cloud.",
          },
          200,
          origin
        );
      } catch (error) {
        return jsonResponse(
          {
            ok: false,
            message:
              error instanceof Error ? error.message : "Không thể tải quy tắc lọc thông báo.",
          },
          500,
          origin
        );
      }
    }

    let payload: { rules?: Partial<NotificationFilterRules> };
    try {
      payload = (await request.json()) as { rules?: Partial<NotificationFilterRules> };
      if (!payload || typeof payload !== "object") {
        throw new Error("Payload không hợp lệ.");
      }
    } catch {
      return jsonResponse(
        { ok: false, message: "Dữ liệu quy tắc gửi lên không đúng định dạng JSON." },
        400,
        origin
      );
    }

    try {
      const saved = await saveNotificationRulesToSupabase({
        supabaseUrl: url,
        serviceRoleKey: key,
        zaloUserId: identity.zaloUserId,
        rules: payload.rules ?? (payload as Partial<NotificationFilterRules>),
      });

      return jsonResponse(
        {
          ok: true,
          rules: saved,
          message: "Đã lưu bộ quy tắc lọc thông báo lên Cloud.",
        },
        200,
        origin
      );
    } catch (error) {
      return jsonResponse(
        {
          ok: false,
          message:
            error instanceof Error ? error.message : "Lỗi máy chủ khi lưu quy tắc lọc.",
        },
        500,
        origin
      );
    }
  },
};

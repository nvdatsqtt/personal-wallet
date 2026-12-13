import type { SyncRequestPayload } from "../shared/ledger.types.js";
import { verifySyncPasskeyIdentity } from "./_lib/auth.js";
import { handleCorsPreflight, jsonResponse } from "./_lib/cors.js";
import {
  hasSupabaseConfig,
  syncLedgerWithSupabase,
} from "./_lib/supabase-sync.js";

/**
 * Endpoint đồng bộ hai chiều Sổ Thu Chi giữa Web Vercel / Android APK và Supabase Cloud.
 * Đường dẫn: `POST /api/sync`
 */
export default {
  async fetch(request: Request): Promise<Response> {
    const origin = request.headers.get("origin");
    if (request.method === "OPTIONS") {
      return handleCorsPreflight(origin);
    }
    if (request.method !== "POST") {
      return jsonResponse(
        { ok: false, message: "Chỉ hỗ trợ phương thức POST." },
        405,
        origin
      );
    }

    let identity;
    try {
      identity = verifySyncPasskeyIdentity(
        request.headers.get("x-sync-passkey"),
        request.headers.get("x-user-id") || request.headers.get("x-zalo-user-id")
      );
    } catch (error) {
      return jsonResponse(
        {
          ok: false,
          message:
            error instanceof Error ? error.message : "Xác thực đồng bộ thất bại.",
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

    let body: SyncRequestPayload;
    try {
      body = (await request.json()) as SyncRequestPayload;
      if (!body || !body.snapshot || !Array.isArray(body.snapshot.transactions)) {
        throw new Error("Thiếu cấu trúc snapshot hợp lệ.");
      }
    } catch {
      return jsonResponse(
        {
          ok: false,
          message: "Dữ liệu đồng bộ gửi lên không đúng định dạng JSON.",
        },
        400,
        origin
      );
    }

    try {
      const result = await syncLedgerWithSupabase(
        identity.zaloUserId,
        identity.displayName,
        body.snapshot
      );

      return jsonResponse(
        {
          ok: true,
          zaloUserId: identity.zaloUserId,
          syncedAt: result.syncedAt,
          snapshot: result.snapshot,
          message: "Đồng bộ hai chiều với Supabase Cloud thành công.",
        },
        200,
        origin
      );
    } catch (error) {
      return jsonResponse(
        {
          ok: false,
          message:
            error instanceof Error
              ? error.message
              : "Lỗi máy chủ khi đồng bộ cơ sở dữ liệu.",
        },
        500,
        origin
      );
    }
  },
};

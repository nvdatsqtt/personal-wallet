import { handleCorsPreflight, jsonResponse } from "./_lib/cors.js";
import { runReminderCheckForUser, safeCompareSecret } from "./_lib/reminders.js";
import { hasSupabaseConfig } from "./_lib/supabase-sync.js";

function isAuthorizedCronRequest(
  request: Request,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  const cronSecret = (env.CRON_SECRET || "").trim().replace(/^["']+|["']+$/g, "").trim();
  const authHeader = (request.headers.get("authorization") || "").trim();
  if (cronSecret && authHeader.startsWith("Bearer ")) {
    const providedBearer = authHeader.slice(7).trim();
    if (providedBearer && safeCompareSecret(providedBearer, cronSecret)) {
      return true;
    }
  }

  const syncPasskey = (env.SYNC_PASSKEY || "").trim().replace(/^["']+|["']+$/g, "").trim();
  const passkeyHeader = (request.headers.get("x-sync-passkey") || "").trim();
  if (syncPasskey && passkeyHeader && safeCompareSecret(passkeyHeader, syncPasskey)) {
    return true;
  }

  return false;
}

/**
 * Endpoint Vercel Cron hàng ngày (08:00 giờ Việt Nam = `0 1 * * *` UTC) nhắc lịch đóng trả góp,
 * hạn trả sau PayLater và chi phí cố định hàng tháng.
 */
export async function handleCronReminders(
  request: Request,
  options?: { fetchImpl?: typeof fetch; env?: NodeJS.ProcessEnv; now?: Date }
): Promise<Response> {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") {
    return handleCorsPreflight(origin);
  }
  if (request.method !== "GET" && request.method !== "POST") {
    return jsonResponse(
      { ok: false, message: "Chỉ hỗ trợ phương thức GET hoặc POST." },
      405,
      origin
    );
  }

  const env = options?.env ?? process.env;
  if (!isAuthorizedCronRequest(request, env)) {
    return jsonResponse(
      {
        ok: false,
        message: "Không có quyền thực thi lịch nhắc hạn (thiếu CRON_SECRET hoặc X-Sync-Passkey).",
      },
      401,
      origin
    );
  }

  if (!hasSupabaseConfig(env)) {
    return jsonResponse(
      { ok: false, message: "Máy chủ chưa cấu hình Supabase Cloud." },
      503,
      origin
    );
  }

  const urlObj = new URL(request.url);
  const dryRun = urlObj.searchParams.get("dryRun") === "1";
  const includeUpcoming = urlObj.searchParams.get("includeUpcoming") === "1";
  const zaloUserId = (
    urlObj.searchParams.get("zaloUserId") ||
    request.headers.get("x-user-id") ||
    request.headers.get("x-zalo-user-id") ||
    env.ZALO_REMINDER_USER_ID ||
    "owner_default"
  ).trim();

  const leadDays = Number(env.REMINDER_LEAD_DAYS || 3) || 3;

  try {
    const result = await runReminderCheckForUser({
      zaloUserId,
      supabaseUrl: env.SUPABASE_URL || "",
      serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY || "",
      botToken: env.ZALO_BOT_TOKEN,
      chatId: env.ZALO_REMINDER_CHAT_ID,
      dryRun,
      includeUpcoming,
      leadDays,
      now: options?.now,
      fetchImpl: options?.fetchImpl,
    });

    return jsonResponse(
      {
        ok: true,
        dryRun,
        result,
        message:
          result.dueCount === 0
            ? "Không có khoản định kỳ nào sắp đến hạn hoặc quá hạn hôm nay."
            : dryRun
              ? `Tìm thấy ${result.dueCount} khoản cần nhắc (chế độ dryRun).`
              : result.sent
                ? `Đã gửi tin nhắn nhắc ${result.dueCount} khoản thành công.`
                : `Tìm thấy ${result.dueCount} khoản cần nhắc nhưng chưa gửi được thông báo: ${result.zaloBotError || "Thiếu cấu hình Bot"}`,
      },
      200,
      origin
    );
  } catch (error) {
    return jsonResponse(
      {
        ok: false,
        message: error instanceof Error ? error.message : "Lỗi máy chủ khi chạy Cron nhắc hạn.",
      },
      500,
      origin
    );
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    return handleCronReminders(request);
  },
};

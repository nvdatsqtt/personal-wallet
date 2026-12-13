import crypto from "node:crypto";
import type { CategoryItem, WalletAccount, WalletKind } from "../shared/ledger.types.js";
import { NOTIFICATION_RULES_DEDUPE_KEY } from "../shared/notification-rules.js";
import { verifySyncPasskeyIdentity } from "./_lib/auth.js";
import { handleCorsPreflight, jsonResponse } from "./_lib/cors.js";
import { parseNotificationPayloadWithDiagnostics } from "./_lib/notification-parser.js";
import { loadNotificationRulesFromSupabase } from "./_lib/notification-rules-store.js";
import { hasSupabaseConfig } from "./_lib/supabase-sync.js";

interface IngestRequestBody {
  text?: string;
  title?: string;
  source?: string;
  package?: string;
  app_name?: string;
  occurredOn?: string;
  idempotencyKey?: string;
  passkey?: string;
  zaloUserId?: string;
}

async function parseFlexibleIngestBody(request: Request): Promise<IngestRequestBody> {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  const rawBody = await request.text();
  const query = new URL(request.url).searchParams;

  const queryDefaults: Partial<IngestRequestBody> = {
    source: query.get("source") || undefined,
    title: query.get("title") || undefined,
    text: query.get("text") || undefined,
    occurredOn: query.get("occurredOn") || undefined,
  };

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(rawBody);
    return {
      ...queryDefaults,
      source: params.get("source") || queryDefaults.source,
      package: params.get("package") || undefined,
      app_name: params.get("app_name") || undefined,
      title: params.get("title") || queryDefaults.title,
      text: params.get("text") || queryDefaults.text,
      occurredOn: params.get("occurredOn") || queryDefaults.occurredOn,
      idempotencyKey: params.get("idempotencyKey") || undefined,
      passkey: params.get("passkey") || undefined,
      zaloUserId: params.get("zaloUserId") || undefined,
    };
  }

  if (contentType.includes("text/plain")) {
    return {
      ...queryDefaults,
      text: rawBody.trim() || queryDefaults.text,
    };
  }

  if (!rawBody.trim() && queryDefaults.text) {
    return queryDefaults;
  }

  try {
    return { ...queryDefaults, ...(JSON.parse(rawBody) as IngestRequestBody) };
  } catch {
    const sanitized = rawBody.replace(/[\u0000-\u001F]+/g, " ");
    return { ...queryDefaults, ...(JSON.parse(sanitized) as IngestRequestBody) };
  }
}

interface SupabaseWalletRow {
  id: string;
  name: string;
  kind: string;
  initial_balance: number;
  icon: string;
  color: string;
  is_default: boolean;
  exclude_from_total: boolean;
  is_archived: boolean;
  updated_at: string;
  deleted_at: string | null;
}

interface SupabaseCategoryRow {
  id: string;
  name: string;
  type: "expense" | "income";
  icon: string;
  color: string;
  is_system: boolean;
  is_archived: boolean;
  updated_at: string;
  deleted_at: string | null;
}

interface SupabaseIngestRow {
  transaction_id: string;
}

export function computeNotificationDedupeKey(
  zaloUserId: string,
  payload: {
    idempotencyKey?: string;
    occurredOn: string;
    source?: string;
    title?: string;
    text: string;
  }
): string {
  const raw = payload.idempotencyKey
    ? `${zaloUserId}|key:${payload.idempotencyKey.trim()}`
    : `${zaloUserId}|${payload.occurredOn}|${(payload.source || "").trim().toLowerCase()}|${(payload.title || "").trim()}|${payload.text.trim()}`;
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function getSupabaseRestConfig(): { url: string; key: string } {
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) {
    throw new Error("Máy chủ chưa cấu hình SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.");
  }
  return { url, key };
}

/**
 * Endpoint nhận thông báo biến động số dư từ MacroDroid (POST) hoặc xem nhật ký (GET),
 * có áp dụng bộ quy tắc lọc chống thông báo rác của từng người dùng.
 */
export async function handleIngestNotification(
  request: Request,
  options?: { fetchImpl?: typeof fetch; expectedPasskey?: string }
): Promise<Response> {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") {
    return handleCorsPreflight(origin);
  }

  if (request.method === "GET") {
    const rawPasskey = request.headers.get("x-sync-passkey");
    const rawUserId =
      request.headers.get("x-user-id") ||
      request.headers.get("x-zalo-user-id") ||
      process.env.ZALO_REMINDER_USER_ID ||
      null;
    let identity;
    try {
      identity = verifySyncPasskeyIdentity(rawPasskey, rawUserId, {
        expectedPasskey: options?.expectedPasskey,
      });
    } catch (error) {
      return jsonResponse(
        {
          ok: false,
          message:
            error instanceof Error ? error.message : "Xác thực xem nhật ký thất bại.",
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

    const limitParam = Number(new URL(request.url).searchParams.get("limit") || 10);
    const safeLimit = Math.min(20, Math.max(1, Number.isFinite(limitParam) ? Math.round(limitParam) : 10));
    const fetchImpl = options?.fetchImpl ?? globalThis.fetch.bind(globalThis);
    const { url, key } = getSupabaseRestConfig();
    const encodedUid = encodeURIComponent(identity.zaloUserId);
    const encodedCfgKey = encodeURIComponent(NOTIFICATION_RULES_DEDUPE_KEY);

    try {
      const logRes = await fetchImpl(
        `${url}/rest/v1/zma_notification_ingests?zalo_user_id=eq.${encodedUid}&dedupe_key=neq.${encodedCfgKey}&select=transaction_id,source,raw_text,created_at&order=created_at.desc&limit=${safeLimit}`,
        {
          method: "GET",
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
          },
        }
      );
      if (!logRes.ok) {
        throw new Error(`Không thể tải nhật ký Webhook (HTTP ${logRes.status}).`);
      }
      const logs = (await logRes.json()) as Array<{
        transaction_id: string;
        source: string;
        raw_text: string;
        created_at: string;
      }>;
      return jsonResponse(
        {
          ok: true,
          zaloUserId: identity.zaloUserId,
          logs,
          message: `Đã tải ${logs.length} nhật ký thông báo gần nhất.`,
        },
        200,
        origin
      );
    } catch (error) {
      return jsonResponse(
        {
          ok: false,
          message:
            error instanceof Error ? error.message : "Lỗi máy chủ khi tải nhật ký Webhook.",
        },
        500,
        origin
      );
    }
  }

  if (request.method !== "POST") {
    return jsonResponse(
      { ok: false, message: "Chỉ hỗ trợ phương thức GET hoặc POST." },
      405,
      origin
    );
  }

  let body: IngestRequestBody;
  try {
    body = await parseFlexibleIngestBody(request);
  } catch {
    return jsonResponse(
      {
        ok: false,
        message:
          "Nội dung gửi lên không đúng định dạng (hỗ trợ JSON, Form URL Encoded hoặc Text thuần).",
      },
      400,
      origin
    );
  }

  const effectiveSource = [body.source, body.package, body.app_name]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(" ")
    .trim();

  const rawPasskey = request.headers.get("x-sync-passkey") || body.passkey || null;
  const rawUserId =
    request.headers.get("x-user-id") ||
    request.headers.get("x-zalo-user-id") ||
    body.zaloUserId ||
    process.env.ZALO_REMINDER_USER_ID ||
    null;

  let identity;
  try {
    identity = verifySyncPasskeyIdentity(rawPasskey, rawUserId, {
      expectedPasskey: options?.expectedPasskey,
    });
  } catch (error) {
    return jsonResponse(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : "Xác thực Webhook thất bại.",
      },
      401,
      origin
    );
  }

  const cleanText = (body.text || "").trim();
  if (!cleanText || cleanText.length > 1000) {
    return jsonResponse(
      {
        ok: false,
        message: "Trường text thông báo không được để trống và tối đa 1000 ký tự.",
      },
      400,
      origin
    );
  }

  if (!hasSupabaseConfig()) {
    return jsonResponse(
      {
        ok: false,
        message: "Máy chủ chưa cấu hình Supabase Cloud để lưu giao dịch tự động.",
      },
      503,
      origin
    );
  }

  const fetchImpl = options?.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const { url, key } = getSupabaseRestConfig();
  const baseHeaders = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
  const encodedUid = encodeURIComponent(identity.zaloUserId);

  try {
    // 1. Tải danh sách ví, danh mục và bộ quy tắc lọc của người dùng từ Supabase
    const [walletRes, catRes, filterRules] = await Promise.all([
      fetchImpl(
        `${url}/rest/v1/zma_wallets?zalo_user_id=eq.${encodedUid}&deleted_at=is.null&is_archived=eq.false`,
        { method: "GET", headers: baseHeaders }
      ),
      fetchImpl(
        `${url}/rest/v1/zma_categories?zalo_user_id=eq.${encodedUid}&deleted_at=is.null&is_archived=eq.false`,
        { method: "GET", headers: baseHeaders }
      ),
      loadNotificationRulesFromSupabase({
        supabaseUrl: url,
        serviceRoleKey: key,
        zaloUserId: identity.zaloUserId,
        fetchImpl,
      }),
    ]);

    if (!walletRes.ok || !catRes.ok) {
      throw new Error("Không thể tải danh sách ví và danh mục từ Supabase.");
    }

    const walletRows = (await walletRes.json()) as SupabaseWalletRow[];
    const catRows = (await catRes.json()) as SupabaseCategoryRow[];

    const wallets: WalletAccount[] = walletRows.map((w) => ({
      id: w.id,
      name: w.name,
      kind: w.kind as WalletKind,
      initialBalance: Number(w.initial_balance || 0),
      icon: w.icon,
      color: w.color,
      isDefault: Boolean(w.is_default),
      excludeFromTotal: Boolean(w.exclude_from_total),
      isArchived: Boolean(w.is_archived),
      updatedAt: w.updated_at,
      deletedAt: w.deleted_at ?? undefined,
    }));

    const categories: CategoryItem[] = catRows.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      icon: c.icon,
      color: c.color,
      isSystem: Boolean(c.is_system),
      isArchived: Boolean(c.is_archived),
      updatedAt: c.updated_at,
      deletedAt: c.deleted_at ?? undefined,
    }));

    if (wallets.length === 0) {
      return jsonResponse(
        {
          ok: false,
          message:
            "Tài khoản chưa có ví nào trên Cloud. Hãy mở ứng dụng và bấm Đồng bộ ngay ít nhất 1 lần.",
        },
        400,
        origin
      );
    }

    // 2. Bóc tách nội dung thông báo theo bộ quy tắc lọc chống rác
    const diagnostics = parseNotificationPayloadWithDiagnostics(
      {
        text: cleanText,
        title: body.title,
        source: effectiveSource || undefined,
        occurredOn: body.occurredOn,
      },
      wallets,
      categories,
      filterRules
    );

    if (!diagnostics.accepted || !diagnostics.parsed) {
      return jsonResponse(
        {
          ok: true,
          ignored: true,
          rejectedBy: diagnostics.rejectedBy,
          message: `Đã bỏ qua thông báo rác: ${diagnostics.reason}`,
        },
        200,
        origin
      );
    }

    const parsed = diagnostics.parsed;

    // 3. Kiểm tra chống trùng theo khóa idempotency
    const dedupeKey = computeNotificationDedupeKey(identity.zaloUserId, {
      idempotencyKey: body.idempotencyKey,
      occurredOn: parsed.occurredOn,
      source: effectiveSource || undefined,
      title: body.title,
      text: cleanText,
    });

    const dupRes = await fetchImpl(
      `${url}/rest/v1/zma_notification_ingests?zalo_user_id=eq.${encodedUid}&dedupe_key=eq.${encodeURIComponent(dedupeKey)}&select=transaction_id&limit=1`,
      { method: "GET", headers: baseHeaders }
    );
    if (dupRes.ok) {
      const existing = (await dupRes.json()) as SupabaseIngestRow[];
      if (existing.length > 0) {
        return jsonResponse(
          {
            ok: true,
            duplicate: true,
            transactionId: existing[0].transaction_id,
            message: "Thông báo này đã được ghi nhận trước đó (bỏ qua bản trùng).",
          },
          200,
          origin
        );
      }
    }

    // 4. Ghi giao dịch mới vào zma_transactions và lưu khóa chống trùng vào zma_notification_ingests
    const nowIso = new Date().toISOString();
    const txId = `tx_auto_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;

    const insertTxRes = await fetchImpl(`${url}/rest/v1/zma_transactions`, {
      method: "POST",
      headers: { ...baseHeaders, Prefer: "return=minimal" },
      body: JSON.stringify({
        zalo_user_id: identity.zaloUserId,
        id: txId,
        type: parsed.type,
        amount: parsed.amount,
        account_id: parsed.accountId,
        to_account_id: parsed.toAccountId ?? null,
        fee: 0,
        category_id: parsed.categoryId ?? null,
        note: parsed.note,
        occurred_on: parsed.occurredOn,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      }),
    });

    if (!insertTxRes.ok) {
      throw new Error(`Không thể ghi giao dịch mới lên Supabase (HTTP ${insertTxRes.status}).`);
    }

    const insertLogRes = await fetchImpl(`${url}/rest/v1/zma_notification_ingests`, {
      method: "POST",
      headers: { ...baseHeaders, Prefer: "return=minimal" },
      body: JSON.stringify({
        zalo_user_id: identity.zaloUserId,
        dedupe_key: dedupeKey,
        transaction_id: txId,
        source: effectiveSource || parsed.matchedBy,
        raw_text: cleanText.slice(0, 500),
      }),
    });

    if (!insertLogRes.ok) {
      throw new Error(`Không thể lưu nhật ký chống trùng thông báo (HTTP ${insertLogRes.status}).`);
    }

    return jsonResponse(
      {
        ok: true,
        duplicate: false,
        transactionId: txId,
        parsed,
        message: "Đã tự động ghi nhận giao dịch từ thông báo biến động số dư.",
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
            : "Lỗi máy chủ khi xử lý thông báo biến động số dư.",
      },
      500,
      origin
    );
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    return handleIngestNotification(request);
  },
};

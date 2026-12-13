import {
  DEFAULT_NOTIFICATION_FILTER_RULES,
  NOTIFICATION_RULES_DEDUPE_KEY,
  normalizeNotificationFilterRules,
  type NotificationFilterRules,
} from "../../shared/notification-rules.js";

/**
 * Đọc bộ quy tắc lọc thông báo của người dùng từ bảng `zma_notification_ingests` (khóa dành riêng).
 * Nếu chưa cấu hình trên Cloud thì trả về bộ quy tắc mặc định chống rác.
 */
export async function loadNotificationRulesFromSupabase(options: {
  supabaseUrl: string;
  serviceRoleKey: string;
  zaloUserId: string;
  fetchImpl?: typeof fetch;
}): Promise<NotificationFilterRules> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const encodedUid = encodeURIComponent(options.zaloUserId);
  const encodedKey = encodeURIComponent(NOTIFICATION_RULES_DEDUPE_KEY);

  const res = await fetchImpl(
    `${options.supabaseUrl}/rest/v1/zma_notification_ingests?zalo_user_id=eq.${encodedUid}&dedupe_key=eq.${encodedKey}&select=raw_text&limit=1`,
    {
      method: "GET",
      headers: {
        apikey: options.serviceRoleKey,
        Authorization: `Bearer ${options.serviceRoleKey}`,
      },
    }
  );

  if (!res.ok) {
    return { ...DEFAULT_NOTIFICATION_FILTER_RULES };
  }

  const rows = (await res.json()) as Array<{ raw_text?: string }>;
  const rawJson = rows[0]?.raw_text;
  if (!rawJson) {
    return { ...DEFAULT_NOTIFICATION_FILTER_RULES };
  }

  try {
    const parsed = JSON.parse(rawJson) as Partial<NotificationFilterRules>;
    return normalizeNotificationFilterRules(parsed);
  } catch {
    return { ...DEFAULT_NOTIFICATION_FILTER_RULES };
  }
}

/**
 * Lưu hoặc cập nhật bộ quy tắc lọc thông báo của người dùng lên Supabase bằng upsert.
 */
export async function saveNotificationRulesToSupabase(options: {
  supabaseUrl: string;
  serviceRoleKey: string;
  zaloUserId: string;
  rules: Partial<NotificationFilterRules>;
  fetchImpl?: typeof fetch;
}): Promise<NotificationFilterRules> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const normalized: NotificationFilterRules = {
    ...normalizeNotificationFilterRules(options.rules),
    updatedAt: new Date().toISOString(),
  };

  const res = await fetchImpl(
    `${options.supabaseUrl}/rest/v1/zma_notification_ingests?on_conflict=zalo_user_id,dedupe_key`,
    {
      method: "POST",
      headers: {
        apikey: options.serviceRoleKey,
        Authorization: `Bearer ${options.serviceRoleKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        zalo_user_id: options.zaloUserId,
        dedupe_key: NOTIFICATION_RULES_DEDUPE_KEY,
        transaction_id: "__config__",
        source: "system_rules",
        raw_text: JSON.stringify(normalized),
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Không thể lưu quy tắc lọc thông báo lên Supabase (HTTP ${res.status}).`);
  }

  return normalized;
}

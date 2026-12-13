import crypto from "node:crypto";
import {
  computeWalletBalancesShared,
  evaluateCommitmentsForDate,
} from "../../shared/commitments.utils.js";
import type {
  CommitmentDueItem,
  CommitmentKind,
  LedgerTransaction,
  RecurringCommitment,
  WalletAccount,
  WalletKind,
} from "../../shared/ledger.types.js";

/** Kết quả đánh giá và gửi tin nhắn nhắc lịch thanh toán */
export interface ReminderRunResult {
  dateVn: string;
  zaloUserId: string;
  dueCount: number;
  totalAmountDue: number;
  items: Array<{
    id: string;
    title: string;
    kind: CommitmentKind;
    amountDue: number;
    dueDay: number;
    daysUntilDue: number;
    urgency: CommitmentDueItem["urgency"];
  }>;
  messagePreview: string | null;
  sent: boolean;
  zaloBotError?: string;
}

/**
 * Định dạng tiền VND gọn gàng dùng trong tin nhắn nhắc việc Zalo Bot.
 */
function formatVndPlain(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} ₫`;
}

/**
 * Lấy đối tượng Date đại diện cho ngày/tháng/năm hiện tại theo múi giờ Việt Nam (UTC+7).
 */
export function getVietnamReferenceDate(now: Date = new Date()): {
  referenceDate: Date;
  dateLabelVi: string;
} {
  const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
  const vn = new Date(vnMs);
  const y = vn.getUTCFullYear();
  const m = vn.getUTCMonth();
  const d = vn.getUTCDate();
  return {
    referenceDate: new Date(y, m, d, 8, 0, 0),
    dateLabelVi: `${String(d).padStart(2, "0")}/${String(m + 1).padStart(2, "0")}/${y}`,
  };
}

/**
 * So sánh bí mật thời gian hằng số SHA-256 để xác thực `CRON_SECRET` hoặc `SYNC_PASSKEY`.
 */
export function safeCompareSecret(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Soạn nội dung tin nhắn tiếng Việt sạch (thuần văn bản, tránh lỗi cú pháp markdown với ký tự đặc biệt).
 */
export function formatReminderMessage(
  items: CommitmentDueItem[],
  dateLabelVi: string
): string | null {
  if (items.length === 0) return null;

  const lines: string[] = [`🔔 Nhắc lịch thanh toán Sổ Thu Chi (${dateLabelVi})`, ""];
  let total = 0;

  for (const item of items) {
    total += item.amountDue;
    const statusTag =
      item.urgency === "overdue"
        ? `[Quá hạn ${Math.abs(item.daysUntilDue)} ngày]`
        : item.daysUntilDue === 0
          ? "[Đến hạn hôm nay]"
          : `[Còn ${item.daysUntilDue} ngày]`;

    const termSuffix =
      item.commitment.kind === "installment" && item.commitment.totalTerms
        ? ` (Kỳ ${(item.commitment.paidTerms ?? 0) + 1}/${item.commitment.totalTerms})`
        : "";

    lines.push(
      `• ${statusTag} ${item.commitment.title}${termSuffix}: ${formatVndPlain(item.amountDue)} (Hạn ngày ${String(item.effectiveDueDay).padStart(2, "0")})`
    );
  }

  lines.push("");
  lines.push(`Tổng cần chuẩn bị: ${formatVndPlain(total)}`);
  lines.push("Mở Zalo Mini App Sổ Thu Chi -> Ví & Tài sản để bấm Thanh toán 1 chạm.");
  return lines.join("\n");
}

/**
 * Gửi tin nhắn nhắc việc chủ động tới người dùng qua Zalo Bot Platform API.
 */
export async function sendZaloBotTextMessage(options: {
  botToken: string;
  chatId: string;
  text: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; error?: string }> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const url = `https://bot-api.zaloplatforms.com/bot${options.botToken.trim()}/sendMessage`;

  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: options.chatId.trim(),
        text: options.text,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      error_code?: number;
      description?: string;
    };

    if (!response.ok || !data.ok) {
      return {
        ok: false,
        error: `Zalo Bot từ chối (HTTP ${response.status}, mã ${data.error_code ?? "?"}: ${data.description || "không rõ"})`,
      };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Lỗi mạng khi gọi Zalo Bot API",
    };
  }
}

/**
 * Tải dữ liệu ví, giao dịch và khoản cam kết từ Supabase cho 1 người dùng và thực thi kiểm tra nhắc hạn.
 */
export async function runReminderCheckForUser(options: {
  zaloUserId: string;
  supabaseUrl: string;
  serviceRoleKey: string;
  botToken?: string;
  chatId?: string;
  dryRun?: boolean;
  includeUpcoming?: boolean;
  leadDays?: number;
  now?: Date;
  fetchImpl?: typeof fetch;
}): Promise<ReminderRunResult> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const baseUrl = options.supabaseUrl.trim().replace(/\/+$/, "");
  const headers = {
    apikey: options.serviceRoleKey.trim(),
    Authorization: `Bearer ${options.serviceRoleKey.trim()}`,
  };
  const encodedUid = encodeURIComponent(options.zaloUserId);

  const [wRes, tRes, cRes] = await Promise.all([
    fetchImpl(`${baseUrl}/rest/v1/zma_wallets?zalo_user_id=eq.${encodedUid}&deleted_at=is.null`, {
      method: "GET",
      headers,
    }),
    fetchImpl(`${baseUrl}/rest/v1/zma_transactions?zalo_user_id=eq.${encodedUid}&deleted_at=is.null`, {
      method: "GET",
      headers,
    }),
    fetchImpl(
      `${baseUrl}/rest/v1/zma_commitments?zalo_user_id=eq.${encodedUid}&deleted_at=is.null&is_active=eq.true`,
      { method: "GET", headers }
    ),
  ]);

  if (!wRes.ok || !tRes.ok || !cRes.ok) {
    throw new Error("Không thể truy vấn dữ liệu nhắc hạn từ Supabase.");
  }

  const rawWallets = (await wRes.json()) as Array<Record<string, unknown>>;
  const rawTx = (await tRes.json()) as Array<Record<string, unknown>>;
  const rawCommitments = (await cRes.json()) as Array<Record<string, unknown>>;

  const wallets: WalletAccount[] = rawWallets.map((w) => ({
    id: String(w.id),
    name: String(w.name),
    kind: String(w.kind) as WalletKind,
    initialBalance: Number(w.initial_balance || 0),
    icon: String(w.icon || "wallet"),
    color: String(w.color || "#059669"),
    isDefault: Boolean(w.is_default),
    excludeFromTotal: Boolean(w.exclude_from_total),
    isArchived: Boolean(w.is_archived),
    updatedAt: String(w.updated_at || ""),
  }));

  const transactions: LedgerTransaction[] = rawTx.map((t) => ({
    id: String(t.id),
    type: String(t.type) as LedgerTransaction["type"],
    amount: Number(t.amount || 0),
    accountId: String(t.account_id),
    toAccountId: t.to_account_id ? String(t.to_account_id) : undefined,
    fee: Number(t.fee || 0) || undefined,
    categoryId: t.category_id ? String(t.category_id) : undefined,
    note: String(t.note || ""),
    occurredOn: String(t.occurred_on || ""),
    createdAt: String(t.created_at || ""),
    updatedAt: String(t.updated_at || ""),
  }));

  const commitments: RecurringCommitment[] = rawCommitments.map((c) => ({
    id: String(c.id),
    title: String(c.title),
    kind: String(c.kind) as CommitmentKind,
    amount: Number(c.amount || 0),
    dueDay: Number(c.due_day || 1),
    sourceAccountId: String(c.source_account_id),
    targetAccountId: c.target_account_id ? String(c.target_account_id) : undefined,
    categoryId: c.category_id ? String(c.category_id) : undefined,
    totalTerms: c.total_terms !== null && c.total_terms !== undefined ? Number(c.total_terms) : undefined,
    paidTerms: c.paid_terms !== null && c.paid_terms !== undefined ? Number(c.paid_terms) : undefined,
    lastPaidMonth: c.last_paid_month ? String(c.last_paid_month) : undefined,
    note: c.note ? String(c.note) : undefined,
    isActive: Boolean(c.is_active),
    updatedAt: String(c.updated_at || ""),
  }));

  const balances = computeWalletBalancesShared(wallets, transactions);
  const { referenceDate, dateLabelVi } = getVietnamReferenceDate(options.now);
  const evaluated = evaluateCommitmentsForDate({
    commitments,
    walletBalances: balances,
    referenceDate,
    leadDays: options.leadDays ?? 3,
  });

  const dueItems = evaluated.filter((item) => {
    if (item.urgency === "overdue" || item.urgency === "due_soon") return true;
    if (options.includeUpcoming && item.urgency === "upcoming") return true;
    return false;
  });

  const messagePreview = formatReminderMessage(dueItems, dateLabelVi);
  let sent = false;
  let zaloBotError: string | undefined;

  if (!options.dryRun && messagePreview && options.botToken && options.chatId) {
    const sendRes = await sendZaloBotTextMessage({
      botToken: options.botToken,
      chatId: options.chatId,
      text: messagePreview,
      fetchImpl,
    });
    sent = sendRes.ok;
    zaloBotError = sendRes.error;
  }

  return {
    dateVn: dateLabelVi,
    zaloUserId: options.zaloUserId,
    dueCount: dueItems.length,
    totalAmountDue: dueItems.reduce((acc, item) => acc + item.amountDue, 0),
    items: dueItems.map((item) => ({
      id: item.commitment.id,
      title: item.commitment.title,
      kind: item.commitment.kind,
      amountDue: item.amountDue,
      dueDay: item.effectiveDueDay,
      daysUntilDue: item.daysUntilDue,
      urgency: item.urgency,
    })),
    messagePreview,
    sent,
    zaloBotError,
  };
}

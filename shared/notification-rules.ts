import type {
  CategoryItem,
  TransactionType,
  WalletAccount,
} from "./ledger.types.js";
import {
  findWalletByToken,
  inferCategoryId,
  parseQuickTransactionText,
  stripVietnameseAccents,
} from "../src/services/quick-parser.service.js";

/** Dữ liệu đầu vào nhận từ MacroDroid (Android) hoặc bộ thử nghiệm */
export interface NotificationIngestInput {
  text: string;
  title?: string;
  source?: string;
  occurredOn?: string;
}

/** Kết quả bóc tách giao dịch từ thông báo biến động số dư ngân hàng / ví điện tử */
export interface ParsedBankNotification {
  type: TransactionType;
  amount: number;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note: string;
  occurredOn: string;
  matchedBy: "bank_notification" | "quick_shorthand";
}

/** Ánh xạ tùy chỉnh từ tên gói/ứng dụng gửi thông báo sang ví trong sổ */
export interface NotificationWalletMapping {
  sourcePattern: string;
  walletId: string;
}

/** Cấu hình bộ lọc và tự động khớp thông báo biến động số dư */
export interface NotificationFilterRules {
  /** Bắt buộc thông báo có dấu +/- hoặc từ khóa biến động số dư thật (tránh bắt nhầm số tiền khuyến mãi) */
  strictBalanceOnly: boolean;
  /** Danh sách từ khóa chặn rác (không dấu hoặc có dấu đều khớp) */
  ignoreKeywords: string[];
  /** Nếu khác rỗng, thông báo phải chứa ít nhất 1 từ khóa trong danh sách này mới được nhận */
  requireKeywords: string[];
  /** Nếu khác rỗng, nguồn thông báo (source/package/title) phải khớp ít nhất 1 mục mới được nhận */
  allowedSources: string[];
  /** Số tiền giao dịch tối thiểu (VND) để tránh nhiễu số nhỏ */
  minAmount: number;
  /** Bảng ánh xạ ưu tiên từ chuỗi nguồn sang ID ví cụ thể */
  sourceWalletMappings: NotificationWalletMapping[];
  updatedAt?: string;
}

export interface NotificationParseDiagnostics {
  accepted: boolean;
  parsed: ParsedBankNotification | null;
  reason: string;
  rejectedBy?:
    | "empty"
    | "source_not_allowed"
    | "ignored_keyword"
    | "missing_required_keyword"
    | "no_balance_pattern"
    | "below_min_amount"
    | "no_wallet";
}

/** Khóa dành riêng lưu cấu hình bộ lọc trong bảng `zma_notification_ingests` */
export const NOTIFICATION_RULES_DEDUPE_KEY = "__notification_rules_config__";

/** Danh sách từ khóa quảng cáo / OTP / nhắc nợ mặc định thường gây nhiễu trên Android */
export const DEFAULT_IGNORE_KEYWORDS: string[] = [
  "khuyen mai",
  "uu dai",
  "voucher",
  "giam gia",
  "giam ngay",
  "tang ngay",
  "hoan tien len toi",
  "co hoi",
  "trung thuong",
  "gioi thieu ban be",
  "mo the",
  "han muc",
  "vay tieu dung",
  "lai suat",
  "ma otp",
  "otp",
  "xac thuc",
  "dang nhap",
  "sap den han",
  "nhac thanh toan",
  "nhac no",
  "san deal",
  "flash sale",
  "mien phi",
  "quang cao",
  "livestream",
];

export const DEFAULT_NOTIFICATION_FILTER_RULES: NotificationFilterRules = {
  strictBalanceOnly: true,
  ignoreKeywords: [...DEFAULT_IGNORE_KEYWORDS],
  requireKeywords: [],
  allowedSources: [],
  minAmount: 1000,
  sourceWalletMappings: [],
};

/** Bản đồ nhận diện tên gói ứng dụng Android / nguồn sang từ khóa ví mặc định */
const SOURCE_WALLET_HINTS: Array<{ patterns: string[]; walletToken: string; label: string }> = [
  { patterns: ["io.lifestyle.plus", "vn.timo", "timo"], walletToken: "timo", label: "Timo" },
  { patterns: ["com.mbmobile", "mbbank", "mb bank", "mb"], walletToken: "mb", label: "MB Bank" },
  { patterns: ["com.mservice.momotransfer", "momo"], walletToken: "momo", label: "MoMo" },
  { patterns: ["vn.com.vng.zalopay", "zalopay", "zalo pay"], walletToken: "zalopay", label: "ZaloPay" },
  { patterns: ["com.bplus.vtpay", "viettel money", "viettelpay", "viettel"], walletToken: "viettel", label: "Viettel Money" },
  { patterns: ["com.shopee.vn", "spaylater", "shopee paylater"], walletToken: "spay", label: "Shopee Paylater" },
];

function normalizeKeywordList(input: unknown, fallback: string[]): string[] {
  if (!Array.isArray(input)) return [...fallback];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of input) {
    if (typeof item !== "string") continue;
    const clean = item.trim();
    if (!clean) continue;
    const folded = stripVietnameseAccents(clean);
    if (!folded || seen.has(folded)) continue;
    seen.add(folded);
    result.push(clean);
  }
  return result;
}

/**
 * Chuẩn hóa cấu hình bộ lọc thông báo từ dữ liệu lưu trữ hoặc payload người dùng gửi lên.
 */
export function normalizeNotificationFilterRules(
  raw?: Partial<NotificationFilterRules> | null
): NotificationFilterRules {
  const mappings: NotificationWalletMapping[] = Array.isArray(raw?.sourceWalletMappings)
    ? raw!.sourceWalletMappings
        .filter(
          (m): m is NotificationWalletMapping =>
            Boolean(m && typeof m.sourcePattern === "string" && typeof m.walletId === "string")
        )
        .map((m) => ({
          sourcePattern: m.sourcePattern.trim(),
          walletId: m.walletId.trim(),
        }))
        .filter((m) => m.sourcePattern.length > 0 && m.walletId.length > 0)
    : [];

  const minAmountRaw = Number(raw?.minAmount);
  const minAmount =
    Number.isFinite(minAmountRaw) && minAmountRaw >= 0
      ? Math.round(minAmountRaw)
      : DEFAULT_NOTIFICATION_FILTER_RULES.minAmount;

  return {
    strictBalanceOnly:
      typeof raw?.strictBalanceOnly === "boolean"
        ? raw.strictBalanceOnly
        : DEFAULT_NOTIFICATION_FILTER_RULES.strictBalanceOnly,
    ignoreKeywords: normalizeKeywordList(
      raw?.ignoreKeywords,
      DEFAULT_NOTIFICATION_FILTER_RULES.ignoreKeywords
    ),
    requireKeywords: normalizeKeywordList(raw?.requireKeywords, []),
    allowedSources: normalizeKeywordList(raw?.allowedSources, []),
    minAmount,
    sourceWalletMappings: mappings,
    updatedAt: typeof raw?.updatedAt === "string" ? raw.updatedAt : undefined,
  };
}

function matchesKeyword(foldedText: string, rawKeyword: string): boolean {
  const kw = stripVietnameseAccents(rawKeyword).trim();
  if (!kw) return false;
  if (kw.length <= 3 && /^[a-z0-9]+$/.test(kw)) {
    return new RegExp(`(?:^|\\s|[.,/\\-:])${kw}(?:$|\\s|[.,/\\-:])`, "i").test(foldedText);
  }
  return foldedText.includes(kw);
}

/**
 * Xác định ví nguồn phù hợp nhất, ưu tiên bảng ánh xạ người dùng tự cấu hình trước khi dùng gợi ý mặc định.
 */
function resolveNotificationWallet(
  input: NotificationIngestInput,
  wallets: WalletAccount[],
  rules: NotificationFilterRules
): { wallet: WalletAccount | undefined; sourceLabel: string } {
  const activeWallets = wallets.filter((w) => !w.deletedAt && !w.isArchived);
  const sourceAndTitleFolded = stripVietnameseAccents(
    `${input.source || ""} ${input.title || ""}`
  );
  const combinedFolded = stripVietnameseAccents(
    `${input.source || ""} ${input.title || ""} ${input.text}`
  );

  // 1. Ưu tiên ánh xạ nguồn -> ví do người dùng tự chỉnh trong Cài đặt
  for (const mapping of rules.sourceWalletMappings) {
    if (matchesKeyword(combinedFolded, mapping.sourcePattern)) {
      const target = activeWallets.find((w) => w.id === mapping.walletId);
      if (target) {
        return { wallet: target, sourceLabel: target.name };
      }
    }
  }

  // 2. Đối chiếu theo danh sách ngân hàng / ví điện tử Việt Nam phổ biến
  for (const hint of SOURCE_WALLET_HINTS) {
    const matchedHint = hint.patterns.some((p) => {
      if (p.length <= 2) {
        return new RegExp(`(?:^|\\s|[.,/\\-:])${p}(?:$|\\s|[.,/\\-:])`, "i").test(
          sourceAndTitleFolded || combinedFolded
        );
      }
      return combinedFolded.includes(p);
    });
    if (matchedHint) {
      const matched = findWalletByToken(hint.walletToken, activeWallets);
      if (matched) {
        return { wallet: matched, sourceLabel: hint.label };
      }
    }
  }

  const defaultWallet = activeWallets.find((w) => w.isDefault) ?? activeWallets[0];
  return { wallet: defaultWallet, sourceLabel: defaultWallet?.name || "Ngân hàng" };
}

function parseRawIntegerVnd(rawNumber: string): number | null {
  const digits = rawNumber.replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number(digits);
  if (!Number.isFinite(value) || value <= 0 || value > 100_000_000_000) {
    return null;
  }
  return Math.round(value);
}

function stripBalanceSegments(rawText: string): string {
  return rawText
    .replace(
      /(?:^|[\s|;,.])(?:SD|S[oố]\s*d[uư](?:\s*cu[oố]i|\s*v[ií]|\s*hi[eệ]n\s*t[aạ]i)?|Balance)\s*[:=]?\s*[+-]?\s*\d[\d.,]*\s*(?:VND|VNĐ|đ|d)?/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
}

function extractNotificationNote(rawText: string, sourceLabel: string): string {
  const explicitNoteMatch = rawText.match(
    /(?:^|[\s|;,.])(?:ND|N[oộ]i\s*dung|M[oô]\s*t[aả]|L[oờ]i\s*nh[aắ]n|Ref)\s*[:.-]\s*([^|\n]+)/i
  );
  if (explicitNoteMatch && explicitNoteMatch[1]) {
    const cleaned = explicitNoteMatch[1]
      .replace(
        /\s*(?:S[oố]\s*t[aà]i\s*kho[aả]n|So\s*tai\s*khoan|S[oố]\s*th[eẻ]|SD|S[oố]\s*d[uư])\s*[:.].*$/i,
        ""
      )
      .replace(/\b(?:MBVCB|FT|GD|TRACE|REF)[A-Z0-9._-]{4,}\b/gi, "")
      .replace(/^[\s.:;-]+|[\s.:;-]+$/g, "")
      .replace(/\s+/g, " ");
    if (cleaned.length >= 2) {
      return cleaned.slice(0, 140);
    }
  }

  const merchantMatch = rawText.match(
    /(?:cho(?:\s+d[iị]ch\s*v[uụ])?|t[aạ]i|t[uừ])\s+([^.,|\n]{2,60})/i
  );
  if (merchantMatch && merchantMatch[1]) {
    const cleaned = merchantMatch[1].trim();
    if (cleaned.length >= 2) {
      return `${sourceLabel}: ${cleaned}`.slice(0, 140);
    }
  }

  return `${sourceLabel}: ${rawText.trim()}`.slice(0, 140);
}

/**
 * Chuẩn hóa ngày giao dịch `YYYY-MM-DD` (mặc định ngày hiện tại theo giờ Việt Nam UTC+7).
 */
export function resolveVietnamDateKey(inputDate?: string, now: Date = new Date()): string {
  if (inputDate && /^\d{4}-\d{2}-\d{2}$/.test(inputDate.trim())) {
    return inputDate.trim();
  }
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = vnTime.getUTCFullYear();
  const m = String(vnTime.getUTCMonth() + 1).padStart(2, "0");
  const d = String(vnTime.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Bóc tách nội dung thông báo kèm chẩn đoán chi tiết lý do chấp nhận hoặc chặn rác.
 */
export function parseNotificationPayloadWithDiagnostics(
  input: NotificationIngestInput,
  wallets: WalletAccount[],
  categories: CategoryItem[],
  customRules?: Partial<NotificationFilterRules> | null
): NotificationParseDiagnostics {
  const rules = normalizeNotificationFilterRules(customRules);
  const rawText = (input.text || "").trim();
  if (!rawText) {
    return {
      accepted: false,
      parsed: null,
      rejectedBy: "empty",
      reason: "Nội dung thông báo trống.",
    };
  }

  const sourceFolded = stripVietnameseAccents(`${input.source || ""} ${input.title || ""}`);
  const fullFolded = stripVietnameseAccents(`${input.title || ""} ${rawText}`);

  // 1. Lọc theo nguồn ứng dụng cho phép (nếu có cấu hình)
  if (rules.allowedSources.length > 0) {
    const sourceOk = rules.allowedSources.some((src) => matchesKeyword(sourceFolded, src));
    if (!sourceOk) {
      return {
        accepted: false,
        parsed: null,
        rejectedBy: "source_not_allowed",
        reason: "Nguồn thông báo không nằm trong danh sách ứng dụng cho phép.",
      };
    }
  }

  // 2. Chặn thông báo rác theo danh sách từ khóa loại trừ
  const blockedKeyword = rules.ignoreKeywords.find((kw) => matchesKeyword(fullFolded, kw));
  if (blockedKeyword) {
    return {
      accepted: false,
      parsed: null,
      rejectedBy: "ignored_keyword",
      reason: `Bị chặn bởi từ khóa rác: "${blockedKeyword}".`,
    };
  }

  // 3. Kiểm tra từ khóa bắt buộc (nếu người dùng có đặt)
  if (rules.requireKeywords.length > 0) {
    const hasRequired = rules.requireKeywords.some((kw) => matchesKeyword(fullFolded, kw));
    if (!hasRequired) {
      return {
        accepted: false,
        parsed: null,
        rejectedBy: "missing_required_keyword",
        reason: "Không chứa từ khóa bắt buộc nào trong bộ lọc.",
      };
    }
  }

  const occurredOn = resolveVietnamDateKey(input.occurredOn);
  const { wallet, sourceLabel } = resolveNotificationWallet(input, wallets, rules);
  if (!wallet) {
    return {
      accepted: false,
      parsed: null,
      rejectedBy: "no_wallet",
      reason: "Chưa tìm thấy ví hợp lệ để hạch toán.",
    };
  }

  // 4. Bỏ phần số dư cuối để không bắt nhầm số dư còn lại
  const textWithoutBalance = stripBalanceSegments(rawText);

  // Các mẫu nhận diện biến động số dư chặt (có nhãn GD/PS/biến động hoặc dấu +/-)
  const strictBankPatterns = [
    /(?:GD|Giao\s*d[iị]ch|PS|Bi[eế]n\s*[đd][oộ]ng|S[oố]\s*ti[eề]n|thay\s*[đd][oổ]i|v[uừ]a\s*gi[aả]m|v[uừ]a\s*t[aă]ng|ghi\s*n[oợ]|ghi\s*c[oó])\s*[:=]?\s*([+-])?\s*(\d[\d.,]*)\s*(?:VND|VNĐ|đ|d)(?=\s|[.,;|!?\)]|$)/i,
    /(?:thanh\s*to[aá]n(?:\s*th[aà]nh\s*c[oô]ng)?|tr[uừ]\s*ti[eề]n|chuy[eể]n\s*ti[eề]n|nh[aậ]n(?:\s*ti[eề]n|\s*[đd][uư][oợ]c)?(?:\s*th[aà]nh\s*c[oô]ng)?|r[uú]t\s*ti[eề]n|n[aạ]p\s*ti[eề]n)\s*[:=]?\s*([+-])?\s*(\d[\d.,]*)\s*(?:VND|VNĐ|đ|d)(?=\s|[.,;|!?\)]|$)/i,
    /([+-])\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(?:VND|VNĐ|đ|d)(?=\s|[.,;|!?\)]|$)/i,
  ];
  const loosePattern = /\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:VND|VNĐ|đ)(?=\s|[.,;|!?\)]|$)/i;

  const patternsToTry = rules.strictBalanceOnly
    ? strictBankPatterns
    : [...strictBankPatterns, loosePattern];

  let matchedSign = "";
  let matchedAmount: number | null = null;

  for (const regex of patternsToTry) {
    const match = textWithoutBalance.match(regex);
    if (!match) continue;
    if (match.length >= 3) {
      matchedSign = match[1] || "";
      matchedAmount = parseRawIntegerVnd(match[2]);
    } else {
      matchedAmount = parseRawIntegerVnd(match[1]);
    }
    if (matchedAmount !== null) break;
  }

  if (matchedAmount !== null) {
    if (matchedAmount < rules.minAmount) {
      return {
        accepted: false,
        parsed: null,
        rejectedBy: "below_min_amount",
        reason: `Số tiền ${matchedAmount.toLocaleString("vi-VN")} ₫ nhỏ hơn ngưỡng tối thiểu ${rules.minAmount.toLocaleString("vi-VN")} ₫.`,
      };
    }

    const folded = stripVietnameseAccents(textWithoutBalance);
    const isExplicitExpense =
      matchedSign === "-" ||
      /(vua giam|ghi no|tru tien|thanh toan|rut tien|chuyen tien)/.test(folded);
    const isIncome =
      matchedSign === "+" ||
      (!isExplicitExpense &&
        /(vua tang|ghi co|nhan tien|nhan duoc|hoan tien|cong tien|luong|nap tien)/.test(folded));
    const type: "income" | "expense" = isIncome ? "income" : "expense";
    const note = extractNotificationNote(rawText, sourceLabel);

    return {
      accepted: true,
      parsed: {
        type,
        amount: matchedAmount,
        accountId: wallet.id,
        categoryId: inferCategoryId(note, type, categories),
        note,
        occurredOn,
        matchedBy: "bank_notification",
      },
      reason: "Khớp mẫu biến động số dư ngân hàng / ví hợp lệ.",
    };
  }

  // 5. Dự phòng cú pháp gõ nhanh (chỉ áp dụng khi tắt chế độ lọc chặt strictBalanceOnly)
  if (!rules.strictBalanceOnly) {
    const quick = parseQuickTransactionText(rawText, wallets, categories);
    if (quick && quick.matchedAccountId) {
      if (quick.amount < rules.minAmount) {
        return {
          accepted: false,
          parsed: null,
          rejectedBy: "below_min_amount",
          reason: `Số tiền ${quick.amount.toLocaleString("vi-VN")} ₫ nhỏ hơn ngưỡng tối thiểu ${rules.minAmount.toLocaleString("vi-VN")} ₫.`,
        };
      }
      return {
        accepted: true,
        parsed: {
          type: quick.type,
          amount: quick.amount,
          accountId: quick.matchedAccountId,
          toAccountId: quick.matchedToAccountId,
          categoryId: quick.matchedCategoryId,
          note: quick.note,
          occurredOn,
          matchedBy: "quick_shorthand",
        },
        reason: "Khớp theo cú pháp nhập nhanh.",
      };
    }
  }

  return {
    accepted: false,
    parsed: null,
    rejectedBy: "no_balance_pattern",
    reason: rules.strictBalanceOnly
      ? "Không thấy dấu +/- hoặc từ khóa biến động số dư thật (đã chặn thông báo không phải giao dịch)."
      : "Không nhận diện được số tiền giao dịch hợp lệ.",
  };
}

/**
 * Bóc tách thông báo biến động số dư thành giao dịch hợp lệ hoặc `null` nếu bị lọc.
 */
export function parseNotificationPayload(
  input: NotificationIngestInput,
  wallets: WalletAccount[],
  categories: CategoryItem[],
  customRules?: Partial<NotificationFilterRules> | null
): ParsedBankNotification | null {
  return parseNotificationPayloadWithDiagnostics(input, wallets, categories, customRules).parsed;
}

import type {
  CategoryItem,
  TransactionType,
  WalletAccount,
} from "../../shared/ledger.types.js";

/** Kết quả bóc tách từ câu nhập nhanh 1 dòng (ví dụ: "ăn tối 80k mb", "mb -> spay 2.1tr") */
export interface ParsedQuickEntry {
  type: TransactionType;
  amount: number;
  note: string;
  matchedCategoryId?: string;
  matchedAccountId?: string;
  matchedToAccountId?: string;
}

/** Từ khóa gợi ý khớp nhanh danh mục phổ biến của người dùng Việt Nam (so khớp không phân biệt dấu) */
const CATEGORY_KEYWORDS: Array<{ keywords: string[]; categoryHints: string[] }> = [
  {
    keywords: ["an", "com", "pho", "bun", "banh", "nhau", "ruou", "lau", "ga", "thit", "do an"],
    categoryHints: ["an uong", "do an"],
  },
  {
    keywords: ["cafe", "ca phe", "tra sua", "nuoc", "sting", "bia"],
    categoryHints: ["cafe", "do uong", "an uong", "do an"],
  },
  {
    keywords: ["xang", "grab", "be", "taxi", "gui xe", "rua xe", "ve xe"],
    categoryHints: ["di chuyen", "di lai"],
  },
  {
    keywords: ["shopee", "lazada", "tiki", "mua", "quan", "ao", "giay", "sieu thi"],
    categoryHints: ["mua sam", "ca nhan"],
  },
  {
    keywords: ["dien", "internet", "mang", "wifi", "thue nha", "tro", "gia dinh", "bo me"],
    categoryHints: ["gia dinh", "hoa don"],
  },
  {
    keywords: ["sim", "4g", "5g", "youtube", "netflix", "icloud", "spotify"],
    categoryHints: ["ca nhan", "gia dinh", "hoa don"],
  },
  {
    keywords: ["hoc", "sach", "khoa hoc", "google", "chatgpt", "claude", "domain", "server"],
    categoryHints: ["hoc tap", "cong viec", "lam viec"],
  },
  {
    keywords: ["cuoi", "dong gop", "dang phi", "quy", "mung", "bieu", "tang"],
    categoryHints: ["dong gop", "hieu hi"],
  },
  {
    keywords: ["luong", "thuong", "phu cap", "hoan tien", "ban"],
    categoryHints: ["luong", "thuong", "thu khac", "khac"],
  },
];

/** Bí danh rút gọn phổ biến cho ví thanh toán (đã chuẩn hóa khử dấu) */
const WALLET_ALIASES: Record<string, string[]> = {
  spay: ["shopee paylater", "paylater", "spay", "shopee"],
  zalo: ["zalopay", "zalo pay", "zalo", "zlp"],
  mb: ["mb", "mb bank", "mbbank"],
  momo: ["momo"],
  tm: ["tien mat", "tm", "cash"],
  viettel: ["viettel", "viettel money", "vtm"],
  timo: ["timo", "timo plus", "bvbank"],
  no: ["no", "khoan no"],
  quy: ["quy <3", "quy chung", "quy"],
  chomuon: ["cho muon"],
};

/**
 * Khử dấu tiếng Việt, chuyển chữ thường và thu gọn khoảng trắng để so khớp linh hoạt có dấu / không dấu.
 *
 * @param value - Chuỗi tiếng Việt đầu vào
 * @returns Chuỗi không dấu viết thường gọn khoảng trắng
 */
export function stripVietnameseAccents(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Kiểm tra chuỗi văn bản có chứa cụm từ khóa dưới dạng từ/cụm độc lập (tránh khớp nhầm trong lòng từ khác).
 */
function containsWholePhrase(haystackFolded: string, needleFolded: string): boolean {
  if (!needleFolded) return false;
  const escaped = needleFolded.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|\\s|[.,/\\-:*_])${escaped}(?:$|\\s|[.,/\\-:*_])`, "i");
  return pattern.test(haystackFolded);
}

/**
 * Liệt kê các từ khóa gõ nhanh gợi ý cho một ví cụ thể để hiển thị trên Trang Hướng dẫn.
 *
 * @param wallet - Đối tượng ví đang hoạt động của người dùng
 * @returns Danh sách bí danh ngắn gọn có thể gõ cuối câu nhập nhanh
 */
export function getWalletQuickAliases(wallet: WalletAccount): string[] {
  const foldedName = stripVietnameseAccents(wallet.name);
  const aliases = new Set<string>([foldedName]);

  for (const [shortKey, group] of Object.entries(WALLET_ALIASES)) {
    if (group.some((alias) => foldedName === alias || foldedName.includes(alias))) {
      aliases.add(shortKey);
      for (const alias of group) {
        if (alias.length <= 16) {
          aliases.add(alias);
        }
      }
    }
  }

  return Array.from(aliases).slice(0, 4);
}

/**
 * Tìm ví khớp theo tên đầy đủ (có dấu/không dấu) hoặc bí danh phổ biến (ví dụ "spay" -> "Shopee PayLater").
 * Áp dụng quy tắc chặt với chuỗi ngắn (<= 2 ký tự như "no", "mb") để chống khớp nhầm vào từ thông thường.
 */
export function findWalletByToken(
  token: string,
  wallets: WalletAccount[]
): WalletAccount | undefined {
  const cleanFolded = stripVietnameseAccents(token);
  if (!cleanFolded) return undefined;

  const activeWallets = wallets.filter((w) => !w.deletedAt && !w.isArchived);

  // 1. Ưu tiên khớp chính xác hoàn toàn tên ví sau khi khử dấu (ví dụ: "no" -> "Nợ", "mb" -> "MB", "tien mat" -> "Tiền mặt")
  const exact = activeWallets.find((w) => stripVietnameseAccents(w.name) === cleanFolded);
  if (exact) return exact;

  // 2. Khớp theo bảng bí danh rút gọn chính xác (ví dụ: "tm" -> "Tiền mặt", "spay" -> "Shopee Paylater")
  for (const aliases of Object.values(WALLET_ALIASES)) {
    if (aliases.some((alias) => alias === cleanFolded)) {
      const matched = activeWallets.find((w) => {
        const wFolded = stripVietnameseAccents(w.name);
        return aliases.some((alias) =>
          alias.length <= 2 ? wFolded === alias : wFolded.includes(alias)
        );
      });
      if (matched) return matched;
    }
  }

  // 3. Với chuỗi dài >= 3 ký tự mới cho phép khớp chứa cụm từ (tránh "non" khớp nhầm với "Nợ")
  if (cleanFolded.length >= 3) {
    const partial = activeWallets.find((w) => {
      const wFolded = stripVietnameseAccents(w.name);
      if (wFolded.length <= 2) {
        return containsWholePhrase(cleanFolded, wFolded);
      }
      return wFolded.includes(cleanFolded) || cleanFolded.includes(wFolded);
    });
    if (partial) return partial;
  }

  return undefined;
}

/**
 * Bóc tách chuỗi số tiền tiếng Việt thành số nguyên dương VND.
 * Hỗ trợ: `80k`, `80n`, `2.1tr`, `2,1tr`, `2.5m`, `1.5 củ`, `150.000`, `50000`.
 *
 * @param token - Chuỗi chứa số tiền cần phân tích
 * @returns Số nguyên VND > 0 hoặc `null` nếu không hợp lệ
 */
export function parseVietnameseAmount(token: string): number | null {
  const clean = stripVietnameseAccents(token)
    .replace(/^[+-]/, "")
    .replace(/vnd|d$/g, "")
    .trim();
  const match = clean.match(
    /^(\d+(?:[.,]\d+)?)\s*(k|n|ng|nghin|tr|trieu|m|cu)?$/i
  );
  if (!match) {
    // Trường hợp số có dấu chấm/phẩy phân tách hàng nghìn chuẩn như 1.250.000 hoặc 80.000
    const groupedMatch = clean.match(/^(\d{1,3}(?:[.,]\d{3})+)$/);
    if (!groupedMatch) return null;
    const digitsOnly = Number(groupedMatch[1].replace(/[.,]/g, ""));
    return Number.isFinite(digitsOnly) && digitsOnly > 0 ? Math.round(digitsOnly) : null;
  }

  const rawNum = match[1];
  const unit = (match[2] || "").toLowerCase();

  let multiplier = 1;
  if (["k", "n", "ng", "nghin"].includes(unit)) {
    multiplier = 1_000;
  } else if (["tr", "trieu", "m", "cu"].includes(unit)) {
    multiplier = 1_000_000;
  }

  // Nếu không có đơn vị nhưng có đúng 3 chữ số sau dấu chấm/phẩy (vd: 80.000 hoặc 80,000), hiểu là dấu ngăn nghìn
  if (multiplier === 1 && /^\d{1,3}[.,]\d{3}$/.test(rawNum)) {
    const grouped = Number(rawNum.replace(/[.,]/g, ""));
    return grouped > 0 ? Math.round(grouped) : null;
  }

  const numeric = Number(rawNum.replace(",", "."));
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return null;
  }
  return Math.round(numeric * multiplier);
}

/**
 * Tìm danh mục phù hợp nhất dựa trên nội dung ghi chú giao dịch (hỗ trợ gõ không dấu & danh mục tùy chỉnh).
 */
export function inferCategoryId(
  note: string,
  type: "expense" | "income",
  categories: CategoryItem[]
): string | undefined {
  const active = categories.filter(
    (c) => !c.deletedAt && !c.isArchived && c.type === type
  );
  if (active.length === 0) return undefined;

  const foldedNote = stripVietnameseAccents(note);

  // 1. Ưu tiên khớp trực tiếp tên danh mục tùy chỉnh của người dùng (tên dài trước để tăng độ chính xác)
  const sortedByLength = [...active].sort(
    (a, b) => stripVietnameseAccents(b.name).length - stripVietnameseAccents(a.name).length
  );
  for (const cat of sortedByLength) {
    const foldedCat = stripVietnameseAccents(cat.name);
    if (!foldedCat) continue;
    if (foldedCat === "khac" && !containsWholePhrase(foldedNote, "khac")) {
      continue;
    }
    if (containsWholePhrase(foldedNote, foldedCat)) {
      return cat.id;
    }
  }

  // 2. Khớp theo bộ từ khóa gợi ý phổ biến tiếng Việt (không phân biệt dấu)
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.keywords.some((kw) => containsWholePhrase(foldedNote, kw))) {
      const matched = active.find((cat) => {
        const cFolded = stripVietnameseAccents(cat.name);
        return rule.categoryHints.some((hint) => cFolded.includes(hint));
      });
      if (matched) return matched.id;
    }
  }

  return active[0].id;
}

/**
 * Phân tích câu gõ nhanh 1 dòng thành bản nháp giao dịch hoàn chỉnh (hỗ trợ cả tiếng Việt có dấu & không dấu).
 *
 * Ví dụ hỗ trợ:
 * - `"an toi 80k tien mat"` -> Chi tiêu 80.000 ₫, danh mục Ăn uống / Đồ ăn, ví Tiền mặt
 * - `"dong gop 125k mb"` -> Chi tiêu 125.000 ₫, danh mục Đóng góp, ví MB
 * - `"luong thang 12 +10tr mb"` -> Thu nhập 10.000.000 ₫, ví MB
 * - `"mb -> spay 2.1tr"` -> Chuyển ví từ MB sang Shopee PayLater 2.100.000 ₫
 *
 * @param input - Chuỗi người dùng gõ vào thanh nhập nhanh
 * @param wallets - Danh sách ví hiện có
 * @param categories - Danh sách danh mục hiện có
 * @returns Bản nháp `ParsedQuickEntry` hoặc `null` nếu chưa nhận diện được số tiền hợp lệ
 */
export function parseQuickTransactionText(
  input: string,
  wallets: WalletAccount[],
  categories: CategoryItem[]
): ParsedQuickEntry | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const activeWallets = wallets.filter((w) => !w.deletedAt && !w.isArchived);
  const defaultWallet =
    activeWallets.find((w) => w.isDefault) ?? activeWallets[0];

  // 1. Kiểm tra mẫu chuyển khoản nội bộ: "mb -> spay 2.1tr" hoặc "chuyen mb sang no 972k gop xe"
  const transferMatch = trimmed.match(
    /^(?:chuyển|chuyen)?\s*(.+?)\s*(?:->|→|\bsang\b)\s*(.+?)\s+(\d+(?:[.,]\d+)?\s*(?:k|n|ng|nghìn|nghin|tr|triệu|trieu|m|củ|cu)?|\d{1,3}(?:[.,]\d{3})+)(?:\s+(.*))?$/i
  );
  if (transferMatch) {
    const amount = parseVietnameseAmount(transferMatch[3]);
    if (!amount) return null;
    const fromWallet = findWalletByToken(transferMatch[1], activeWallets);
    const toWallet = findWalletByToken(transferMatch[2], activeWallets);
    const extraNote = (transferMatch[4] || "").trim();

    if (fromWallet && toWallet && fromWallet.id !== toWallet.id) {
      return {
        type: "transfer",
        amount,
        note: extraNote || `${fromWallet.name} → ${toWallet.name}`,
        matchedAccountId: fromWallet.id,
        matchedToAccountId: toWallet.id,
      };
    }
  }

  // 2. Bóc tách giao dịch Thu / Chi thông thường bằng cách tìm token số tiền rõ ràng nhất từ cuối lên
  const tokens = trimmed.split(/\s+/);
  let amountIndex = -1;
  let parsedAmount: number | null = null;
  let hasExplicitPlus = false;

  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const candidate = tokens[i];
    const value = parseVietnameseAmount(candidate);
    if (value !== null) {
      amountIndex = i;
      parsedAmount = value;
      hasExplicitPlus = candidate.startsWith("+");
      break;
    }
  }

  if (parsedAmount === null || amountIndex < 0) {
    return null;
  }

  // 3. Kiểm tra các từ đứng sau số tiền để nhận diện tên ví (hỗ trợ ví ghép 1-3 từ như "tien mat", "shopee paylater")
  const trailingTokens = tokens.slice(amountIndex + 1);
  let matchedWallet: WalletAccount | undefined;
  let remainingAfterAmount = trailingTokens;

  if (trailingTokens.length > 0) {
    const fullWalletMatch = findWalletByToken(trailingTokens.join(" "), activeWallets);
    if (fullWalletMatch) {
      matchedWallet = fullWalletMatch;
      remainingAfterAmount = [];
    } else {
      const maxSuffix = Math.min(3, trailingTokens.length);
      for (let len = maxSuffix; len >= 1; len -= 1) {
        const suffixPhrase = trailingTokens.slice(-len).join(" ");
        const suffixMatch = findWalletByToken(suffixPhrase, activeWallets);
        if (suffixMatch) {
          matchedWallet = suffixMatch;
          remainingAfterAmount = trailingTokens.slice(0, -len);
          break;
        }
      }
    }
  }

  const noteParts = [...tokens.slice(0, amountIndex), ...remainingAfterAmount];
  const note = noteParts.join(" ").trim() || "Giao dịch nhanh";
  const foldedNote = stripVietnameseAccents(note);

  const isIncomeKeyword = /^(thu|luong|thuong|hoan tien|nhan tien)\b/i.test(
    foldedNote
  );
  const type: "income" | "expense" =
    hasExplicitPlus || isIncomeKeyword ? "income" : "expense";

  return {
    type,
    amount: parsedAmount,
    note,
    matchedCategoryId: inferCategoryId(note, type, categories),
    matchedAccountId: matchedWallet?.id ?? defaultWallet?.id,
  };
}

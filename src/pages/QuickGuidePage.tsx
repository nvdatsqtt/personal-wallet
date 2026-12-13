import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  BellRing,
  Check,
  Copy,
  Send,
  Sparkles,
  Tag,
  Wallet,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  getWalletQuickAliases,
  parseQuickTransactionText,
} from "../services/quick-parser.service";
import { useLedger } from "../state/ledger-context";
import { formatVnd, toLocalDateKey } from "../utils/currency";

const SAMPLE_SNIPPETS = [
  "an toi 80k tien mat",
  "dong gop 125k mb",
  "mb -> spay 500k",
  "luong +10tr mb",
];

/**
 * Trang Hướng dẫn Ghi chép nhanh & Tự động đọc thông báo ngân hàng:
 * - Ô thử nghiệm trực tiếp phân tích cú pháp theo đúng ví & danh mục hiện có của người dùng.
 * - Bảng cú pháp có dấu / không dấu và danh sách từ khóa động.
 * - Hướng dẫn cấu hình Webhook `/api/ingest-notification` cho MacroDroid (Android) & Shortcuts (iOS).
 */
export const QuickGuidePage: React.FC = () => {
  const { user, snapshot, cloudSettings, saveTransaction, showToast } = useLedger();

  const [sampleInput, setSampleInput] = useState("an toi 80k tien mat");
  const [copiedUrl, setCopiedUrl] = useState(false);

  const activeWallets = useMemo(
    () => snapshot.wallets.filter((w) => !w.deletedAt && !w.isArchived),
    [snapshot.wallets]
  );
  const activeCategories = useMemo(
    () => snapshot.categories.filter((c) => !c.deletedAt && !c.isArchived),
    [snapshot.categories]
  );

  const walletMap = useMemo(
    () => new Map(activeWallets.map((w) => [w.id, w])),
    [activeWallets]
  );
  const categoryMap = useMemo(
    () => new Map(activeCategories.map((c) => [c.id, c])),
    [activeCategories]
  );

  const preview = useMemo(
    () =>
      parseQuickTransactionText(
        sampleInput,
        snapshot.wallets,
        snapshot.categories
      ),
    [sampleInput, snapshot.categories, snapshot.wallets]
  );

  const ingestEndpoint = `${(cloudSettings.syncApiUrl || "https://zalo-expense-miniapp.vercel.app").replace(/\/+$/, "")}/api/ingest-notification`;

  const handleCommitSample = async () => {
    if (!preview || !preview.matchedAccountId) {
      showToast("Hãy nhập câu có chứa số tiền hợp lệ (vd: an toi 80k mb).");
      return;
    }
    await saveTransaction({
      type: preview.type,
      amount: preview.amount,
      accountId: preview.matchedAccountId,
      toAccountId: preview.matchedToAccountId,
      categoryId: preview.matchedCategoryId,
      note: preview.note,
      occurredOn: toLocalDateKey(),
    });
  };

  const handleCopyEndpoint = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(ingestEndpoint);
        setCopiedUrl(true);
        showToast("Đã sao chép địa chỉ Webhook tự động.");
        window.setTimeout(() => setCopiedUrl(false), 2000);
      } else {
        showToast("Hãy giữ và sao chép trực tiếp đường dẫn hiển thị bên dưới.");
      }
    } catch {
      showToast("Hãy giữ và sao chép trực tiếp đường dẫn hiển thị bên dưới.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#059669] hover:text-[#047857]"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại Sổ thu chi
        </Link>
        <span className="rounded-full bg-emerald-50 text-[#059669] px-2.5 py-0.5 text-[11px] font-semibold">
          Linh hoạt theo ví & danh mục
        </span>
      </div>

      {/* 1. Ô thử nghiệm trực tiếp bộ phân tích gõ nhanh */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#059669]" />
          <h2 className="text-[14px] font-bold text-slate-900">
            Thử nghiệm ghi nhanh trực tiếp
          </h2>
        </div>

        <input
          type="text"
          aria-label="Ô thử nghiệm cú pháp ghi nhanh"
          value={sampleInput}
          onChange={(e) => setSampleInput(e.target.value)}
          placeholder="Gõ thử không dấu: an toi 80k tien mat..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-900 focus:border-[#059669] focus:bg-white focus:outline-none"
        />

        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_SNIPPETS.map((snippet) => (
            <button
              key={snippet}
              type="button"
              onClick={() => setSampleInput(snippet)}
              className="rounded-full border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 cursor-pointer"
            >
              {snippet}
            </button>
          ))}
        </div>

        {preview ? (
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3 space-y-2">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-emerald-900">
                {preview.type === "income"
                  ? "Thu nhập"
                  : preview.type === "transfer"
                    ? "Chuyển ví / Trả nợ"
                    : "Chi tiêu"}
              </span>
              <span className="text-[14px] font-bold text-emerald-700 tabular-money">
                {formatVnd(preview.amount)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700">
              <div>
                <span className="text-slate-500">Ví nguồn:</span>{" "}
                <strong>
                  {preview.matchedAccountId
                    ? walletMap.get(preview.matchedAccountId)?.name || "Mặc định"
                    : "Mặc định"}
                </strong>
              </div>
              {preview.type === "transfer" ? (
                <div>
                  <span className="text-slate-500">Ví đích:</span>{" "}
                  <strong>
                    {preview.matchedToAccountId
                      ? walletMap.get(preview.matchedToAccountId)?.name || "?"
                      : "?"}
                  </strong>
                </div>
              ) : (
                <div>
                  <span className="text-slate-500">Danh mục:</span>{" "}
                  <strong>
                    {preview.matchedCategoryId
                      ? categoryMap.get(preview.matchedCategoryId)?.name || "Khác"
                      : "Khác"}
                  </strong>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-600 truncate">
                Ghi chú: <strong>{preview.note}</strong>
              </span>
              <button
                type="button"
                onClick={() => void handleCommitSample()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#059669] hover:bg-[#047857] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer shrink-0"
              >
                <Send className="w-3 h-3" />
                Ghi thật vào sổ
              </button>
            </div>
          </div>
        ) : (
          <p className="text-[12px] text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
            Chưa nhận diện được số tiền hợp lệ. Hãy thêm số tiền như `80k`, `2.1tr`, `125000`.
          </p>
        )}
      </section>

      {/* 2. Bảng 4 mẫu cú pháp ghi nhanh */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-2.5">
        <h3 className="text-[14px] font-bold text-slate-900">
          4 mẫu cú pháp ghi chép nhanh (có dấu hoặc không dấu)
        </h3>
        <div className="space-y-2 text-[12px] text-slate-700">
          <div className="rounded-xl bg-slate-50 p-2.5">
            <p className="font-semibold text-slate-900">1. Ghi Chi tiêu</p>
            <p className="text-slate-600 mt-0.5">
              <code>[nội dung] [số tiền] [tên ví]</code> — ví dụ: <code>an toi 80k tien mat</code>,{" "}
              <code>dong gop 125k mb</code> (bỏ qua tên ví sẽ tự lấy ví mặc định).
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5">
            <p className="font-semibold text-slate-900">2. Ghi Thu nhập</p>
            <p className="text-slate-600 mt-0.5">
              Thêm dấu <code>+</code> trước số tiền hoặc bắt đầu bằng <code>thu</code> / <code>luong</code> /{" "}
              <code>thuong</code> — ví dụ: <code>luong +10tr mb</code>, <code>hoan tien 50k momo</code>.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5">
            <p className="font-semibold text-slate-900">3. Chuyển ví & Trả nợ gốc</p>
            <p className="text-slate-600 mt-0.5">
              <code>[ví nguồn] -&gt; [ví đích] [số tiền] [ghi chú]</code> — ví dụ:{" "}
              <code>mb -&gt; spay 957k</code> hoặc <code>mb -&gt; no 972k gop xe</code> (không cộng trùng vào Chi tiêu tháng).
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5">
            <p className="font-semibold text-slate-900">4. Hậu tố tiền tệ hỗ trợ</p>
            <p className="text-slate-600 mt-0.5">
              <code>k</code>, <code>n</code> (nghìn) · <code>tr</code>, <code>m</code>, <code>cu</code> (triệu) · hoặc số đầy đủ <code>80.000</code>, <code>125000</code>.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Từ khóa động theo danh sách Ví & Danh mục thực tế */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[#059669]" />
          <h3 className="text-[14px] font-bold text-slate-900">
            Từ khóa động theo ví của bạn ({activeWallets.length})
          </h3>
        </div>
        <p className="text-[12px] text-slate-500">
          Bộ phân tích đọc trực tiếp danh sách ví và danh mục của bạn (không fix cứng). Khi bạn thêm hoặc đổi tên ví mới, từ khóa sẽ tự động cập nhật.
        </p>

        <div className="space-y-1.5">
          {activeWallets.map((wallet) => {
            const aliases = getWalletQuickAliases(wallet);
            return (
              <div
                key={wallet.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[12px]"
              >
                <span className="font-semibold text-slate-800 truncate">
                  {wallet.name}
                  {wallet.isDefault ? " (Mặc định)" : ""}
                </span>
                <div className="flex flex-wrap justify-end gap-1">
                  {aliases.map((alias) => (
                    <code
                      key={alias}
                      className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[11px] text-emerald-700"
                    >
                      {alias}
                    </code>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-1 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-700">
            <Tag className="w-3.5 h-3.5 text-[#059669]" />
            Danh mục đang nhận diện trực tiếp ({activeCategories.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activeCategories.slice(0, 18).map((cat) => (
              <span
                key={cat.id}
                className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-700"
              >
                {cat.name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Hướng dẫn tự động đọc thông báo ngân hàng qua MacroDroid */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <BellRing className="w-4 h-4 text-[#059669]" />
          <h3 className="text-[14px] font-bold text-slate-900">
            Tự động ghi chi tiêu từ thông báo ngân hàng (MacroDroid)
          </h3>
        </div>
        <p className="text-[12px] text-slate-600 leading-relaxed">
          Zalo Mini App chạy trong hộp cát nên không tự đọc thanh thông báo Android. Bạn chỉ cần tạo <strong>1 Macro duy nhất</strong> trên <strong>MacroDroid</strong> để tự động gửi biến động số dư của MB Bank, MoMo, ZaloPay, Viettel Money lên Cloud:
        </p>

        <ol className="space-y-1.5 text-[12px] text-slate-700 list-decimal pl-4">
          <li>
            <strong>Cấp quyền Android</strong>: Mở MacroDroid → cấp quyền <em>Truy cập thông báo (Notification Access)</em> và tắt <em>Tối ưu hóa pin</em> cho MacroDroid để chạy nền ổn định.
          </li>
          <li>
            <strong>Tạo Trigger (Kích hoạt)</strong>: Bấm <strong>Thêm Macro</strong> → <code>Sự kiện thiết bị</code> → <code>Thông báo</code> → <code>Nhận được thông báo</code> → <code>Chọn ứng dụng</code> → tích chọn <strong>MB Bank, MoMo, ZaloPay, Viettel Money</strong>.
          </li>
          <li>
            <strong>Tạo Action (Hành động)</strong>: Chọn <code>Ứng dụng</code> → <code>Yêu cầu HTTP (HTTP Request)</code> → chọn phương thức <strong>POST</strong> và dán Endpoint bên dưới.
          </li>
          <li>
            <strong>Tab Tham số Header (Header Params)</strong>: Thêm 2 dòng <code>X-Sync-Passkey</code> (Mã khóa đồng bộ của bạn) và <code>X-Zalo-User-Id</code> (<code>{user?.id || "ID Zalo"}</code>).
          </li>
          <li>
            <strong>Tab Nội dung Body (Content Body)</strong>: Khuyên chọn <strong>Form URL Encoded</strong> (tự mã hóa xuống dòng an toàn) và thêm 3 tham số bằng nút <code>...</code> (Magic Text): <code>source=[not_app_pkg]</code>, <code>title=[not_title]</code>, <code>text=[not_text]</code>.
          </li>
        </ol>

        <div className="rounded-xl bg-slate-900 text-slate-100 p-3 space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-emerald-400">POST Endpoint</span>
            <button
              type="button"
              onClick={() => void handleCopyEndpoint()}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-medium text-white cursor-pointer"
            >
              {copiedUrl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedUrl ? "Đã chép" : "Sao chép"}
            </button>
          </div>
          <p className="break-all font-mono text-slate-200">{ingestEndpoint}</p>
          <div className="border-t border-slate-700 pt-2 space-y-1 font-mono text-slate-300">
            <p>Header X-Sync-Passkey: &lt;Mã khóa đồng bộ của bạn&gt;</p>
            <p>Header X-Zalo-User-Id: {user?.id || "<ID Zalo của bạn>"}</p>
            <p className="text-slate-400 pt-1">Form URL Encoded (khuyên dùng) hoặc JSON:</p>
            <pre className="whitespace-pre-wrap text-[10px] text-emerald-300">
{`{
  "source": "[not_app_pkg]",
  "title": "[not_title]",
  "text": "[not_text]"
}`}
            </pre>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          Hệ thống tự lọc bỏ số dư cuối (<code>SD:</code>), nhận diện đúng số tiền biến động (<code>GD:</code>), chống ghi trùng và đồng bộ về điện thoại mỗi khi bạn bấm <strong>Đồng bộ ngay</strong>.
        </p>
      </section>
    </div>
  );
};

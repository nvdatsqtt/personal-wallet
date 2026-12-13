import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  FlaskConical,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { CategoryItem, WalletAccount } from "../../../shared/ledger.types";
import {
  DEFAULT_IGNORE_KEYWORDS,
  DEFAULT_NOTIFICATION_FILTER_RULES,
  normalizeNotificationFilterRules,
  parseNotificationPayloadWithDiagnostics,
  type NotificationFilterRules,
} from "../../../shared/notification-rules";
import { defaultPlatformAdapter } from "../../adapters/platform.adapter";
import { CloudSyncClient } from "../../services/cloud-sync.client";

interface NotificationRulesPanelProps {
  apiUrl: string;
  syncPasskey: string;
  syncUserId: string;
  wallets: WalletAccount[];
  categories: CategoryItem[];
  onToast: (message: string) => void;
  sampleNotification?: { source?: string; text: string } | null;
}

/**
 * Bảng điều chỉnh quy tắc lọc thông báo biến động số dư (chặn tin rác, ánh xạ nguồn -> ví)
 * kèm hộp thử nghiệm trực tiếp theo thời gian thực.
 */
export const NotificationRulesPanel: React.FC<NotificationRulesPanelProps> = ({
  apiUrl,
  syncPasskey,
  syncUserId,
  wallets,
  categories,
  onToast,
  sampleNotification,
}) => {
  const activeWallets = useMemo(
    () => wallets.filter((w) => !w.deletedAt && !w.isArchived),
    [wallets]
  );

  const [rules, setRules] = useState<NotificationFilterRules>(
    DEFAULT_NOTIFICATION_FILTER_RULES
  );
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [savingCloud, setSavingCloud] = useState(false);

  const [newIgnoreKw, setNewIgnoreKw] = useState("");
  const [newRequireKw, setNewRequireKw] = useState("");
  const [newAllowedSrc, setNewAllowedSrc] = useState("");
  const [newMapSource, setNewMapSource] = useState("");
  const [newMapWalletId, setNewMapWalletId] = useState("");

  const [testSource, setTestSource] = useState("com.mbmobile");
  const [testText, setTestText] = useState(
    "MBBank: TK 1234 GD -85,000VND luc 11:20. SD: 2,450,000VND. ND: Com trua"
  );

  useEffect(() => {
    if (!newMapWalletId && activeWallets.length > 0) {
      setNewMapWalletId(activeWallets[0].id);
    }
  }, [activeWallets, newMapWalletId]);

  useEffect(() => {
    if (!sampleNotification) return;
    if (sampleNotification.source !== undefined) {
      setTestSource(sampleNotification.source);
    }
    setTestText(sampleNotification.text);
  }, [sampleNotification]);

  const diagnostics = useMemo(
    () =>
      parseNotificationPayloadWithDiagnostics(
        { source: testSource, text: testText },
        wallets,
        categories,
        rules
      ),
    [categories, rules, testSource, testText, wallets]
  );

  const walletNameMap = useMemo(
    () => new Map(wallets.map((w) => [w.id, w.name])),
    [wallets]
  );
  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const handleLoadFromCloud = async () => {
    setLoadingCloud(true);
    try {
      const client = new CloudSyncClient({
        baseUrl: apiUrl,
        adapter: defaultPlatformAdapter,
      });
      const res = await client.getNotificationRules({
        syncPasskey,
        zaloUserId: syncUserId,
      });
      if (res.ok && res.rules) {
        setRules(normalizeNotificationFilterRules(res.rules));
      }
      onToast(res.message);
    } finally {
      setLoadingCloud(false);
    }
  };

  const handleSaveToCloud = async () => {
    setSavingCloud(true);
    try {
      const client = new CloudSyncClient({
        baseUrl: apiUrl,
        adapter: defaultPlatformAdapter,
      });
      const res = await client.saveNotificationRules({
        syncPasskey,
        zaloUserId: syncUserId,
        rules,
      });
      if (res.ok && res.rules) {
        setRules(normalizeNotificationFilterRules(res.rules));
      }
      onToast(res.message);
    } finally {
      setSavingCloud(false);
    }
  };

  const addListToken = (
    field: "ignoreKeywords" | "requireKeywords" | "allowedSources",
    value: string,
    clearInput: () => void
  ) => {
    const clean = value.trim();
    if (!clean) return;
    setRules((prev) =>
      normalizeNotificationFilterRules({
        ...prev,
        [field]: [...prev[field], clean],
      })
    );
    clearInput();
  };

  const removeListToken = (
    field: "ignoreKeywords" | "requireKeywords" | "allowedSources",
    index: number
  ) => {
    setRules((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== index),
    }));
  };

  const handleAddMapping = () => {
    const cleanSource = newMapSource.trim();
    if (!cleanSource || !newMapWalletId) return;
    setRules((prev) => ({
      ...prev,
      sourceWalletMappings: [
        ...prev.sourceWalletMappings,
        { sourcePattern: cleanSource, walletId: newMapWalletId },
      ],
    }));
    setNewMapSource("");
  };

  const handleRemoveMapping = (index: number) => {
    setRules((prev) => ({
      ...prev,
      sourceWalletMappings: prev.sourceWalletMappings.filter((_, i) => i !== index),
    }));
  };

  return (
    <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#059669]" />
          <h3 className="text-[14px] font-bold text-slate-900">
            Bộ lọc thông báo biến động số dư
          </h3>
        </div>
        <button
          type="button"
          disabled={loadingCloud}
          onClick={() => void handleLoadFromCloud()}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3 h-3 ${loadingCloud ? "animate-spin" : ""}`} />
          Tải từ Cloud
        </button>
      </div>

      {/* Chế độ lọc chặt & Ngưỡng số tiền tối thiểu */}
      <div className="space-y-3">
        <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={rules.strictBalanceOnly}
            onChange={(e) =>
              setRules((prev) => ({ ...prev, strictBalanceOnly: e.target.checked }))
            }
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#059669] focus:ring-[#059669]"
          />
          <div className="text-[12px]">
            <p className="font-semibold text-slate-900">
              Chỉ nhận thông báo có dấu +/- hoặc từ khóa biến động thật
            </p>
            <p className="text-slate-500">
              Ngăn bắt nhầm các tin quảng cáo kiểu &quot;Tặng voucher 50.000đ&quot; hoặc &quot;Hạn mức 30.000.000đ&quot;.
            </p>
          </div>
        </label>

        <div className="space-y-1">
          <label
            htmlFor="filter-min-amount"
            className="block text-[12px] font-semibold text-slate-600"
          >
            Số tiền tối thiểu (VND)
          </label>
          <input
            id="filter-min-amount"
            type="number"
            min={0}
            step={1000}
            value={rules.minAmount}
            onChange={(e) =>
              setRules((prev) => ({
                ...prev,
                minAmount: Math.max(0, Number(e.target.value) || 0),
              }))
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Từ khóa chặn rác */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-slate-600">
            Từ khóa chặn rác ({rules.ignoreKeywords.length})
          </span>
          <button
            type="button"
            onClick={() =>
              setRules((prev) => ({
                ...prev,
                ignoreKeywords: [...DEFAULT_IGNORE_KEYWORDS],
              }))
            }
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Mặc định
          </button>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            aria-label="Thêm từ khóa chặn rác"
            value={newIgnoreKw}
            onChange={(e) => setNewIgnoreKw(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addListToken("ignoreKeywords", newIgnoreKw, () => setNewIgnoreKw(""));
              }
            }}
            placeholder="Ví dụ: hoan xu, quay so..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] focus:border-[#059669] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() =>
              addListToken("ignoreKeywords", newIgnoreKw, () => setNewIgnoreKw(""))
            }
            className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-[12px] font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
          {rules.ignoreKeywords.map((kw, idx) => (
            <span
              key={`${kw}_${idx}`}
              className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-medium text-rose-700"
            >
              {kw}
              <button
                type="button"
                aria-label={`Xóa từ khóa ${kw}`}
                onClick={() => removeListToken("ignoreKeywords", idx)}
                className="hover:text-rose-950 cursor-pointer"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Từ khóa bắt buộc & Nguồn app được phép */}
      <div className="grid grid-cols-1 gap-3">
        <div className="space-y-1.5">
          <span className="block text-[12px] font-semibold text-slate-600">
            Từ khóa bắt buộc phải có (tùy chọn)
          </span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Thêm từ khóa bắt buộc"
              value={newRequireKw}
              onChange={(e) => setNewRequireKw(e.target.value)}
              placeholder="Để trống = không giới hạn (vd: TK, GD)"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] focus:border-[#059669] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() =>
                addListToken("requireKeywords", newRequireKw, () => setNewRequireKw(""))
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-slate-700 cursor-pointer"
            >
              Thêm
            </button>
          </div>
          {rules.requireKeywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {rules.requireKeywords.map((kw, idx) => (
                <span
                  key={`${kw}_${idx}`}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700"
                >
                  {kw}
                  <button
                    type="button"
                    onClick={() => removeListToken("requireKeywords", idx)}
                    className="cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <span className="block text-[12px] font-semibold text-slate-600">
            Ứng dụng / Nguồn được phép (tùy chọn)
          </span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Thêm nguồn được phép"
              value={newAllowedSrc}
              onChange={(e) => setNewAllowedSrc(e.target.value)}
              placeholder="Ví dụ: com.mbmobile, com.bplus.vtpay"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] focus:border-[#059669] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() =>
                addListToken("allowedSources", newAllowedSrc, () => setNewAllowedSrc(""))
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-slate-700 cursor-pointer"
            >
              Thêm
            </button>
          </div>
          {rules.allowedSources.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {rules.allowedSources.map((src, idx) => (
                <span
                  key={`${src}_${idx}`}
                  className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-medium text-sky-700"
                >
                  {src}
                  <button
                    type="button"
                    onClick={() => removeListToken("allowedSources", idx)}
                    className="cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Ánh xạ nguồn -> Ví */}
      <div className="space-y-2">
        <span className="block text-[12px] font-semibold text-slate-600">
          Ánh xạ nguồn thông báo → Ví cố định
        </span>
        <div className="flex items-center gap-2">
          <input
            type="text"
            aria-label="Chuỗi nhận diện nguồn"
            value={newMapSource}
            onChange={(e) => setNewMapSource(e.target.value)}
            placeholder="Tên app / từ khóa (vd: tpbank)"
            className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[12px] focus:border-[#059669] focus:bg-white focus:outline-none"
          />
          <select
            aria-label="Chọn ví ánh xạ"
            value={newMapWalletId}
            onChange={(e) => setNewMapWalletId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[12px] max-w-[130px]"
          >
            {activeWallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAddMapping}
            className="rounded-xl bg-slate-800 px-2.5 py-2 text-[12px] font-semibold text-white cursor-pointer"
          >
            Gắn
          </button>
        </div>
        {rules.sourceWalletMappings.length > 0 && (
          <div className="space-y-1.5">
            {rules.sourceWalletMappings.map((m, idx) => (
              <div
                key={`${m.sourcePattern}_${m.walletId}_${idx}`}
                className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-[12px]"
              >
                <span className="truncate">
                  <code className="font-mono text-slate-800">{m.sourcePattern}</code> →{" "}
                  <strong>{walletNameMap.get(m.walletId) || m.walletId}</strong>
                </span>
                <button
                  type="button"
                  aria-label="Xóa ánh xạ"
                  onClick={() => handleRemoveMapping(idx)}
                  className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Hộp thử nghiệm trực tiếp */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[12px] font-bold text-slate-800">
          <FlaskConical className="w-3.5 h-3.5 text-[#059669]" />
          Thử nghiệm khớp thông báo trực tiếp
        </div>
        <input
          type="text"
          aria-label="Nguồn thông báo thử nghiệm"
          value={testSource}
          onChange={(e) => setTestSource(e.target.value)}
          placeholder="Nguồn / package app (vd: com.mbmobile)"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] focus:border-[#059669] focus:outline-none"
        />
        <textarea
          rows={2}
          aria-label="Nội dung thông báo thử nghiệm"
          value={testText}
          onChange={(e) => setTestText(e.target.value)}
          placeholder="Dán nội dung thông báo ngân hàng hoặc tin nhắn rác vào đây để kiểm tra..."
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] focus:border-[#059669] focus:outline-none"
        />
        {diagnostics.accepted && diagnostics.parsed ? (
          <div className="rounded-xl bg-emerald-100/80 border border-emerald-300 p-2.5 text-[11px] text-emerald-950 space-y-0.5">
            <div className="flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
              KHỚP HỢP LỆ ({diagnostics.parsed.type === "income" ? "Thu nhập" : "Chi tiêu"})
            </div>
            <p>
              Số tiền:{" "}
              <strong>{diagnostics.parsed.amount.toLocaleString("vi-VN")} ₫</strong> · Ví:{" "}
              <strong>
                {walletNameMap.get(diagnostics.parsed.accountId) ||
                  diagnostics.parsed.accountId}
              </strong>
              {diagnostics.parsed.categoryId && (
                <>
                  {" "}
                  · Danh mục:{" "}
                  <strong>
                    {categoryNameMap.get(diagnostics.parsed.categoryId) ||
                      diagnostics.parsed.categoryId}
                  </strong>
                </>
              )}
            </p>
            <p className="truncate">Ghi chú: {diagnostics.parsed.note}</p>
          </div>
        ) : (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900 flex items-start gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>ĐÃ CHẶN RÁC:</strong> {diagnostics.reason}
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={savingCloud}
        onClick={() => void handleSaveToCloud()}
        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] py-2.5 text-[13px] font-semibold text-white disabled:opacity-60 cursor-pointer"
      >
        <Save className="w-4 h-4" />
        {savingCloud ? "Đang lưu quy tắc..." : "Lưu bộ lọc lên Cloud"}
      </button>
    </section>
  );
};

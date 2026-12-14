import React, { useEffect, useState } from "react";
import {
  BellRing,
  BookOpen,
  ChevronRight,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Pencil,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { CategoryItem } from "../../shared/ledger.types";
import { defaultPlatformAdapter } from "../adapters/platform.adapter";
import { CategoryIcon } from "../components/common/CategoryIcon";
import { AppUpdaterCard } from "../components/settings/AppUpdaterCard";
import { NotificationRulesPanel } from "../components/settings/NotificationRulesPanel";
import { CloudSyncClient } from "../services/cloud-sync.client";
import { exportTransactionsToCsv } from "../services/ledger-storage.service";
import { useLedger } from "../state/ledger-context";

/**
 * Màn hình Cài đặt:
 * - Hồ sơ Zalo & Đồng bộ hai chiều qua Vercel Hobby + Turso Cloud.
 * - Quản lý danh mục tùy chỉnh (thêm/ẩn danh mục Thu & Chi).
 * - Xuất CSV Excel và sao lưu JSON an toàn.
 */
const CATEGORY_ICON_OPTIONS = [
  "utensils",
  "coffee",
  "car",
  "shopping-bag",
  "home",
  "briefcase",
  "sparkles",
  "heart-handshake",
  "shield",
  "wallet",
  "trending-up",
  "gift",
  "tag",
];

const CATEGORY_COLOR_OPTIONS = [
  "#059669",
  "#EA580C",
  "#0284C7",
  "#7C3AED",
  "#DB2777",
  "#DC2626",
  "#0D9488",
  "#64748B",
];

export const SettingsPage: React.FC = () => {
  const {
    user,
    isNativeZalo,
    snapshot,
    cloudSettings,
    isSyncing,
    requestZaloAuthorize,
    updateCloudSettings,
    syncNowWithTurso,
    addCategory,
    saveCategory,
    deleteCategory,
    toggleArchiveCategory,
    showToast,
  } = useLedger();

  const [apiUrl, setApiUrl] = useState(cloudSettings.syncApiUrl);
  const [syncPasskey, setSyncPasskey] = useState(cloudSettings.syncPasskey || "");
  const [syncUserId, setSyncUserId] = useState(cloudSettings.syncUserId || "owner_default");
  const [showPasskey, setShowPasskey] = useState(false);
  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState<"expense" | "income">("expense");
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatType, setEditCatType] = useState<"expense" | "income">("expense");
  const [editCatIcon, setEditCatIcon] = useState("tag");
  const [editCatColor, setEditCatColor] = useState("#059669");
  const [editCatError, setEditCatError] = useState<string | null>(null);
  const [confirmDeleteCat, setConfirmDeleteCat] = useState(false);
  const [ingestLogs, setIngestLogs] = useState<
    Array<{
      transaction_id: string;
      source: string;
      raw_text: string;
      created_at: string;
    }>
  >([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsLoadedOnce, setLogsLoadedOnce] = useState(false);
  const [sampleNotification, setSampleNotification] = useState<{
    source?: string;
    text: string;
  } | null>(null);

  const handleLoadIngestLogs = async () => {
    setLoadingLogs(true);
    try {
      const client = new CloudSyncClient({
        baseUrl: apiUrl || cloudSettings.syncApiUrl,
        adapter: defaultPlatformAdapter,
      });
      const res = await client.fetchIngestLogs({
        syncPasskey: syncPasskey || cloudSettings.syncPasskey,
        zaloUserId: syncUserId || cloudSettings.syncUserId || user?.id,
        limit: 10,
      });
      setLogsLoadedOnce(true);
      if (res.ok) {
        setIngestLogs(res.logs);
      }
      showToast(res.message);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    setApiUrl(cloudSettings.syncApiUrl);
    setSyncPasskey(cloudSettings.syncPasskey || "");
    setSyncUserId(cloudSettings.syncUserId || "owner_default");
  }, [cloudSettings.syncApiUrl, cloudSettings.syncPasskey, cloudSettings.syncUserId]);

  const handleSaveCloudUrl = async (event: React.FormEvent) => {
    event.preventDefault();
    await updateCloudSettings({ syncApiUrl: apiUrl, syncPasskey, syncUserId });
  };

  const handleAddCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!catName.trim()) return;
    await addCategory({
      name: catName,
      type: catType,
      icon: catType === "income" ? "trending-up" : "tag",
      color: catType === "income" ? "#059669" : "#6366F1",
    });
    setCatName("");
  };

  const openEditCategoryModal = (cat: CategoryItem) => {
    setEditingCategory(cat);
    setEditCatName(cat.name);
    setEditCatType(cat.type);
    setEditCatIcon(cat.icon || "tag");
    setEditCatColor(cat.color || "#059669");
    setEditCatError(null);
    setConfirmDeleteCat(false);
  };

  const handleSaveEditedCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingCategory) return;
    setEditCatError(null);
    try {
      await saveCategory({
        id: editingCategory.id,
        name: editCatName,
        type: editCatType,
        icon: editCatIcon,
        color: editCatColor,
      });
      setEditingCategory(null);
    } catch (err) {
      setEditCatError(
        err instanceof Error ? err.message : "Không thể cập nhật danh mục."
      );
    }
  };

  const handleDeleteEditedCategory = async () => {
    if (!editingCategory) return;
    if (!confirmDeleteCat) {
      setConfirmDeleteCat(true);
      return;
    }
    await deleteCategory(editingCategory.id);
    setEditingCategory(null);
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    if (typeof URL.createObjectURL !== "function") {
      showToast("Trình duyệt hiện tại không hỗ trợ tải tệp trực tiếp.");
      return;
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Đã xuất tệp ${filename}`);
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsToCsv(snapshot);
    triggerDownload(csv, "so-thu-chi.csv", "text/csv;charset=utf-8;");
  };

  const handleExportJson = () => {
    const json = JSON.stringify(snapshot, null, 2);
    triggerDownload(json, "so-thu-chi-backup.json", "application/json");
  };

  return (
    <div className="space-y-4">
      {/* Hồ sơ thiết bị & Kho lưu trữ Rust SQLite */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-emerald-50 text-[#059669] font-bold text-[16px] flex items-center justify-center shrink-0">
            {(user?.name || "S").slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold text-slate-900 truncate">
              {user?.name || "Chủ sổ cá nhân"}
            </h2>
            <p className="text-[12px] text-slate-500">
              {isNativeZalo ? "Android / Desktop (Rust SQLite)" : "Web Local-First"} · ID:{" "}
              {syncUserId || user?.id || "owner_default"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void requestZaloAuthorize()}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#059669] py-2.5 text-[13px] font-semibold cursor-pointer"
        >
          <UserCheck className="w-4 h-4" />
          Làm mới thông tin hồ sơ
        </button>
      </section>

      {/* Đồng bộ đám mây Vercel Hobby + Supabase */}
      <form
        onSubmit={handleSaveCloudUrl}
        className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <CloudUpload className="w-4 h-4 text-[#059669]" />
          <h3 className="text-[14px] font-bold text-slate-900">
            Đồng bộ Cloud (Vercel + Supabase)
          </h3>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="cloud-sync-url"
            className="block text-[12px] font-semibold text-slate-600"
          >
            Địa chỉ Vercel API (HTTPS)
          </label>
          <input
            id="cloud-sync-url"
            type="url"
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder="https://so-thu-chi-cua-ban.vercel.app"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="cloud-sync-passkey"
            className="block text-[12px] font-semibold text-slate-600"
          >
            Mã khóa đồng bộ cá nhân (Sync Passkey)
          </label>
          <div className="relative">
            <input
              id="cloud-sync-passkey"
              type={showPasskey ? "text" : "password"}
              value={syncPasskey}
              onChange={(e) => setSyncPasskey(e.target.value)}
              placeholder="Nhập mã khóa đã đặt trên Vercel"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-10 py-2.5 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPasskey((prev) => !prev)}
              aria-label={showPasskey ? "Ẩn mã khóa" : "Hiện mã khóa"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
            >
              {showPasskey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="cloud-sync-user-id"
            className="block text-[12px] font-semibold text-slate-600"
          >
            Mã hồ sơ đồng bộ (Sync User ID)
          </label>
          <input
            id="cloud-sync-user-id"
            type="text"
            value={syncUserId}
            onChange={(e) => setSyncUserId(e.target.value)}
            placeholder="owner_default (hoặc Zalo User ID của bạn)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="flex-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 py-2.5 text-[13px] font-semibold text-slate-800 cursor-pointer"
          >
            Lưu cấu hình
          </button>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() =>
              void syncNowWithTurso({ syncApiUrl: apiUrl, syncPasskey, syncUserId })
            }
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] py-2.5 text-[13px] font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
            Đồng bộ ngay
          </button>
        </div>

        {cloudSettings.lastSyncedAt && (
          <p className="text-[11px] text-slate-500">
            Đồng bộ Cloud gần nhất:{" "}
            {new Date(cloudSettings.lastSyncedAt).toLocaleString("vi-VN")}
          </p>
        )}
      </form>

      {/* Quản lý danh mục tùy chỉnh */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Tag className="w-4 h-4 text-[#059669]" />
          <h3 className="text-[14px] font-bold text-slate-900">
            Danh mục Thu / Chi ({snapshot.categories.filter((c) => !c.deletedAt).length})
          </h3>
        </div>

        <form onSubmit={handleAddCategory} className="flex items-center gap-2">
          <input
            type="text"
            aria-label="Tên danh mục mới"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Thêm danh mục mới (vd: Tết 2027)..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
          />
          <select
            aria-label="Loại danh mục"
            value={catType}
            onChange={(e) => setCatType(e.target.value as "expense" | "income")}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[12px]"
          >
            <option value="expense">Chi</option>
            <option value="income">Thu</option>
          </select>
          <button
            type="submit"
            aria-label="Thêm danh mục"
            className="w-9 h-9 rounded-xl bg-[#059669] text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {snapshot.categories
            .filter((c) => !c.deletedAt)
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => openEditCategoryModal(cat)}
                aria-label={`Chỉnh sửa danh mục: ${cat.name}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium cursor-pointer hover:border-[#059669] ${
                  cat.isArchived
                    ? "border-slate-200 bg-slate-100 text-slate-400 line-through"
                    : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full flex items-center justify-center text-white"
                  style={{ backgroundColor: cat.color }}
                >
                  <CategoryIcon name={cat.icon} className="w-2.5 h-2.5" />
                </span>
                {cat.name}
                <Pencil className="w-2.5 h-2.5 text-slate-400" />
              </button>
            ))}
        </div>
      </section>

      {/* Liên kết mở Trang Hướng dẫn Ghi chép nhanh & Tự động đọc thông báo */}
      <Link
        to="/guide"
        className="flex items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200/80 p-4 hover:bg-emerald-50/40 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-2xl bg-emerald-50 text-[#059669] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-slate-900 truncate">
              Hướng dẫn Ghi chép nhanh & Đọc thông báo
            </p>
            <p className="text-[12px] text-slate-500 truncate">
              Cú pháp không dấu, từ khóa ví động & Webhook MacroDroid / iOS
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
      </Link>

      {/* Bộ lọc thông báo biến động số dư chống rác */}
      <NotificationRulesPanel
        apiUrl={apiUrl || cloudSettings.syncApiUrl}
        syncPasskey={syncPasskey || cloudSettings.syncPasskey || ""}
        syncUserId={syncUserId || cloudSettings.syncUserId || user?.id || "owner_default"}
        wallets={snapshot.wallets}
        categories={snapshot.categories}
        onToast={showToast}
        sampleNotification={sampleNotification}
      />

      {/* Nhật ký Webhook MacroDroid (Debug trực tiếp trên điện thoại) */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#059669]" />
            <h3 className="text-[14px] font-bold text-slate-900">
              Nhật ký Webhook MacroDroid
            </h3>
          </div>
          <button
            type="button"
            disabled={loadingLogs}
            onClick={() => void handleLoadIngestLogs()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${loadingLogs ? "animate-spin" : ""}`} />
            Kiểm tra log
          </button>
        </div>

        {logsLoadedOnce ? (
          ingestLogs.length > 0 ? (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {ingestLogs.map((log) => (
                <div
                  key={`${log.transaction_id}_${log.created_at}`}
                  className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5 text-[11px] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-slate-500">
                    <span className="font-mono font-semibold text-emerald-700 truncate">
                      {log.source || "unknown"}
                    </span>
                    <span className="shrink-0">
                      {new Date(log.created_at).toLocaleString("vi-VN")}
                    </span>
                  </div>
                  <p className="text-slate-800 break-words">{log.raw_text}</p>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] text-slate-400 font-mono truncate">
                      ID: {log.transaction_id}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setSampleNotification({
                          source: log.source,
                          text: log.raw_text,
                        })
                      }
                      className="text-[11px] font-semibold text-[#059669] hover:underline shrink-0 cursor-pointer"
                    >
                      Thử lọc mẫu này
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-slate-500">
              Chưa có thông báo nào được gửi từ MacroDroid lên máy chủ.
            </p>
          )
        ) : (
          <p className="text-[12px] text-slate-500">
            Bấm <strong>Kiểm tra log</strong> để xem 10 thông báo ngân hàng gần nhất MacroDroid đã gửi lên Cloud.
          </p>
        )}
      </section>

      {/* Sao lưu cục bộ & Xuất báo cáo */}
      <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-2.5">
        <h3 className="text-[14px] font-bold text-slate-900">
          Sao lưu & Xuất báo cáo
        </h3>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 py-2.5 text-[12px] font-semibold text-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#059669]" />
            Xuất CSV Excel
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 py-2.5 text-[12px] font-semibold text-slate-800 cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            Sao lưu JSON
          </button>
        </div>
      </section>

      {/* Kiểm tra và tự động cập nhật phiên bản APK */}
      <AppUpdaterCard onToast={showToast} />

      {/* Hộp thoại chỉnh sửa / ẩn / xóa danh mục */}
      {editingCategory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chỉnh sửa danh mục ${editingCategory.name}`}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-[440px] max-h-[86dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-4 pt-4 pb-3 border-b border-slate-100">
              <h3 className="text-[16px] font-bold text-slate-900">
                Chỉnh sửa danh mục
              </h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleDeleteEditedCategory()}
                  aria-label={
                    confirmDeleteCat
                      ? `Xác nhận xóa danh mục ${editingCategory.name}`
                      : `Xóa danh mục ${editingCategory.name}`
                  }
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[12px] font-semibold cursor-pointer ${
                    confirmDeleteCat
                      ? "bg-rose-600 text-white"
                      : "text-rose-600 hover:bg-rose-50"
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  {confirmDeleteCat ? "Xác nhận xóa" : ""}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  aria-label="Đóng chỉnh sửa danh mục"
                  className="w-9 h-9 rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form
              id="category-edit-form"
              onSubmit={handleSaveEditedCategory}
              className="flex-1 overflow-y-auto px-4 py-3 space-y-3"
            >
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2 space-y-1">
                  <label
                    htmlFor="cat-edit-name"
                    className="block text-[12px] font-semibold text-slate-600"
                  >
                    Tên danh mục
                  </label>
                  <input
                    id="cat-edit-name"
                    type="text"
                    value={editCatName}
                    onChange={(e) => setEditCatName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="cat-edit-type"
                    className="block text-[12px] font-semibold text-slate-600"
                  >
                    Loại
                  </label>
                  <select
                    id="cat-edit-type"
                    value={editCatType}
                    onChange={(e) =>
                      setEditCatType(e.target.value as "expense" | "income")
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[13px]"
                  >
                    <option value="expense">Chi tiêu</option>
                    <option value="income">Thu nhập</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[12px] font-semibold text-slate-600">
                  Biểu tượng & Màu sắc
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_ICON_OPTIONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setEditCatIcon(ic)}
                      aria-label={`Chọn icon danh mục ${ic}`}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                        editCatIcon === ic
                          ? "border-[#059669] bg-emerald-50 text-[#059669]"
                          : "border-slate-200 text-slate-600"
                      }`}
                    >
                      <CategoryIcon name={ic} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {CATEGORY_COLOR_OPTIONS.map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onClick={() => setEditCatColor(clr)}
                      aria-label={`Chọn màu danh mục ${clr}`}
                      className={`w-7 h-7 rounded-full cursor-pointer ${
                        editCatColor === clr ? "ring-2 ring-offset-2 ring-slate-800" : ""
                      }`}
                      style={{ backgroundColor: clr }}
                    />
                  ))}
                </div>
              </div>
            </form>

            <div className="shrink-0 border-t border-slate-100 bg-white px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+48px)] sm:pb-5 space-y-2">
              {editCatError && (
                <p role="alert" className="text-[12px] font-medium text-rose-600">
                  {editCatError}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void toggleArchiveCategory(editingCategory.id);
                    setEditingCategory(null);
                  }}
                  className="rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-3 text-[13px] font-semibold text-slate-700 cursor-pointer"
                >
                  {editingCategory.isArchived ? "Hiện lại" : "Ẩn bớt"}
                </button>
                <button
                  type="submit"
                  form="category-edit-form"
                  className="flex-1 rounded-2xl bg-[#059669] hover:bg-[#047857] py-3 text-[14px] font-bold text-white cursor-pointer"
                >
                  Lưu danh mục
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

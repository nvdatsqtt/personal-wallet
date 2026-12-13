import React from "react";
import { Cloud, CloudOff, RefreshCw } from "lucide-react";

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  hasCloudSync: boolean;
  isSyncing?: boolean;
  onQuickSync?: () => void;
}

/**
 * Thanh tiêu đề chuẩn vùng an toàn Zalo Mini App (chừa 96px bên phải cho cụm Capsule Button).
 * Huy hiệu Cloud cho phép bấm 1 chạm để đồng bộ nhanh dữ liệu mới từ MacroDroid / thiết bị khác.
 */
export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  subtitle,
  hasCloudSync,
  isSyncing = false,
  onQuickSync,
}) => {
  return (
    <header className="zma-header sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <h1 className="text-[18px] font-bold tracking-tight text-slate-900 truncate">
            {title}
          </h1>
          {hasCloudSync && onQuickSync ? (
            <button
              type="button"
              disabled={isSyncing}
              onClick={onQuickSync}
              aria-label="Đồng bộ nhanh với Cloud"
              title="Bấm để đồng bộ nhanh dữ liệu mới từ Cloud"
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold shrink-0 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {isSyncing ? (
                <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : (
                <Cloud className="w-3 h-3" aria-hidden="true" />
              )}
              {isSyncing ? "Đang sync..." : "Cloud"}
            </button>
          ) : (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold shrink-0 ${
                hasCloudSync
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {hasCloudSync ? (
                <>
                  <Cloud className="w-3 h-3" aria-hidden="true" />
                  Cloud
                </>
              ) : (
                <>
                  <CloudOff className="w-3 h-3" aria-hidden="true" />
                  Local
                </>
              )}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="text-[12px] text-slate-500 truncate">{subtitle}</p>
        )}
      </div>
    </header>
  );
};

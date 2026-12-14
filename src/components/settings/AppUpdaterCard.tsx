import React, { useState } from "react";
import { ArrowDownToLine, CheckCircle2, RefreshCw, Smartphone } from "lucide-react";
import {
  defaultPlatformAdapter,
  type ReleaseUpdateInfo,
} from "../../adapters/platform.adapter";

interface AppUpdaterCardProps {
  onToast: (message: string) => void;
}

/**
 * Thẻ kiểm tra và tự động tải/cài đè bản cập nhật APK mới ngay bên trong ứng dụng Android.
 */
export const AppUpdaterCard: React.FC<AppUpdaterCardProps> = ({ onToast }) => {
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<ReleaseUpdateInfo | null>(null);

  const isNative = defaultPlatformAdapter.isNativeTauri();

  const handleCheckUpdate = async () => {
    setChecking(true);
    try {
      const info = await defaultPlatformAdapter.checkAppUpdate();
      setUpdateInfo(info);
      if (info.hasUpdate) {
        onToast(`Đã có phiên bản mới v${info.latestVersion}!`);
      } else {
        onToast(`Bạn đang dùng phiên bản mới nhất (v${info.currentVersion}).`);
      }
    } catch (error) {
      onToast(
        error instanceof Error
          ? error.message
          : "Không kiểm tra được phiên bản mới từ GitHub."
      );
    } finally {
      setChecking(false);
    }
  };

  const handleDownloadAndInstall = async () => {
    if (!updateInfo?.apkDownloadUrl) {
      onToast("Bản phát hành này chưa có tệp APK.");
      return;
    }

    if (!isNative) {
      window.open(updateInfo.apkDownloadUrl, "_blank", "noopener,noreferrer");
      return;
    }

    setInstalling(true);
    try {
      onToast("Đang tải gói cập nhật APK...");
      const localPath = await defaultPlatformAdapter.downloadUpdateApk(
        updateInfo.apkDownloadUrl
      );
      const status = defaultPlatformAdapter.installDownloadedApk(localPath);
      if (status === "NEED_PERMISSION") {
        onToast(
          "Vui lòng bật quyền 'Cho phép từ nguồn này' trong Cài đặt Android rồi bấm Cập nhật lại."
        );
      } else if (status === "OK") {
        onToast("Đang mở trình cài đặt cập nhật Android...");
      } else {
        onToast(status.replace(/^ERROR:/, "") || "Không mở được trình cài đặt APK.");
      }
    } catch (error) {
      onToast(
        error instanceof Error ? error.message : "Tải bản cập nhật APK thất bại."
      );
    } finally {
      setInstalling(false);
    }
  };

  return (
    <section className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-[#059669]" />
          <h3 className="text-[14px] font-bold text-slate-900">
            Cập nhật ứng dụng
          </h3>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-mono font-semibold text-slate-700">
          v{updateInfo?.currentVersion || "0.1.8"}
        </span>
      </div>

      <button
        type="button"
        disabled={checking || installing}
        onClick={() => void handleCheckUpdate()}
        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 py-2.5 text-[13px] font-semibold text-slate-800 disabled:opacity-60 cursor-pointer"
      >
        <RefreshCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} />
        {checking ? "Đang kiểm tra phiên bản mới..." : "Kiểm tra cập nhật mới"}
      </button>

      {updateInfo && (
        <div
          className={`rounded-xl border p-3 text-[12px] space-y-2 ${
            updateInfo.hasUpdate
              ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
              : "border-slate-200 bg-slate-50 text-slate-700"
          }`}
        >
          {updateInfo.hasUpdate ? (
            <>
              <div className="flex items-center justify-between gap-2 font-bold">
                <span>Có bản mới: v{updateInfo.latestVersion}</span>
                {updateInfo.apkSizeBytes ? (
                  <span className="text-[11px] font-normal text-emerald-800">
                    {(updateInfo.apkSizeBytes / (1024 * 1024)).toFixed(1)} MB
                  </span>
                ) : null}
              </div>
              {updateInfo.releaseNotes && (
                <p className="text-[11px] text-emerald-900/80 whitespace-pre-line line-clamp-3">
                  {updateInfo.releaseNotes}
                </p>
              )}
              {updateInfo.apkDownloadUrl && (
                <button
                  type="button"
                  disabled={installing}
                  onClick={() => void handleDownloadAndInstall()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] py-2.5 text-[13px] font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  {installing
                    ? "Đang tải APK..."
                    : isNative
                      ? "Tải & Cập nhật ngay"
                      : "Tải file APK mới"}
                </button>
              )}
            </>
          ) : (
            <div className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-[#059669]" />
              <span>Bạn đang dùng bản mới nhất (v{updateInfo.currentVersion}).</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

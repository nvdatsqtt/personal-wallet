import React from "react";
import { HashRouter, Route, Routes, useLocation } from "react-router-dom";
import type { PlatformAdapter } from "./adapters/platform.adapter";
import { AppHeader } from "./components/layout/AppHeader";
import { BottomNav } from "./components/layout/BottomNav";
import { TransactionComposerModal } from "./components/transactions/TransactionComposerModal";
import { expenseEnv } from "./config/env";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { LedgerPage } from "./pages/LedgerPage";
import { QuickGuidePage } from "./pages/QuickGuidePage";
import { SettingsPage } from "./pages/SettingsPage";
import { WalletsPage } from "./pages/WalletsPage";
import { LedgerProvider, useLedger } from "./state/ledger-context";

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/": {
    title: expenseEnv.appName,
    subtitle: "Ghi chép nhanh & kiểm soát dòng tiền tháng",
  },
  "/analytics": {
    title: "Phân tích & Ngân sách",
    subtitle: "Hạn mức chi tiêu và cơ cấu danh mục",
  },
  "/wallets": {
    title: "Ví & Tài sản ròng",
    subtitle: "Tách bạch tài sản có, nợ trả sau và quỹ riêng",
  },
  "/settings": {
    title: "Cài đặt & Đồng bộ",
    subtitle: "Local-First kết nối Cloud qua Vercel & Supabase",
  },
  "/guide": {
    title: "Hướng dẫn Ghi nhanh",
    subtitle: "Cú pháp gõ 1 dòng & tự động đọc thông báo",
  },
};

/**
 * Khung giao diện chính của Sổ Thu Chi Zalo Mini App.
 */
export const ExpenseMiniAppShell: React.FC = () => {
  const location = useLocation();
  const {
    cloudSettings,
    isLoading,
    isSyncing,
    toastMessage,
    dismissToast,
    openComposer,
    syncNowWithTurso,
  } = useLedger();

  const meta = PAGE_TITLES[location.pathname] ?? PAGE_TITLES["/"];

  return (
    <div className="zma-viewport-shell">
      <div className="zma-app-frame">
        <AppHeader
          title={meta.title}
          subtitle={meta.subtitle}
          hasCloudSync={Boolean(cloudSettings.syncApiUrl)}
          isSyncing={isSyncing}
          onQuickSync={() => void syncNowWithTurso()}
        />

        <main className="zma-main-scroll">
          {isLoading ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-36 rounded-2xl bg-slate-200/70 animate-pulse" />
              <div className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />
            </div>
          ) : (
            <Routes>
              <Route path="/" element={<LedgerPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/wallets" element={<WalletsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/guide" element={<QuickGuidePage />} />
              <Route path="*" element={<LedgerPage />} />
            </Routes>
          )}
        </main>

        <TransactionComposerModal />

        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            onClick={dismissToast}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-[360px] w-[calc(100%-32px)] rounded-xl bg-slate-900 text-white px-4 py-2.5 text-[13px] font-medium shadow-lg text-center cursor-pointer"
          >
            {toastMessage}
          </div>
        )}

        <BottomNav onAddClick={() => openComposer(null)} />
      </div>
    </div>
  );
};

interface AppProps {
  adapter?: PlatformAdapter;
}

export const App: React.FC<AppProps> = ({ adapter }) => {
  return (
    <LedgerProvider adapter={adapter}>
      <HashRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <ExpenseMiniAppShell />
      </HashRouter>
    </LedgerProvider>
  );
};

export default App;

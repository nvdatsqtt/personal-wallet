import React from "react";
import { NavLink } from "react-router-dom";
import { BookOpen, PieChart, Plus, Settings, Wallet } from "lucide-react";

interface BottomNavProps {
  onAddClick: () => void;
}

/**
 * Thanh điều hướng đáy 4 tab kèm nút nổi trung tâm `+` để ghi chép giao dịch trong 1 chạm.
 */
export const BottomNav: React.FC<BottomNavProps> = ({ onAddClick }) => {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center justify-center min-h-[52px] rounded-xl transition-colors duration-150 ${
      isActive
        ? "text-[#059669] font-semibold"
        : "text-slate-500 hover:text-slate-800"
    }`;

  return (
    <nav
      aria-label="Điều hướng chính"
      className="zma-bottom-nav grid grid-cols-5 items-center px-1.5 pt-1"
    >
      <NavLink to="/" end className={linkClass}>
        <BookOpen className="w-5 h-5" />
        <span className="mt-1 text-[11px] leading-none">Sổ thu chi</span>
      </NavLink>

      <NavLink to="/analytics" className={linkClass}>
        <PieChart className="w-5 h-5" />
        <span className="mt-1 text-[11px] leading-none">Phân tích</span>
      </NavLink>

      <div className="flex items-center justify-center">
        <button
          type="button"
          onClick={onAddClick}
          aria-label="Ghi chép giao dịch mới"
          className="-mt-4 w-12 h-12 rounded-full bg-[#059669] hover:bg-[#047857] text-white shadow-md shadow-emerald-600/25 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>

      <NavLink to="/wallets" className={linkClass}>
        <Wallet className="w-5 h-5" />
        <span className="mt-1 text-[11px] leading-none">Ví & Tài sản</span>
      </NavLink>

      <NavLink to="/settings" className={linkClass}>
        <Settings className="w-5 h-5" />
        <span className="mt-1 text-[11px] leading-none">Cài đặt</span>
      </NavLink>
    </nav>
  );
};

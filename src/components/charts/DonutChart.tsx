import React from "react";
import type { CategoryBreakdownItem } from "../../../shared/ledger.types";
import { formatCompactVnd } from "../../utils/currency";

interface DonutChartProps {
  items: CategoryBreakdownItem[];
  centerLabel: string;
  totalAmount: number;
}

/**
 * Biểu đồ vòng Donut SVG thuần siêu nhẹ, hiển thị tổng tiền ở tâm và không bao giờ cắt chữ.
 */
export const DonutChart: React.FC<DonutChartProps> = ({
  items,
  centerLabel,
  totalAmount,
}) => {
  const size = 176;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercent = 0;

  return (
    <div className="relative flex items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`Biểu đồ ${centerLabel}: ${formatCompactVnd(totalAmount)}`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
        />

        {items.map((item) => {
          const segmentLength = (item.percentage / 100) * circumference;
          const dashOffset = -(cumulativePercent / 100) * circumference;
          cumulativePercent += item.percentage;

          return (
            <circle
              key={item.categoryId}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={item.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${Math.max(0, segmentLength - 1.5)} ${circumference}`}
              strokeDashoffset={dashOffset}
              strokeLinecap="butt"
            />
          );
        })}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
        <span className="text-[11px] font-medium text-slate-500">
          {centerLabel}
        </span>
        <span className="mt-0.5 text-[18px] font-bold text-slate-900 tabular-money">
          {formatCompactVnd(totalAmount)}
        </span>
      </div>
    </div>
  );
};

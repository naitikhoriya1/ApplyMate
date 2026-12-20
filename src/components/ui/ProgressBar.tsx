import React from "react";

interface ProgressBarProps {
  value: number; // 0 to 100
  color?: "blue" | "emerald" | "amber" | "pink";
  height?: "sm" | "md" | "lg";
  showLabel?: boolean;
  className?: string;
}

export function ProgressBar({
  value,
  color = "pink",
  height = "md",
  showLabel = false,
  className = "",
}: ProgressBarProps) {
  const clampedValue = Math.min(100, Math.max(0, value));

  const colors = {
    blue: "liquid-progress-pink",
    pink: "liquid-progress-pink",
    emerald: "liquid-progress-emerald",
    amber: "liquid-progress-amber",
  };

  const heights = {
    sm: "h-1.5",
    md: "h-2.5",
    lg: "h-3.5",
  };

  return (
    <div className={`w-full ${className}`}>
      {showLabel && (
        <div className="flex justify-between items-center mb-1.5 text-xs font-medium text-[#7B7788] dark:text-[#ABA6BC]">
          <span>Completion</span>
          <span className="font-bold text-[#2A2730] dark:text-[#F4F1F8]">
            {clampedValue}%
          </span>
        </div>
      )}
      <div
        className={`w-full bg-white/55 border border-white/75 dark:bg-white/10 dark:border-white/10 rounded-full overflow-hidden shadow-[inset_0_1px_2px_rgba(120,96,120,0.08)] ${heights[height]}`}
      >
        <div
          className={`${heights[height]} ${colors[color]} rounded-full transition-all duration-500 ease-out`}
          style={{ width: `${clampedValue}%` }}
        />
      </div>
    </div>
  );
}

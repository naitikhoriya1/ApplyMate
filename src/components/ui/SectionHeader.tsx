import React from "react";

interface SectionHeaderProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function SectionHeader({
  icon,
  title,
  description,
  action,
}: SectionHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4 mb-5">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFE5EC] to-[#EFE2FF] text-[#B8327A] dark:from-[#FF6FA3]/25 dark:to-[#A855F7]/25 dark:text-[#F9A8D4] border border-white/60 dark:border-white/10">
          {icon}
        </div>
        <div>
          <h2 className="text-base font-bold tracking-[-0.01em] text-[#1A1A1A] dark:text-[#F6F4F8]">
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-sm text-[#6B7280] dark:text-[#A4A0B2]">
              {description}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

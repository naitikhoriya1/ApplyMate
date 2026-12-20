import React from "react";

export type BadgeVariant =
  | "default"
  | "success"
  | "warning"
  | "info"
  | "danger"
  | "outline";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  children: React.ReactNode;
}

export function Badge({
  variant = "default",
  className = "",
  children,
  ...props
}: BadgeProps) {
  const variantStyles: Record<BadgeVariant, string> = {
    default:
      "bg-white/60 text-[#4A4656] border-white/80 dark:bg-white/10 dark:text-zinc-100 dark:border-white/14",
    success:
      "bg-[#D9F7EC]/80 text-[#1C6450] border-white/80 dark:bg-emerald-400/16 dark:text-emerald-200 dark:border-emerald-300/22",
    warning:
      "bg-[#FFF0D1]/85 text-[#8A5A1A] border-white/80 dark:bg-amber-400/16 dark:text-amber-200 dark:border-amber-300/22",
    info:
      "bg-[#F3E5FD]/82 text-[#693D8E] border-white/80 dark:bg-violet-400/16 dark:text-violet-200 dark:border-violet-300/22",
    danger:
      "bg-[#FFE2E8]/85 text-[#9B344E] border-white/80 dark:bg-rose-400/16 dark:text-rose-200 dark:border-rose-300/22",
    outline:
      "bg-white/42 text-[#7B7788] border-white/75 dark:bg-white/[0.04] dark:text-[#ABA6BC] dark:border-white/14",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border backdrop-blur-sm whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-none ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}

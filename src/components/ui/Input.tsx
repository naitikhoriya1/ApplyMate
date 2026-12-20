import React from "react";
import { cn } from "@/utils";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  icon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ error, icon, className, ...props }, ref) => {
    const base =
      "w-full rounded-2xl border bg-white/80 dark:bg-white/[0.06] text-sm text-[#1A1A1A] dark:text-[#F6F4F8] placeholder:text-[#9CA3AF] dark:placeholder:text-[#7E7990] transition-all focus:outline-none focus:ring-2 disabled:opacity-50 disabled:cursor-not-allowed";

    const borderClass = error
      ? "border-rose-400 dark:border-rose-500 focus:ring-rose-500/20 focus:border-rose-400"
      : "border-black/[0.08] dark:border-white/12 focus:ring-pink-400/25 focus:border-pink-400/60 dark:focus:border-pink-400/50";

    const paddingClass = icon ? "pl-10 pr-4 py-2.5" : "px-3.5 py-2.5";

    return (
      <div className="relative">
        {icon && (
          <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] dark:text-[#A4A0B2]">
            {icon}
          </div>
        )}
        <input
          ref={ref}
          className={cn(base, borderClass, paddingClass, className)}
          {...props}
        />
      </div>
    );
  }
);
Input.displayName = "Input";

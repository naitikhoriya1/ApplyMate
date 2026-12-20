import React from "react";
import { cn } from "@/utils";

interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ error, className, ...props }, ref) => {
    const base =
      "w-full rounded-2xl border bg-white/80 dark:bg-white/[0.06] text-sm text-[#1A1A1A] dark:text-[#F6F4F8] placeholder:text-[#9CA3AF] dark:placeholder:text-[#7E7990] transition-all focus:outline-none focus:ring-2 resize-none disabled:opacity-50";

    const borderClass = error
      ? "border-rose-400 dark:border-rose-500 focus:ring-rose-500/20 focus:border-rose-400"
      : "border-black/[0.08] dark:border-white/12 focus:ring-pink-400/25 focus:border-pink-400/60 dark:focus:border-pink-400/50";

    return (
      <textarea
        ref={ref}
        className={cn(base, borderClass, "px-3.5 py-2.5", className)}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

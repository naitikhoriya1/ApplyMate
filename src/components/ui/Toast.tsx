import React from "react";
import { CheckCircle2 } from "lucide-react";

interface ToastProps {
  show: boolean;
  message?: string;
}

export function Toast({ show, message = "Saved!" }: ToastProps) {
  return (
    <div
      aria-live="polite"
      className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-full bg-[#1A1A1A] dark:bg-white px-5 py-3 text-sm font-semibold text-white dark:text-[#1A1A1A] shadow-[0_18px_40px_-12px_rgba(26,26,26,0.45)] transition-all duration-300 ${
        show
          ? "translate-y-0 opacity-100"
          : "translate-y-4 opacity-0 pointer-events-none"
      }`}
    >
      <CheckCircle2 size={16} className="text-[#2DD4BF] dark:text-[#10B981] shrink-0" />
      {message}
    </div>
  );
}

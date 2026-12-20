import React from "react";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: React.ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center font-semibold rounded-full transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-300/50 disabled:opacity-50 disabled:cursor-not-allowed select-none cursor-pointer backdrop-blur-md";

  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-[#2E2A38]/88 hover:bg-[#3A3546]/95 text-white border border-white/25 dark:bg-white/90 dark:hover:bg-white dark:text-[#211C29] shadow-[0_10px_24px_-10px_rgba(46,42,56,0.34)] active:scale-[0.98]",
    secondary:
      "bg-white/62 hover:bg-white/88 text-[#2A2730] border border-white/85 shadow-[0_6px_18px_-8px_rgba(145,110,138,0.2),inset_0_1px_0_rgba(255,255,255,0.95)] dark:bg-white/10 dark:hover:bg-white/16 dark:text-white dark:border-white/16",
    outline:
      "bg-white/42 hover:bg-white/75 border border-white/78 text-[#2A2730] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:bg-white/[0.04] dark:hover:bg-white/10 dark:border-white/14 dark:text-zinc-100",
    ghost:
      "hover:bg-white/55 dark:hover:bg-white/[0.08] text-[#7B7788] hover:text-[#2A2730] dark:text-[#ABA6BC] dark:hover:text-white",
    danger:
      "bg-rose-400/14 text-rose-700 hover:bg-rose-400/24 border border-rose-300/45 dark:bg-rose-400/18 dark:text-rose-200 dark:hover:bg-rose-400/28 dark:border-rose-300/25",
  };

  const sizes: Record<ButtonSize, string> = {
    sm: "text-xs px-3.5 py-2 gap-1.5",
    md: "text-sm px-5 py-2.5 gap-2",
    lg: "text-sm px-6 py-3 gap-2.5",
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

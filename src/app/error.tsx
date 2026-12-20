"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorBoundary({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[ApplyMate UI Error]", error);
  }, [error]);

  const message =
    error instanceof Error && error.message
      ? error.message
      : "An unexpected error occurred while rendering this page.";

  return (
    <div className="flex min-h-[55vh] items-center justify-center p-6">
      <div className="glass-card-strong w-full max-w-md rounded-[28px] p-7 space-y-4">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-[#1A1A1A] dark:text-[#F6F4F8]">
          Something went wrong
        </h2>
        <p className="text-sm text-[#6B7280] dark:text-[#A4A0B2] leading-relaxed">
          {message}
        </p>
        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-full bg-[#1A1A1A] dark:bg-white text-white dark:text-[#1A1A1A] px-5 py-2 text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity"
          >
            Try again
          </button>
          <Link
            href="/"
            className="rounded-full border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/10 px-5 py-2 text-xs font-semibold text-[#1A1A1A] dark:text-white hover:bg-white transition-colors"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

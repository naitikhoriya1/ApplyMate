"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[ApplyMate Global Error]", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-[#FFF1EC] text-[#1A1A1A] p-6 font-sans">
        <div className="w-full max-w-md rounded-[28px] border border-white/80 bg-white/80 backdrop-blur-xl p-7 shadow-xl space-y-4">
          <title>ApplyMate — Error</title>
          <h2 className="text-xl font-extrabold tracking-tight">Application error</h2>
          <p className="text-sm text-[#6B7280] leading-relaxed">
            ApplyMate hit an unexpected error. Your local profile, resumes, interviews, and applications remain safely stored in your browser.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-full bg-[#1A1A1A] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
          >
            Reload view
          </button>
        </div>
      </body>
    </html>
  );
}

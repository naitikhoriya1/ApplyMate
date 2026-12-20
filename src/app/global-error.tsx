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
      <body className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 p-6 font-sans">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm">
          <title>ApplyMate — Error</title>
          <h2 className="text-lg font-semibold">Application error</h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            ApplyMate hit an unexpected error. Your local profile and resumes remain safely stored in your browser.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
          >
            Reload view
          </button>
        </div>
      </body>
    </html>
  );
}

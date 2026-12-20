import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[55vh] items-center justify-center p-6">
      <div className="glass-card-strong w-full max-w-md rounded-[28px] p-8 text-center space-y-3">
        <p className="inline-flex px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-pink-500/15 text-[#A33672] dark:text-[#F9A8D4]">
          404
        </p>
        <h2 className="text-2xl font-extrabold tracking-[-0.025em] text-[#1A1A1A] dark:text-[#F6F4F8]">
          Page not found
        </h2>
        <p className="text-sm text-[#6B7280] dark:text-[#A4A0B2]">
          The page you requested does not exist in ApplyMate.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-full bg-[#1A1A1A] dark:bg-white text-white dark:text-[#1A1A1A] px-5 py-2.5 text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            Back to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}

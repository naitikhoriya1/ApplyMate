export default function Loading() {
  return (
    <div className="space-y-6 soft-fade-in" aria-busy="true" aria-label="Loading page">
      {/* Header skeleton */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2.5">
          <div className="liquid-skeleton h-9 w-48 rounded-full" />
          <div className="liquid-skeleton h-4 w-72 max-w-full rounded-full" />
        </div>
        <div className="flex gap-2">
          <div className="liquid-skeleton h-9 w-28 rounded-full" />
          <div className="liquid-skeleton h-9 w-28 rounded-full" />
        </div>
      </div>

      {/* Hero accent cards skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="liquid-skeleton h-40 rounded-[28px]" />
        <div className="liquid-skeleton h-40 rounded-[28px]" />
        <div className="liquid-skeleton h-40 rounded-[28px]" />
      </div>

      {/* Stat cards skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="liquid-skeleton h-28 rounded-[26px]" />
        <div className="liquid-skeleton h-28 rounded-[26px]" />
        <div className="liquid-skeleton h-28 rounded-[26px]" />
        <div className="liquid-skeleton h-28 rounded-[26px]" />
      </div>

      {/* Content panels skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="liquid-skeleton h-64 rounded-[26px] lg:col-span-2" />
        <div className="liquid-skeleton h-64 rounded-[26px]" />
      </div>
    </div>
  );
}

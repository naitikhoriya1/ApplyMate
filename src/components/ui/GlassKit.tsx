"use client";

import React, { useId } from "react";
import Link from "next/link";
import { ArrowUpRight, Plus, X } from "lucide-react";

/**
 * PageHeader — Large, tight-tracking headline + friendly one-line subtext
 * and optional right-side quick-action pills.
 */
interface PageHeaderProps {
  title: string;
  subtitle: string;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, eyebrow, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-1">
      <div className="space-y-1.5 min-w-0">
        {eyebrow && <div className="mb-1">{eyebrow}</div>}
        <h1 className="text-3xl sm:text-[2.5rem] font-extrabold tracking-[-0.035em] leading-[1.08] text-[#1A1A1A] dark:text-[#F6F4F8]">
          {title}
        </h1>
        <p className="text-sm sm:text-[15px] text-[#6B7280] dark:text-[#A4A0B2] leading-relaxed">
          {subtitle}
        </p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
}

/**
 * SparklineChart — Crisp SVG dual-segment sparkline comparing
 * muted "last week" vs highlighted "this week".
 */
interface SparklineChartProps {
  previousWeek: number[];
  thisWeek: number[];
  accent?: "emerald" | "pink" | "amber" | "violet" | "rose";
  className?: string;
}

const SPARK_COLORS = {
  emerald: "#5BC8A6",
  pink: "#E995B9",
  amber: "#EBB16A",
  violet: "#B392E8",
  rose: "#E58B9C",
};

export function SparklineChart({
  previousWeek,
  thisWeek,
  accent = "emerald",
  className = "",
}: SparklineChartProps) {
  const gradId = useId().replace(/:/g, "");
  const all = [...previousWeek, ...thisWeek];
  const max = Math.max(...all, 1);
  const width = 128;
  const height = 40;
  const padX = 3;
  const padY = 5;

  const toPoints = (arr: number[], startIndex: number) =>
    arr.map((val, idx) => {
      const totalPts = Math.max(all.length - 1, 1);
      const x = padX + ((startIndex + idx) / totalPts) * (width - padX * 2);
      const y = height - padY - (val / max) * (height - padY * 2);
      return { x, y };
    });

  const prevPts = toPoints(previousWeek, 0);
  const currPts = toPoints(thisWeek, Math.max(previousWeek.length - 1, 0));

  const toPath = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length === 0) return "";
    return pts.reduce((acc, pt, i) => {
      if (i === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      const prev = pts[i - 1];
      const cx = ((prev.x + pt.x) / 2).toFixed(1);
      return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    }, "");
  };

  const prevPath = toPath(prevPts);
  const currPath = toPath(currPts);
  const lastPt = currPts[currPts.length - 1];
  const firstCurrPt = currPts[0];
  const areaPath =
    currPts.length > 1 && lastPt && firstCurrPt
      ? `${currPath} L ${lastPt.x.toFixed(1)} ${height} L ${firstCurrPt.x.toFixed(1)} ${height} Z`
      : "";

  const strokeColor = SPARK_COLORS[accent];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`w-[120px] h-[38px] overflow-visible ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      {prevPath && (
        <path
          d={prevPath}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="3 3"
        />
      )}
      {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
      {currPath && (
        <path
          d={currPath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      )}
      {lastPt && (
        <circle
          cx={lastPt.x}
          cy={lastPt.y}
          r="3.2"
          fill={strokeColor}
          stroke="white"
          strokeWidth="1.5"
        />
      )}
    </svg>
  );
}

/**
 * StatCard — White/glass card with small gray label, bold metric,
 * colored trend dot badge, and dual-week SparklineChart.
 */
interface StatCardProps {
  label: string;
  value: string | number;
  deltaLabel?: string;
  direction?: "up" | "down" | "flat";
  previousWeek?: number[];
  thisWeek?: number[];
  accent?: "emerald" | "pink" | "amber" | "violet" | "rose";
  sublabel?: string;
  href?: string;
}

export function StatCard({
  label,
  value,
  deltaLabel,
  direction = "flat",
  previousWeek = [0, 0, 0, 0, 0, 0, 0],
  thisWeek = [0, 0, 0, 0, 0, 0, 0],
  accent = "emerald",
  sublabel,
  href,
}: StatCardProps) {
  const trendClasses =
    direction === "up"
      ? "bg-emerald-400/18 text-emerald-800 border border-emerald-400/22 dark:bg-emerald-400/16 dark:text-emerald-200 dark:border-emerald-300/20"
      : direction === "down"
        ? "bg-rose-400/16 text-rose-800 border border-rose-400/22 dark:bg-rose-400/16 dark:text-rose-200 dark:border-rose-300/20"
        : "bg-white/55 text-[#7B7788] border border-white/75 dark:bg-white/10 dark:text-[#ABA6BC] dark:border-white/12";

  const content = (
    <div className="glass-card rounded-[26px] p-5 sm:p-6 flex flex-col justify-between gap-4 h-full hover:-translate-y-0.5 transition-all duration-200 group">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A4A0B2]">
          {label}
        </span>
        {deltaLabel && (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${trendClasses}`}
          >
            {direction === "up" ? "▲" : direction === "down" ? "▼" : "•"}
            <span>{deltaLabel}</span>
          </span>
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-3xl font-extrabold tracking-[-0.03em] text-[#1A1A1A] dark:text-[#F6F4F8] tabular-nums leading-none">
            {value}
          </div>
          {sublabel && (
            <p className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2] mt-2 truncate">
              {sublabel}
            </p>
          )}
        </div>
        <SparklineChart
          previousWeek={previousWeek}
          thisWeek={thisWeek}
          accent={direction === "down" ? "rose" : accent}
          className="text-[#6B7280] dark:text-[#A4A0B2] shrink-0"
        />
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full">
        {content}
      </Link>
    );
  }
  return content;
}

/**
 * HeroGradientCard — Vibrant soft-radial-gradient accent card
 * (amber, pink, teal) for signature ApplyMate KPIs.
 */
interface HeroGradientCardProps {
  variant: "amber" | "pink" | "teal";
  label: string;
  value: string | number;
  supporting: string;
  icon: React.ReactNode;
  microBars?: number[];
  href?: string;
}

export function HeroGradientCard({
  variant,
  label,
  value,
  supporting,
  icon,
  microBars,
  href,
}: HeroGradientCardProps) {
  const variantClass =
    variant === "amber"
      ? "hero-card-amber"
      : variant === "pink"
        ? "hero-card-pink"
        : "hero-card-teal";

  const maxBar = microBars ? Math.max(...microBars, 1) : 1;

  const barFill =
    variant === "amber"
      ? "bg-[#6E4427]/25 dark:bg-white/32"
      : variant === "pink"
        ? "bg-[#6B3B6E]/25 dark:bg-white/32"
        : "bg-[#235E52]/25 dark:bg-white/32";

  const barLatest =
    variant === "amber"
      ? "bg-[#6E4427]/65 dark:bg-white/88"
      : variant === "pink"
        ? "bg-[#6B3B6E]/65 dark:bg-white/88"
        : "bg-[#235E52]/65 dark:bg-white/88";

  const body = (
    <div
      className={`${variantClass} rounded-[28px] p-6 relative overflow-hidden flex flex-col justify-between min-h-[168px] transition-all duration-300 hover:-translate-y-1 hover:shadow-xl group`}
    >
      <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/45 dark:bg-white/12 blur-2xl" />
      <div className="pointer-events-none absolute -left-8 -bottom-10 h-28 w-28 rounded-full bg-white/35 dark:bg-white/8 blur-2xl" />
      <div className="relative z-10 flex items-center justify-between gap-3">
        <span className="text-xs font-bold tracking-wide uppercase opacity-75">
          {label}
        </span>
        <div className="h-10 w-10 rounded-2xl bg-white/55 dark:bg-white/16 backdrop-blur-md border border-white/80 dark:border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] flex items-center justify-center shrink-0">
          {icon}
        </div>
      </div>

      <div className="relative z-10 mt-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="text-4xl font-extrabold tracking-[-0.035em] leading-none tabular-nums">
            {value}
          </div>
          <p className="text-xs font-semibold opacity-70 mt-2 truncate">
            {supporting}
          </p>
        </div>

        {microBars && microBars.length > 0 && (
          <div className="flex items-end gap-1 h-11 shrink-0" aria-hidden="true">
            {microBars.map((val, idx) => {
              const pct = Math.max(18, Math.round((val / maxBar) * 100));
              const isLatest = idx === microBars.length - 1;
              return (
                <div
                  key={idx}
                  className={`w-2 rounded-full transition-all ${
                    isLatest ? barLatest : barFill
                  }`}
                  style={{ height: `${pct}%` }}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block">
        {body}
      </Link>
    );
  }
  return body;
}

/**
 * FilterPill — Rounded pill filter tab with optional dismiss "×".
 * Active: dark charcoal fill; Inactive: soft light gray glass outline.
 */
interface FilterPillProps {
  label: string;
  active?: boolean;
  count?: number;
  onClick?: () => void;
  onDismiss?: () => void;
}

export function FilterPill({
  label,
  active = false,
  count,
  onClick,
  onDismiss,
}: FilterPillProps) {
  return (
    <div
      className={`inline-flex items-center rounded-full text-xs font-semibold transition-all whitespace-nowrap border backdrop-blur-md ${
        active
          ? "bg-[#2E2A38]/88 text-white border-white/25 dark:bg-white/90 dark:text-[#211C29] dark:border-white shadow-[0_8px_18px_-8px_rgba(46,42,56,0.32)]"
          : "bg-white/50 hover:bg-white/78 text-[#595566] border-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] dark:bg-white/[0.06] dark:hover:bg-white/12 dark:text-[#CFC9DE] dark:border-white/14"
      }`}
    >
      <button
        type="button"
        onClick={onClick}
        className={`flex items-center gap-1.5 cursor-pointer py-1.5 ${
          active && onDismiss ? "pl-3.5 pr-1.5" : "px-3.5"
        }`}
      >
        <span>{label}</span>
        {typeof count === "number" && (
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none ${
              active
                ? "bg-white/20 text-white dark:bg-black/15 dark:text-[#1A1A1A]"
                : "bg-black/[0.06] text-[#6B7280] dark:bg-white/10 dark:text-[#A4A0B2]"
            }`}
          >
            {count}
          </span>
        )}
      </button>
      {active && onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={`Remove ${label} filter`}
          className="pr-2.5 pl-0.5 py-1.5 opacity-80 hover:opacity-100 cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

/**
 * QuickActionPill — Compact "+" pill button for fast creation actions.
 */
interface QuickActionPillProps {
  label: string;
  onClick?: () => void;
  href?: string;
}

export function QuickActionPill({ label, onClick, href }: QuickActionPillProps) {
  const classes =
    "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-white/60 hover:bg-white/88 backdrop-blur-md text-[#2A2730] border border-white/85 shadow-[0_6px_18px_-8px_rgba(145,110,138,0.2),inset_0_1px_0_rgba(255,255,255,0.95)] transition-all hover:-translate-y-0.5 active:scale-[0.98] dark:bg-white/10 dark:hover:bg-white/16 dark:text-white dark:border-white/16 cursor-pointer whitespace-nowrap";

  if (href) {
    return (
      <Link href={href} className={classes}>
        <Plus className="w-3.5 h-3.5" />
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={classes}>
      <Plus className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  );
}

/**
 * ActivityTagCard — Compact muted pastel gradient tag-card
 * (yellow, blue, pink, green, purple) with icon, label, count/detail, and arrow button.
 */
interface ActivityTagCardProps {
  tone: "yellow" | "blue" | "pink" | "green" | "purple";
  icon: React.ReactNode;
  label: string;
  detail: string;
  href: string;
}

const TAG_ICON_BG = {
  yellow: "bg-white/65 text-amber-700 dark:bg-amber-300/18 dark:text-amber-200 border border-white/75 dark:border-amber-200/20",
  blue: "bg-white/65 text-sky-700 dark:bg-sky-300/18 dark:text-sky-200 border border-white/75 dark:border-sky-200/20",
  pink: "bg-white/65 text-pink-700 dark:bg-pink-300/18 dark:text-pink-200 border border-white/75 dark:border-pink-200/20",
  green: "bg-white/65 text-emerald-700 dark:bg-emerald-300/18 dark:text-emerald-200 border border-white/75 dark:border-emerald-200/20",
  purple: "bg-white/65 text-violet-700 dark:bg-violet-300/18 dark:text-violet-200 border border-white/75 dark:border-violet-200/20",
};

export function ActivityTagCard({
  tone,
  icon,
  label,
  detail,
  href,
}: ActivityTagCardProps) {
  return (
    <Link
      href={href}
      className={`tag-card-${tone} rounded-[22px] p-4 flex items-center justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md min-w-[215px] group`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 ${TAG_ICON_BG[tone]}`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#1A1A1A] dark:text-[#F6F4F8] truncate">
            {label}
          </div>
          <div className="text-[11px] text-[#4B5563] dark:text-[#C5C0D4] truncate mt-0.5">
            {detail}
          </div>
        </div>
      </div>

      <span className="h-7 w-7 rounded-full bg-white/75 dark:bg-white/15 flex items-center justify-center text-[#1A1A1A] dark:text-white shrink-0 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform">
        <ArrowUpRight className="w-3.5 h-3.5" />
      </span>
    </Link>
  );
}

/**
 * GlassToggle — Apple-inspired pill switch for Settings toggles.
 */
interface GlassToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}

export function GlassToggle({ checked, onChange, label }: GlassToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-all duration-300 cursor-pointer border focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-300/60 ${
        checked
          ? "liquid-progress-pink border-white/80 dark:border-white/30"
          : "bg-black/[0.09] border-white/60 dark:bg-white/15 dark:border-white/15"
      }`}
    >
      <span
        className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

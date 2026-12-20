"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  CalendarClock,
  FileText,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import {
  HeroGradientCard,
  PageHeader,
  StatCard,
} from "@/components/ui/GlassKit";
import {
  applicationStorage,
  computeApplicationStats,
} from "@/lib/storage/applicationStorage";
import {
  buildSparklineSeries,
  buildWeeklyApplicationBuckets,
  computePipelineMetrics,
  workspaceStorage,
} from "@/lib/storage/workspaceStorage";
import { useClientNow } from "@/components/ui/useClientNow";
import {
  getStoredExtensionEventLogs,
  pullEventLogsFromExtension,
} from "@/lib/extension/syncClient";
import type {
  ApplicationStatus,
  TrackedJobApplication,
} from "@/types/application";
import type { InterviewEvent } from "@/types/interview";
import type { AutofillEventLog } from "@/types/extension";

const FUNNEL_COLORS: Record<ApplicationStatus, string> = {
  Interested: "from-[#FFF0C4] to-[#FFD996]",
  Preparing: "from-[#FFE2CC] to-[#FFC7A6]",
  Applied: "from-[#D6E8FF] to-[#C8C6FB]",
  Interview: "from-[#FFD6E8] to-[#DFC4FA]",
  Offer: "from-[#C4F2E8] to-[#AEE8C9]",
  Rejected: "from-[#FFD6DE] to-[#F7B4C4]",
};

const DONUT_COLORS: Record<ApplicationStatus, string> = {
  Interested: "#F5D08A",
  Preparing: "#F5B89A",
  Applied: "#B6B9F4",
  Interview: "#F2A8CB",
  Offer: "#8ED9C0",
  Rejected: "#F0A1B5",
};

const FUNNEL_STAGES: ApplicationStatus[] = [
  "Interested",
  "Preparing",
  "Applied",
  "Interview",
  "Offer",
  "Rejected",
];

export default function AnalyticsPage() {
  const [applications, setApplications] = useState<TrackedJobApplication[]>([]);
  const [interviews, setInterviews] = useState<InterviewEvent[]>([]);
  const [extensionEvents, setExtensionEvents] = useState<AutofillEventLog[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      applicationStorage.listApplications().catch(() => []),
      workspaceStorage.listInterviews().catch(() => []),
      pullEventLogsFromExtension().catch(() => null),
    ]).then(([apps, ints]) => {
      if (!active) return;
      setApplications(apps);
      setInterviews(ints);
      setExtensionEvents(getStoredExtensionEventLogs());
    });
    return () => {
      active = false;
    };
  }, []);

  const clientNow = useClientNow();
  const emptySpark = {
    previousWeek: [0, 0, 0, 0, 0, 0, 0],
    thisWeek: [0, 0, 0, 0, 0, 0, 0],
    thisWeekTotal: 0,
    previousWeekTotal: 0,
    deltaPercent: 0,
    direction: "flat" as const,
  };
  const stats = useMemo(
    () => computeApplicationStats(applications),
    [applications]
  );
  const metrics = useMemo(
    () =>
      clientNow
        ? computePipelineMetrics(applications, clientNow)
        : {
            total: applications.length,
            active: 0,
            confirmed: stats.confirmedSubmissions,
            interviews: stats.byStatus.Interview,
            offers: stats.byStatus.Offer,
            rejected: stats.byStatus.Rejected,
            responseRate: 0,
            interviewRate: 0,
            offerRate: 0,
            followUpsDue: [],
          },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applications, clientNow]
  );
  const weekly = useMemo(
    () => (clientNow ? buildWeeklyApplicationBuckets(applications, 8, clientNow) : []),
    [applications, clientNow]
  );

  const appSpark = useMemo(
    () =>
      clientNow
        ? buildSparklineSeries(applications.map((a) => a.applicationDate || a.createdAt), clientNow)
        : emptySpark,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applications, clientNow]
  );
  const confirmedSpark = useMemo(
    () =>
      clientNow
        ? buildSparklineSeries(
            applications
              .filter((a) => a.submittedConfirmed)
              .map((a) => a.submittedConfirmedAt || a.updatedAt),
            clientNow
          )
        : emptySpark,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applications, clientNow]
  );
  const intSpark = useMemo(
    () => (clientNow ? buildSparklineSeries(interviews.map((i) => i.date), clientNow) : emptySpark),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [interviews, clientNow]
  );

  const maxWeekCount = Math.max(...weekly.map((w) => w.count), 1);
  const avgWeeklyPace = weekly.length
    ? (weekly.reduce((s, w) => s + w.count, 0) / weekly.length).toFixed(1)
    : "0.0";

  // Donut segments
  const donutSegments = useMemo(() => {
    const total = Math.max(stats.total, 0);
    if (total === 0) return [];
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return FUNNEL_STAGES.filter((s) => stats.byStatus[s] > 0).map((status) => {
      const fraction = stats.byStatus[status] / total;
      const length = fraction * circumference;
      const segment = {
        status,
        count: stats.byStatus[status],
        color: DONUT_COLORS[status],
        dashArray: `${length} ${circumference - length}`,
        dashOffset: -offset,
      };
      offset += length;
      return segment;
    });
  }, [stats]);

  // Resume usage breakdown
  const resumeBreakdown = useMemo(() => {
    const counts = new Map<string, { total: number; positive: number }>();
    for (const app of applications) {
      const name = app.resumeUsed.trim() || "Unspecified";
      const entry = counts.get(name) ?? { total: 0, positive: 0 };
      entry.total++;
      if (app.status === "Interview" || app.status === "Offer") {
        entry.positive++;
      }
      counts.set(name, entry);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 5);
  }, [applications]);

  // Extension host breakdown
  const hostBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of extensionEvents) {
      const host = ev.tabHost.replace(/^www\./, "");
      counts.set(host, (counts.get(host) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [extensionEvents]);

  return (
    <div className="space-y-6 soft-fade-in">
      <PageHeader
        title="Analytics"
        subtitle={
          applications.length === 0
            ? "Track applications and interviews to unlock live response rates and weekly momentum."
            : `Your ${metrics.responseRate}% response rate is based on ${metrics.total} locally tracked applications.`
        }
      />

      {/* 3 Hero Accent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <HeroGradientCard
          variant="pink"
          label="Response Rate"
          value={`${metrics.responseRate}%`}
          supporting={`${metrics.interviews + metrics.offers} reached interview or offer`}
          icon={<TrendingUp className="w-5 h-5" />}
          microBars={weekly.map((w) => w.count)}
        />
        <HeroGradientCard
          variant="teal"
          label="Interview Conversion"
          value={`${metrics.interviewRate}%`}
          supporting={`${interviews.length} total rounds logged`}
          icon={<CalendarClock className="w-5 h-5" />}
          microBars={intSpark.thisWeek}
        />
        <HeroGradientCard
          variant="amber"
          label="Active Pipeline"
          value={metrics.active}
          supporting={`${metrics.offers} offers · ${metrics.rejected} rejected`}
          icon={<Briefcase className="w-5 h-5" />}
          microBars={appSpark.thisWeek}
        />
      </div>

      {/* Stat Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Applications"
          value={metrics.total}
          deltaLabel={appSpark.deltaPercent > 0 ? `${appSpark.deltaPercent}%` : "steady"}
          direction={appSpark.direction}
          previousWeek={appSpark.previousWeek}
          thisWeek={appSpark.thisWeek}
          accent="pink"
          sublabel={`${appSpark.thisWeekTotal} this week`}
        />
        <StatCard
          label="Confirmed Submissions"
          value={metrics.confirmed}
          deltaLabel={
            confirmedSpark.deltaPercent > 0 ? `${confirmedSpark.deltaPercent}%` : "steady"
          }
          direction={confirmedSpark.direction}
          previousWeek={confirmedSpark.previousWeek}
          thisWeek={confirmedSpark.thisWeek}
          accent="emerald"
          sublabel="Manually confirmed"
        />
        <StatCard
          label="Avg Weekly Pace"
          value={avgWeeklyPace}
          deltaLabel="8 wk avg"
          direction={Number(avgWeeklyPace) > 0 ? "up" : "flat"}
          previousWeek={appSpark.previousWeek}
          thisWeek={appSpark.thisWeek}
          accent="amber"
          sublabel="Applications per week"
        />
        <StatCard
          label="Follow-ups Pending"
          value={metrics.followUpsDue.length}
          deltaLabel={metrics.followUpsDue.length > 0 ? "action" : "clear"}
          direction={metrics.followUpsDue.length > 0 ? "down" : "flat"}
          previousWeek={[0, 0, 0, 0, 0, 0, 0]}
          thisWeek={[0, 0, 0, 0, 0, 0, metrics.followUpsDue.length]}
          accent="violet"
          sublabel="Applied 7+ days ago"
        />
      </div>

      {/* Charts Row: Weekly Activity + Donut Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Weekly Application Activity</CardTitle>
            <CardDescription>
              Applications logged over the past 8 weeks
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-56 flex items-end justify-between gap-2 sm:gap-4 pt-4">
              {weekly.map((bucket, idx) => {
                const heightPct =
                  bucket.count > 0
                    ? Math.max(12, Math.round((bucket.count / maxWeekCount) * 100))
                    : 6;
                const isLatest = idx === weekly.length - 1;
                return (
                  <div
                    key={bucket.weekStart}
                    className="flex-1 flex flex-col items-center justify-end gap-2 h-full group"
                  >
                    <span className="text-[11px] font-bold text-[#6B7280] dark:text-[#A4A0B2] opacity-80 group-hover:opacity-100">
                      {bucket.count}
                    </span>
                    <div className="w-full max-w-[44px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-[14px] rounded-b-lg transition-all duration-300 border border-white/60 dark:border-white/10 ${
                          bucket.count === 0
                            ? "bg-white/35 dark:bg-white/[0.06]"
                            : isLatest
                              ? "liquid-progress-pink shadow-[0_10px_24px_-8px_rgba(218,148,192,0.42)]"
                              : "bg-gradient-to-t from-[#FFE6C6]/90 via-[#FFD0DC]/85 to-[#DFC8FA]/85 group-hover:opacity-95"
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-[#6B7280] dark:text-[#A4A0B2] whitespace-nowrap">
                      {bucket.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status Breakdown</CardTitle>
            <CardDescription>Distribution across stages</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-5">
            <div className="relative h-36 w-36">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r="56"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.08"
                  strokeWidth="18"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.status}
                    cx="70"
                    cy="70"
                    r="56"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    strokeLinecap="round"
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-extrabold tracking-tight text-[#1A1A1A] dark:text-white">
                  {stats.total}
                </span>
                <span className="text-[10px] font-semibold text-[#6B7280] dark:text-[#A4A0B2]">
                  Total
                </span>
              </div>
            </div>

            <div className="w-full grid grid-cols-2 gap-2">
              {FUNNEL_STAGES.map((status) => (
                <div
                  key={status}
                  className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.05]"
                >
                  <span className="inline-flex items-center gap-1.5 truncate text-[#4B5563] dark:text-[#C5C0D4]">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: DONUT_COLORS[status] }}
                    />
                    <span className="truncate">{status}</span>
                  </span>
                  <span className="font-bold text-[#1A1A1A] dark:text-white">
                    {stats.byStatus[status]}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Funnel + Resume Performance + Extension Portals */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Pipeline Funnel</CardTitle>
            <CardDescription>Volume at every stage</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {FUNNEL_STAGES.map((status) => {
              const count = stats.byStatus[status];
              const pct =
                stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
              return (
                <div key={status} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1A1A1A] dark:text-white">
                      {status}
                    </span>
                    <span className="text-[#6B7280] dark:text-[#A4A0B2] font-medium">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-black/[0.06] dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${FUNNEL_COLORS[status]} transition-all duration-500`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#6B7280]" />
              Resume Performance
            </CardTitle>
            <CardDescription>Interviews &amp; offers by resume file</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {resumeBreakdown.length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                Tag which resume you used on each application to compare response rates.
              </p>
            ) : (
              resumeBreakdown.map(([name, info]) => {
                const rate =
                  info.total > 0
                    ? Math.round((info.positive / info.total) * 100)
                    : 0;
                return (
                  <div
                    key={name}
                    className="p-3.5 rounded-2xl bg-white/60 dark:bg-white/[0.05] border border-black/[0.05] dark:border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1A1A1A] dark:text-white truncate">
                        {name}
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2]">
                        {info.total} app{info.total === 1 ? "" : "s"} · {info.positive} positive
                      </p>
                    </div>
                    <Badge variant={rate > 0 ? "success" : "outline"}>{rate}%</Badge>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#A855F7]" />
              Extension Portal Activity
            </CardTitle>
            <CardDescription>Most frequent autofill domains</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {hostBreakdown.length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                No extension events synced yet. Pull logs from Settings to view domain stats.
              </p>
            ) : (
              hostBreakdown.map(([host, count]) => (
                <div
                  key={host}
                  className="p-3.5 rounded-2xl bg-white/60 dark:bg-white/[0.05] border border-black/[0.05] dark:border-white/10 flex items-center justify-between gap-3"
                >
                  <span className="text-xs font-bold text-[#1A1A1A] dark:text-white truncate">
                    {host}
                  </span>
                  <Badge variant="info">
                    {count} run{count === 1 ? "" : "s"}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

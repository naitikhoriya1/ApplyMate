"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Pencil,
  Trash2,
  Video,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  FilterPill,
  PageHeader,
  QuickActionPill,
  StatCard,
} from "@/components/ui/GlassKit";
import { InterviewFormModal } from "@/components/interviews/InterviewFormModal";
import { applicationStorage } from "@/lib/storage/applicationStorage";
import {
  buildSparklineSeries,
  toIsoDate,
  workspaceStorage,
  type NewInterviewInput,
} from "@/lib/storage/workspaceStorage";
import { useClientNow } from "@/components/ui/useClientNow";
import {
  INTERVIEW_STATUSES,
  type InterviewEvent,
  type InterviewStatus,
} from "@/types/interview";
import type { TrackedJobApplication } from "@/types/application";
import { toSafeHttpUrl } from "@/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const TYPE_DOT: Record<string, string> = {
  "Phone Screen": "bg-amber-400",
  Technical: "bg-pink-500",
  "System Design": "bg-violet-500",
  "Hiring Manager": "bg-sky-400",
  "Final Round": "bg-emerald-500",
  "HR / Culture": "bg-orange-400",
};

function InterviewsContent() {
  const searchParams = useSearchParams();
  const routerView = searchParams.get("view") === "list" ? "list" : "calendar";

  const [interviews, setInterviews] = useState<InterviewEvent[]>([]);
  const [applications, setApplications] = useState<TrackedJobApplication[]>([]);
  const [viewOverride, setViewOverride] = useState<"calendar" | "list" | null>(null);
  const view = viewOverride ?? routerView;
  const setView = (next: "calendar" | "list") => setViewOverride(next);
  const [statusFilter, setStatusFilter] = useState<InterviewStatus | "All">("All");

  const clientNow = useClientNow();
  const todayIso = clientNow ? toIsoDate(clientNow) : "";
  const [monthYearOverride, setMonthYearOverride] = useState<number | null>(null);
  const [monthIdxOverride, setMonthIdxOverride] = useState<number | null>(null);
  const [selectedDateOverride, setSelectedDateOverride] = useState<string | null>(null);
  const monthYear = monthYearOverride ?? clientNow?.getFullYear() ?? 2026;
  const monthIdx = monthIdxOverride ?? clientNow?.getMonth() ?? 0;
  const selectedDate = selectedDateOverride ?? (todayIso || "2026-01-01");
  const setMonthYear = setMonthYearOverride;
  const setMonthIdx = setMonthIdxOverride;
  const setSelectedDate = setSelectedDateOverride;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InterviewEvent | null>(null);

  const reload = async () => {
    const [ints, apps] = await Promise.all([
      workspaceStorage.listInterviews(),
      applicationStorage.listApplications(),
    ]);
    setInterviews(ints);
    setApplications(apps);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      workspaceStorage.listInterviews().catch(() => []),
      applicationStorage.listApplications().catch(() => []),
    ]).then(([ints, apps]) => {
      if (!active) return;
      setInterviews(ints);
      setApplications(apps);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (data: NewInterviewInput) => {
    if (editing) {
      await workspaceStorage.updateInterview(editing.id, data);
    } else {
      await workspaceStorage.addInterview(data);
    }
    await reload();
  };

  const handleToggleComplete = async (ev: InterviewEvent) => {
    await workspaceStorage.updateInterview(ev.id, {
      status: ev.status === "Completed" ? "Scheduled" : "Completed",
    });
    await reload();
  };

  const handleDelete = async (id: string) => {
    await workspaceStorage.deleteInterview(id);
    await reload();
  };

  const filtered = useMemo(
    () =>
      interviews.filter(
        (ev) => statusFilter === "All" || ev.status === statusFilter
      ),
    [interviews, statusFilter]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, InterviewEvent[]>();
    for (const ev of filtered) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [filtered]);

  const daysInMonth = new Date(monthYear, monthIdx + 1, 0).getDate();
  const firstDayOffset = (new Date(monthYear, monthIdx, 1).getDay() + 6) % 7;
  const monthLabel = new Date(monthYear, monthIdx, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const shiftMonth = (delta: number) => {
    const d = new Date(monthYear, monthIdx + delta, 1);
    setMonthYear(d.getFullYear());
    setMonthIdx(d.getMonth());
  };

  const scheduledCount = interviews.filter((i) => i.status === "Scheduled").length;
  const completedCount = interviews.filter((i) => i.status === "Completed").length;
  const upcomingWeekCount = useMemo(() => {
    if (!clientNow) return 0;
    const weekLater = new Date(clientNow);
    weekLater.setDate(weekLater.getDate() + 7);
    const limit = toIsoDate(weekLater);
    return interviews.filter(
      (i) => i.status === "Scheduled" && i.date >= todayIso && i.date <= limit
    ).length;
  }, [interviews, clientNow, todayIso]);

  const emptySpark = {
    previousWeek: [0, 0, 0, 0, 0, 0, 0],
    thisWeek: [0, 0, 0, 0, 0, 0, 0],
    thisWeekTotal: 0,
    previousWeekTotal: 0,
    deltaPercent: 0,
    direction: "flat" as const,
  };
  const intSpark = useMemo(
    () => (clientNow ? buildSparklineSeries(interviews.map((i) => i.date), clientNow) : emptySpark),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [interviews, clientNow]
  );
  const completedSpark = useMemo(
    () =>
      clientNow
        ? buildSparklineSeries(
            interviews.filter((i) => i.status === "Completed").map((i) => i.date),
            clientNow
          )
        : emptySpark,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [interviews, clientNow]
  );

  const selectedDayEvents = eventsByDate.get(selectedDate) ?? [];

  const renderInterviewCard = (ev: InterviewEvent) => {
    const joinUrl = toSafeHttpUrl(ev.meetingLink);
    return (
      <div
        key={ev.id}
        className="p-4 rounded-[22px] bg-white/65 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/10 space-y-3 hover:bg-white/85 dark:hover:bg-white/[0.08] transition-colors"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  TYPE_DOT[ev.type] ?? "bg-pink-500"
                }`}
              />
              <span className="font-bold text-sm text-[#1A1A1A] dark:text-white truncate">
                {ev.companyName}
              </span>
              <Badge
                variant={
                  ev.status === "Completed"
                    ? "success"
                    : ev.status === "Cancelled"
                      ? "danger"
                      : "info"
                }
              >
                {ev.type}
              </Badge>
            </div>
            <p className="text-xs font-medium text-[#6B7280] dark:text-[#A4A0B2]">
              {ev.jobTitle}
            </p>
            <p className="text-[11px] text-[#6B7280] dark:text-[#9892A6] flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {ev.date} · {ev.time} ({ev.durationMinutes}m)
              </span>
              {ev.interviewerName && <span>· {ev.interviewerName}</span>}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleToggleComplete(ev)}
              title={ev.status === "Completed" ? "Mark scheduled" : "Mark completed"}
              className="glass-icon-btn h-8 w-8 rounded-full flex items-center justify-center text-emerald-600 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(ev);
                setModalOpen(true);
              }}
              title="Edit interview"
              className="glass-icon-btn h-8 w-8 rounded-full flex items-center justify-center text-[#4B5563] dark:text-[#C5C0D4] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleDelete(ev.id)}
              title="Delete interview"
              className="glass-icon-btn h-8 w-8 rounded-full flex items-center justify-center text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {ev.notes && (
          <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] leading-relaxed">
            {ev.notes}
          </p>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          {joinUrl && (
            <a
              href={joinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 hover:opacity-85"
            >
              <Video className="w-3.5 h-3.5" />
              Join call
            </a>
          )}
          {ev.applicationId && (
            <Link
              href={`/applications/detail?id=${encodeURIComponent(ev.applicationId)}`}
              className="text-xs font-semibold text-[#A33672] dark:text-[#F9A8D4] hover:underline"
            >
              Open application →
            </Link>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 soft-fade-in">
      <PageHeader
        title="Interviews"
        subtitle={
          upcomingWeekCount > 0
            ? `${upcomingWeekCount} interview${upcomingWeekCount === 1 ? "" : "s"} coming up in the next 7 days.`
            : "Organize every screen, panel, and final round on a calm monthly calendar."
        }
        actions={
          <>
            <div className="inline-flex items-center p-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/10">
              <button
                type="button"
                onClick={() => setView("calendar")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  view === "calendar"
                    ? "bg-white dark:bg-[#1A1A1A] text-[#1A1A1A] dark:text-white shadow-sm"
                    : "text-[#6B7280] dark:text-[#A4A0B2]"
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5" />
                Calendar
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  view === "list"
                    ? "bg-white dark:bg-[#1A1A1A] text-[#1A1A1A] dark:text-white shadow-sm"
                    : "text-[#6B7280] dark:text-[#A4A0B2]"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
            </div>
            <QuickActionPill
              label="Log interview"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            />
          </>
        }
      />

      {/* Stats Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Scheduled Rounds"
          value={scheduledCount}
          deltaLabel={upcomingWeekCount > 0 ? `${upcomingWeekCount} soon` : "clear"}
          direction={upcomingWeekCount > 0 ? "up" : "flat"}
          previousWeek={intSpark.previousWeek}
          thisWeek={intSpark.thisWeek}
          accent="emerald"
          sublabel="Upcoming interviews"
        />
        <StatCard
          label="Completed"
          value={completedCount}
          deltaLabel={
            completedSpark.deltaPercent > 0 ? `${completedSpark.deltaPercent}%` : "steady"
          }
          direction={completedSpark.direction}
          previousWeek={completedSpark.previousWeek}
          thisWeek={completedSpark.thisWeek}
          accent="violet"
          sublabel="Rounds finished"
        />
        <StatCard
          label="Next 7 Days"
          value={upcomingWeekCount}
          deltaLabel="this week"
          direction={upcomingWeekCount > 0 ? "up" : "flat"}
          previousWeek={intSpark.previousWeek}
          thisWeek={intSpark.thisWeek}
          accent="amber"
          sublabel="Prepare notes ahead of time"
        />
      </div>

      {/* Status Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <FilterPill
          label="All"
          count={interviews.length}
          active={statusFilter === "All"}
          onClick={() => setStatusFilter("All")}
        />
        {INTERVIEW_STATUSES.map((s) => (
          <FilterPill
            key={s}
            label={s}
            count={interviews.filter((i) => i.status === s).length}
            active={statusFilter === s}
            onClick={() => setStatusFilter(s)}
            onDismiss={() => setStatusFilter("All")}
          />
        ))}
      </div>

      {view === "calendar" ? (
        <div key={`cal-${statusFilter}`} className="grid grid-cols-1 lg:grid-cols-3 gap-5 tab-liquid-enter">
          {/* Month Calendar Grid */}
          <Card className="lg:col-span-2 p-5 sm:p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-extrabold tracking-[-0.02em] text-[#1A1A1A] dark:text-white">
                {monthLabel}
              </h2>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (!clientNow) return;
                    setMonthYear(clientNow.getFullYear());
                    setMonthIdx(clientNow.getMonth());
                    setSelectedDate(toIsoDate(clientNow));
                  }}
                >
                  Today
                </Button>
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className="glass-icon-btn h-8 w-8 rounded-full flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className="glass-icon-btn h-8 w-8 rounded-full flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#A4A0B2] mb-2">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {Array.from({ length: firstDayOffset }).map((_, i) => (
                <div key={`pad-${i}`} className="aspect-square" />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const mm = String(monthIdx + 1).padStart(2, "0");
                const dd = String(day).padStart(2, "0");
                const iso = `${monthYear}-${mm}-${dd}`;
                const dayEvents = eventsByDate.get(iso) ?? [];
                const isToday = iso === todayIso;
                const isSelected = iso === selectedDate;

                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDate(iso)}
                    className={`aspect-square rounded-2xl p-1.5 flex flex-col items-center justify-between transition-all cursor-pointer border ${
                      isSelected
                        ? "bg-[#1A1A1A] text-white border-[#1A1A1A] dark:bg-white dark:text-[#1A1A1A] shadow-md"
                        : isToday
                          ? "bg-gradient-to-br from-[#FFE5EC] to-[#EFE2FF] text-[#1A1A1A] border-pink-400/40 dark:from-[#FF6FA3]/25 dark:to-[#A855F7]/25 dark:text-white"
                          : "bg-white/55 hover:bg-white/90 text-[#1A1A1A] border-black/[0.04] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] dark:text-[#E5E2EE] dark:border-white/[0.06]"
                    }`}
                  >
                    <span className="text-xs font-bold leading-none mt-1">
                      {day}
                    </span>
                    <div className="flex items-center gap-0.5 flex-wrap justify-center mb-0.5">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <span
                          key={ev.id}
                          className={`h-1.5 w-1.5 rounded-full ${
                            TYPE_DOT[ev.type] ?? "bg-pink-500"
                          }`}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Selected Day Schedule */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <div>
                <CardTitle className="text-base">{selectedDate}</CardTitle>
                <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] mt-0.5">
                  {selectedDayEvents.length} scheduled
                </p>
              </div>
              <QuickActionPill
                label="Add"
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
              />
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {selectedDayEvents.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <CalendarIcon className="w-6 h-6 text-[#9CA3AF] mx-auto" />
                  <p className="text-xs font-semibold text-[#1A1A1A] dark:text-white">
                    No interviews on this day
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2]">
                    Tap &ldquo;+ Add&rdquo; to log a round on {selectedDate}.
                  </p>
                </div>
              ) : (
                selectedDayEvents.map(renderInterviewCard)
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card key={`list-${statusFilter}`} className="p-5 sm:p-6 tab-liquid-enter">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <CalendarIcon className="w-7 h-7 text-[#9CA3AF] mx-auto" />
              <p className="text-sm font-bold text-[#1A1A1A] dark:text-white">
                No interviews logged yet
              </p>
              <Button
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
              >
                + Log interview
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map(renderInterviewCard)}
            </div>
          )}
        </Card>
      )}

      {modalOpen && (
        <InterviewFormModal
          initial={editing}
          applications={applications}
          defaultDate={selectedDate}
          onSave={handleSave}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

export default function InterviewsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-sm text-[#6B7280]">
          Loading interviews...
        </div>
      }
    >
      <InterviewsContent />
    </Suspense>
  );
}

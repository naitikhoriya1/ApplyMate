"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  FileUp,
  Gift,
  MessageSquareHeart,
  PenTool,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import {
  ActivityTagCard,
  HeroGradientCard,
  PageHeader,
  QuickActionPill,
  StatCard,
} from "@/components/ui/GlassKit";
import { ApplicationFormModal } from "@/components/applications/ApplicationFormModal";
import { InterviewFormModal } from "@/components/interviews/InterviewFormModal";
import { ContactFormModal } from "@/components/contacts/ContactFormModal";
import { useClientNow } from "@/components/ui/useClientNow";
import {
  useProfile,
  useSetupCompleted,
  computeCompletion,
} from "@/lib/storage/profileStorage";
import { resumeStorage, formatFileSize } from "@/lib/storage/resumeStorage";
import {
  applicationStorage,
  type NewApplicationInput,
} from "@/lib/storage/applicationStorage";
import {
  workspaceStorage,
  buildSparklineSeries,
  buildWeeklyApplicationBuckets,
  computePipelineMetrics,
  type NewContactInput,
  type NewInterviewInput,
} from "@/lib/storage/workspaceStorage";
import type { StoredResumeMetadata } from "@/types/resume";
import type {
  ApplicationActivityItem,
  ApplicationStatus,
  TrackedJobApplication,
} from "@/types/application";
import type { InterviewEvent } from "@/types/interview";
import {
  getStoredExtensionEventLogs,
  pullEventLogsFromExtension,
} from "@/lib/extension/syncClient";
import type { AutofillEventLog } from "@/types/extension";

const STATUS_BADGE: Record<
  ApplicationStatus,
  "default" | "info" | "success" | "warning" | "outline" | "danger"
> = {
  Interested: "outline",
  Preparing: "warning",
  Applied: "info",
  Interview: "info",
  Offer: "success",
  Rejected: "danger",
};

const MONOGRAM_GRADIENTS = [
  "hero-card-amber",
  "hero-card-pink",
  "hero-card-teal",
  "tag-card-blue text-[#1E3A5F] dark:text-sky-100",
  "tag-card-purple text-[#422768] dark:text-violet-100",
];

function getMonogramClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return MONOGRAM_GRADIENTS[Math.abs(hash) % MONOGRAM_GRADIENTS.length];
}

export default function DashboardPage() {
  const [profile] = useProfile();
  const [setupCompleted] = useSetupCompleted();
  const [resumes, setResumes] = useState<StoredResumeMetadata[]>([]);
  const [applications, setApplications] = useState<TrackedJobApplication[]>([]);
  const [interviews, setInterviews] = useState<InterviewEvent[]>([]);
  const [activity, setActivity] = useState<ApplicationActivityItem[]>([]);
  const [extensionEvents, setExtensionEvents] = useState<AutofillEventLog[]>([]);

  const [appModalOpen, setAppModalOpen] = useState(false);
  const [interviewModalOpen, setInterviewModalOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const clientNow = useClientNow();

  const reloadData = async () => {
    const [resList, appList, intList, actList] = await Promise.all([
      resumeStorage.listResumes().catch(() => []),
      applicationStorage.listApplications().catch(() => []),
      workspaceStorage.listInterviews().catch(() => []),
      applicationStorage.getRecentActivity(8).catch(() => []),
    ]);
    setResumes(resList);
    setApplications(appList);
    setInterviews(intList);
    setActivity(actList);
    setExtensionEvents(getStoredExtensionEventLogs());
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      resumeStorage.listResumes().catch(() => []),
      applicationStorage.listApplications().catch(() => []),
      workspaceStorage.listInterviews().catch(() => []),
      applicationStorage.getRecentActivity(8).catch(() => []),
      pullEventLogsFromExtension().catch(() => null),
    ]).then(([resList, appList, intList, actList]) => {
      if (!active) return;
      setResumes(resList);
      setApplications(appList);
      setInterviews(intList);
      setActivity(actList);
      setExtensionEvents(getStoredExtensionEventLogs());
    });
    return () => {
      active = false;
    };
  }, []);

  const completion = computeCompletion(profile);
  const activeResume = resumes.find((r) => r.isDefault) ?? resumes[0] ?? null;
  const metrics = useMemo(
    () =>
      clientNow
        ? computePipelineMetrics(applications, clientNow)
        : {
            total: applications.length,
            active: applications.filter((a) => a.status !== "Rejected" && a.status !== "Offer").length,
            confirmed: applications.filter((a) => a.submittedConfirmed).length,
            interviews: applications.filter((a) => a.status === "Interview").length,
            offers: applications.filter((a) => a.status === "Offer").length,
            rejected: applications.filter((a) => a.status === "Rejected").length,
            responseRate: 0,
            interviewRate: 0,
            offerRate: 0,
            followUpsDue: [],
          },
    [applications, clientNow]
  );

  const weeklyBuckets = useMemo(
    () => (clientNow ? buildWeeklyApplicationBuckets(applications, 7, clientNow) : []),
    [applications, clientNow]
  );

  const emptySpark = {
    previousWeek: [0, 0, 0, 0, 0, 0, 0],
    thisWeek: [0, 0, 0, 0, 0, 0, 0],
    thisWeekTotal: 0,
    previousWeekTotal: 0,
    deltaPercent: 0,
    direction: "flat" as const,
  };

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
              .map((a) => a.submittedConfirmedAt || a.applicationDate || a.updatedAt),
            clientNow
          )
        : emptySpark,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applications, clientNow]
  );
  const interviewSpark = useMemo(
    () =>
      clientNow
        ? buildSparklineSeries(interviews.map((i) => i.date || i.createdAt), clientNow)
        : emptySpark,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [interviews, clientNow]
  );
  const offerSpark = useMemo(
    () =>
      clientNow
        ? buildSparklineSeries(
            applications.filter((a) => a.status === "Offer").map((a) => a.updatedAt),
            clientNow
          )
        : emptySpark,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applications, clientNow]
  );

  const todayIso = clientNow ? clientNow.toISOString().slice(0, 10) : "";
  const upcomingInterviews = todayIso
    ? interviews.filter((i) => i.status === "Scheduled" && i.date >= todayIso)
    : [];

  const firstName = profile.personal.firstName.trim();
  const statusSubtitle = useMemo(() => {
    if (applications.length === 0 && !setupCompleted) {
      return "Start by completing your profile or tracking your first job application.";
    }
    const parts: string[] = [];
    if (metrics.followUpsDue.length > 0) {
      parts.push(
        `${metrics.followUpsDue.length} application${metrics.followUpsDue.length === 1 ? "" : "s"} need follow-up this week`
      );
    }
    if (upcomingInterviews.length > 0) {
      parts.push(
        `${upcomingInterviews.length} upcoming interview${upcomingInterviews.length === 1 ? "" : "s"} scheduled`
      );
    }
    if (parts.length > 0) {
      return firstName ? `${firstName}, ${parts.join(" and ")}.` : `${parts.join(" and ")}.`;
    }
    return applications.length === 0
      ? "Everything is spotless — add your first application to light up your insights."
      : `Tracking ${metrics.active} active role${metrics.active === 1 ? "" : "s"} · ${metrics.confirmed} confirmed submission${metrics.confirmed === 1 ? "" : "s"}.`;
  }, [applications.length, setupCompleted, metrics, upcomingInterviews.length, firstName]);

  const handleAddApp = async (data: NewApplicationInput) => {
    await applicationStorage.addApplication(data);
    await reloadData();
  };

  const handleAddInterview = async (data: NewInterviewInput) => {
    await workspaceStorage.addInterview(data);
    await reloadData();
  };

  const handleAddContact = async (data: NewContactInput) => {
    await workspaceStorage.addContact(data);
    await reloadData();
  };

  return (
    <div className="space-y-7 soft-fade-in">
      {/* Header + Quick Action Pills */}
      <PageHeader
        title="Overview"
        subtitle={statusSubtitle}
        actions={
          <>
            <QuickActionPill label="Add application" onClick={() => setAppModalOpen(true)} />
            <QuickActionPill label="Log interview" onClick={() => setInterviewModalOpen(true)} />
            <QuickActionPill label="Add contact" onClick={() => setContactModalOpen(true)} />
            <QuickActionPill label="Upload resume" href="/resume" />
          </>
        }
      />

      {/* First-Time Initial Setup Banner */}
      {!setupCompleted && (
        <div className="glass-card rounded-[26px] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-pink-400/25 bg-gradient-to-r from-[#FFF0F5]/80 via-white/75 to-[#F3ECFF]/80 dark:from-[#FF6FA3]/12 dark:via-white/[0.04] dark:to-[#A855F7]/12">
          <div className="space-y-1">
            <Badge variant="info">
              <Sparkles className="w-3 h-3" />
              Initial Setup Recommended
            </Badge>
            <h2 className="text-lg font-extrabold tracking-[-0.02em] text-[#1A1A1A] dark:text-[#F6F4F8] pt-1">
              Set up your autofill profile in minutes
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] max-w-xl">
              Fill out details manually step by step, or extract them locally from your PDF resume and review before saving.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link href="/setup?mode=manual">
              <Button size="sm">
                <PenTool className="w-3.5 h-3.5" />
                <span>Setup Manually</span>
              </Button>
            </Link>
            <Link href="/setup?mode=resume">
              <Button size="sm" variant="secondary">
                <FileUp className="w-3.5 h-3.5" />
                <span>From Resume PDF</span>
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* 3 Across Hero Gradient Accent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <HeroGradientCard
          variant="amber"
          label="Active Applications"
          value={metrics.active}
          supporting={`${metrics.total} total · ${metrics.confirmed} confirmed`}
          icon={<Briefcase className="w-5 h-5" />}
          microBars={weeklyBuckets.map((b) => b.count)}
          href="/applications"
        />
        <HeroGradientCard
          variant="pink"
          label="Response Rate"
          value={`${metrics.responseRate}%`}
          supporting={`${metrics.interviews + metrics.offers} positive responses`}
          icon={<TrendingUp className="w-5 h-5" />}
          microBars={appSpark.thisWeek}
          href="/analytics"
        />
        <HeroGradientCard
          variant="teal"
          label="Interviews Scheduled"
          value={upcomingInterviews.length}
          supporting={
            upcomingInterviews[0]
              ? `Next: ${upcomingInterviews[0].companyName} · ${upcomingInterviews[0].date}`
              : `${interviews.length} total rounds logged`
          }
          icon={<CalendarClock className="w-5 h-5" />}
          microBars={interviewSpark.thisWeek}
          href="/interviews"
        />
      </div>

      {/* 4 Across Glass Stat Cards with Dual-Week Sparklines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Tracked"
          value={metrics.total}
          deltaLabel={
            appSpark.deltaPercent > 0 ? `${appSpark.deltaPercent}%` : "steady"
          }
          direction={appSpark.direction}
          previousWeek={appSpark.previousWeek}
          thisWeek={appSpark.thisWeek}
          accent="pink"
          sublabel={`${appSpark.thisWeekTotal} added this week`}
          href="/applications"
        />
        <StatCard
          label="Confirmed Applied"
          value={metrics.confirmed}
          deltaLabel={
            confirmedSpark.deltaPercent > 0
              ? `${confirmedSpark.deltaPercent}%`
              : "steady"
          }
          direction={confirmedSpark.direction}
          previousWeek={confirmedSpark.previousWeek}
          thisWeek={confirmedSpark.thisWeek}
          accent="emerald"
          sublabel="Explicitly confirmed by you"
          href="/applications"
        />
        <StatCard
          label="Offers Received"
          value={metrics.offers}
          deltaLabel={
            metrics.offerRate > 0 ? `${metrics.offerRate}% rate` : "0%"
          }
          direction={metrics.offers > 0 ? "up" : "flat"}
          previousWeek={offerSpark.previousWeek}
          thisWeek={offerSpark.thisWeek}
          accent="amber"
          sublabel={`${metrics.interviews} currently interviewing`}
          href="/analytics"
        />
        <div className="glass-card rounded-[26px] p-5 sm:p-6 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A4A0B2]">
              Profile Strength
            </span>
            <Badge variant={completion >= 80 ? "success" : "info"}>
              {completion}%
            </Badge>
          </div>
          <div className="space-y-3">
            <ProgressBar
              value={completion}
              color={completion >= 80 ? "emerald" : "pink"}
            />
            <div className="flex items-center justify-between text-[11px] text-[#6B7280] dark:text-[#A4A0B2]">
              <span>
                {activeResume
                  ? formatFileSize(activeResume.fileSize)
                  : "No PDF yet"}
              </span>
              <Link
                href={setupCompleted ? "/profile" : "/setup"}
                className="font-bold text-[#1A1A1A] dark:text-white inline-flex items-center gap-1 hover:underline"
              >
                {setupCompleted ? "Edit" : "Setup"}
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Pastel Gradient Activity Tag-Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#1A1A1A] dark:text-[#F6F4F8] tracking-[-0.01em]">
            Activity Snapshot
          </h2>
          <Link
            href="/analytics"
            className="text-xs font-semibold text-[#6B7280] hover:text-[#1A1A1A] dark:text-[#A4A0B2] dark:hover:text-white inline-flex items-center gap-1 transition-colors"
          >
            <span>Open insights</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 overflow-x-auto no-scrollbar">
          <ActivityTagCard
            tone="green"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Application submitted"
            detail={`${metrics.confirmed} confirmed`}
            href="/applications"
          />
          <ActivityTagCard
            tone="blue"
            icon={<CalendarClock className="w-4 h-4" />}
            label="Interview scheduled"
            detail={`${upcomingInterviews.length} upcoming`}
            href="/interviews"
          />
          <ActivityTagCard
            tone="yellow"
            icon={<Clock className="w-4 h-4" />}
            label="Follow-up due"
            detail={`${metrics.followUpsDue.length} pending`}
            href="/applications"
          />
          <ActivityTagCard
            tone="pink"
            icon={<Gift className="w-4 h-4" />}
            label="Offer received"
            detail={`${metrics.offers} offer${metrics.offers === 1 ? "" : "s"}`}
            href="/analytics"
          />
          <ActivityTagCard
            tone="purple"
            icon={<Sparkles className="w-4 h-4" />}
            label="Extension autofill"
            detail={`${extensionEvents.length} event${extensionEvents.length === 1 ? "" : "s"}`}
            href="/settings"
          />
        </div>
      </section>

      {/* Bottom Two-Column Section: Recent Applications + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Applications</CardTitle>
              <CardDescription>
                Click any role to open full details, interviews, and notes
              </CardDescription>
            </div>
            <Link href="/applications">
              <Button variant="outline" size="sm">
                <span>View all ({applications.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {applications.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] mx-auto flex items-center justify-center text-[#6B7280]">
                  <Briefcase className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-[#1A1A1A] dark:text-white">
                  No applications tracked yet
                </p>
                <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] max-w-sm mx-auto">
                  Log your first role to start tracking pipeline conversion, follow-ups, and interviews.
                </p>
                <Button size="sm" onClick={() => setAppModalOpen(true)}>
                  + Add application
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
                {applications.slice(0, 5).map((app) => (
                  <Link
                    key={app.id}
                    href={`/applications/detail?id=${encodeURIComponent(app.id)}`}
                    className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-white/55 dark:hover:bg-white/[0.04] transition-colors group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`h-11 w-11 rounded-2xl ${getMonogramClass(
                          app.companyName
                        )} flex items-center justify-center font-extrabold text-xs shrink-0`}
                      >
                        {app.companyName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#1A1A1A] dark:text-[#F6F4F8] truncate group-hover:underline">
                          {app.jobTitle}
                        </div>
                        <div className="text-xs text-[#6B7280] dark:text-[#A4A0B2] truncate mt-0.5 flex items-center gap-2">
                          <span>{app.companyName}</span>
                          {app.applicationDate && <span>· {app.applicationDate}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {app.submittedConfirmed && (
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-500 hidden sm:block"
                          aria-label="Submission confirmed"
                        />
                      )}
                      <Badge variant={STATUS_BADGE[app.status]}>{app.status}</Badge>
                      <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF] group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle>Active Resume</CardTitle>
              <CardDescription>Stored privately in IndexedDB</CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/60 dark:bg-white/[0.05] border border-black/[0.05] dark:border-white/[0.08]">
                <div className="h-10 w-10 rounded-2xl hero-card-amber flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#1A1A1A] dark:text-white truncate">
                    {activeResume ? activeResume.fileName : "No PDF uploaded"}
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2] mt-0.5">
                    {activeResume
                      ? formatFileSize(activeResume.fileSize)
                      : "Upload one in Resume Manager"}
                  </p>
                </div>
              </div>
              <Link
                href="/resume"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#1A1A1A] dark:text-white hover:underline"
              >
                <span>Manage resumes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Tracker &amp; autofill updates</CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-3.5">
              {activity.length === 0 && extensionEvents.length === 0 ? (
                <div className="py-3 text-center space-y-1">
                  <MessageSquareHeart className="w-5 h-5 text-[#9CA3AF] mx-auto" />
                  <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                    No recent activity yet.
                  </p>
                </div>
              ) : (
                <>
                  {activity.slice(0, 4).map((act) => (
                    <div key={act.id} className="flex gap-3">
                      <div className="mt-0.5 h-7 w-7 rounded-xl bg-gradient-to-br from-[#FFE5EC] to-[#EFE2FF] dark:from-[#FF6FA3]/25 dark:to-[#A855F7]/25 flex items-center justify-center shrink-0 text-[#A33672] dark:text-[#F9A8D4]">
                        {act.action === "submission_confirmed" ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1A1A1A] dark:text-[#F6F4F8] leading-snug">
                          {act.detail}
                        </p>
                        <p className="text-[11px] text-[#6B7280] dark:text-[#9892A6] mt-0.5">
                          {new Date(act.timestamp).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                  {extensionEvents.slice(0, 2).map((ev) => (
                    <div key={ev.id} className="flex gap-3">
                      <div className="mt-0.5 h-7 w-7 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0 text-emerald-700 dark:text-emerald-300">
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1A1A1A] dark:text-[#F6F4F8] truncate">
                          {ev.tabHost}: {ev.message || `${ev.fieldsFilledCount} filled`}
                        </p>
                        <p className="text-[11px] text-[#6B7280] dark:text-[#9892A6] mt-0.5">
                          {new Date(ev.timestamp).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {appModalOpen && (
        <ApplicationFormModal
          onSave={handleAddApp}
          onClose={() => setAppModalOpen(false)}
        />
      )}
      {interviewModalOpen && (
        <InterviewFormModal
          applications={applications}
          onSave={handleAddInterview}
          onClose={() => setInterviewModalOpen(false)}
        />
      )}
      {contactModalOpen && (
        <ContactFormModal
          applications={applications}
          onSave={handleAddContact}
          onClose={() => setContactModalOpen(false)}
        />
      )}
    </div>
  );
}

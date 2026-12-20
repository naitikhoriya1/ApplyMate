"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  Calendar,
  FileText,
  ExternalLink,
  CheckCircle2,
  Pencil,
  Trash2,
  Clock,
  ArrowRight,
  Sparkles,
  Briefcase,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  FilterPill,
  PageHeader,
  QuickActionPill,
  StatCard,
} from "@/components/ui/GlassKit";
import {
  APPLICATION_STATUSES,
  type ApplicationActivityItem,
  type ApplicationStatus,
  type TrackedJobApplication,
} from "@/types/application";
import {
  applicationStorage,
  computeApplicationStats,
  filterApplications,
  type NewApplicationInput,
} from "@/lib/storage/applicationStorage";
import {
  buildSparklineSeries,
  computePipelineMetrics,
} from "@/lib/storage/workspaceStorage";
import { useClientNow } from "@/components/ui/useClientNow";
import { ApplicationFormModal } from "@/components/applications/ApplicationFormModal";
import { toSafeHttpUrl } from "@/utils";
import {
  getStoredExtensionEventLogs,
  pullEventLogsFromExtension,
} from "@/lib/extension/syncClient";
import type { AutofillEventLog } from "@/types/extension";

const STATUS_BADGE_VARIANT: Record<
  ApplicationStatus,
  "default" | "info" | "success" | "warning" | "outline" | "danger"
> = {
  Interested: "outline",
  Preparing: "warning",
  Applied: "info",
  Interview: "info",
  Rejected: "danger",
  Offer: "success",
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

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<TrackedJobApplication[]>([]);
  const [activity, setActivity] = useState<ApplicationActivityItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "All">(
    "All"
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<TrackedJobApplication | null>(
    null
  );
  const [prefillApp, setPrefillApp] = useState<Partial<NewApplicationInput> | null>(
    null
  );
  const [extensionEvents, setExtensionEvents] = useState<AutofillEventLog[]>([]);

  const refreshData = async () => {
    const [apps, acts] = await Promise.all([
      applicationStorage.listApplications(),
      applicationStorage.getRecentActivity(),
    ]);
    setApplications(apps);
    setActivity(acts);
    setExtensionEvents(getStoredExtensionEventLogs());
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      applicationStorage.listApplications(),
      applicationStorage.getRecentActivity(),
      pullEventLogsFromExtension().catch(() => null),
    ])
      .then(([apps, acts]) => {
        if (!active) return;
        setApplications(apps);
        setActivity(acts);
        setExtensionEvents(getStoredExtensionEventLogs());
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (data: NewApplicationInput) => {
    if (editingApp) {
      await applicationStorage.updateApplication(editingApp.id, data);
    } else {
      await applicationStorage.addApplication(data);
    }
    await refreshData();
  };

  const handleConfirmSubmission = async (id: string) => {
    await applicationStorage.confirmSubmission(id);
    await refreshData();
  };

  const handleDelete = async (id: string) => {
    await applicationStorage.deleteApplication(id);
    await refreshData();
  };

  const filteredApps = filterApplications(applications, searchTerm, statusFilter);
  const stats = computeApplicationStats(applications);
  const clientNow = useClientNow();
  const emptySpark = {
    previousWeek: [0, 0, 0, 0, 0, 0, 0],
    thisWeek: [0, 0, 0, 0, 0, 0, 0],
    thisWeekTotal: 0,
    previousWeekTotal: 0,
    deltaPercent: 0,
    direction: "flat" as const,
  };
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

  const allSpark = useMemo(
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
  const interviewSpark = useMemo(
    () =>
      clientNow
        ? buildSparklineSeries(
            applications.filter((a) => a.status === "Interview").map((a) => a.updatedAt),
            clientNow
          )
        : emptySpark,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applications, clientNow]
  );

  return (
    <div className="space-y-6 soft-fade-in">
      {/* Header Bar */}
      <PageHeader
        title="Applications"
        subtitle={
          applications.length === 0
            ? "Keep every opportunity, submission confirmation, and follow-up in one calm place."
            : `${metrics.active} active roles · ${metrics.followUpsDue.length} ready for follow-up this week.`
        }
        actions={
          <>
            <QuickActionPill
              label="Add application"
              onClick={() => {
                setEditingApp(null);
                setPrefillApp(null);
                setIsModalOpen(true);
              }}
            />
            <QuickActionPill label="Log interview" href="/interviews" />
          </>
        }
      />

      {/* Sparkline Stat Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Tracked"
          value={stats.total}
          deltaLabel={allSpark.deltaPercent > 0 ? `${allSpark.deltaPercent}%` : "steady"}
          direction={allSpark.direction}
          previousWeek={allSpark.previousWeek}
          thisWeek={allSpark.thisWeek}
          accent="amber"
          sublabel={`${stats.byStatus.Interested + stats.byStatus.Preparing} preparing`}
        />
        <StatCard
          label="Confirmed Submitted"
          value={stats.confirmedSubmissions}
          deltaLabel={
            confirmedSpark.deltaPercent > 0 ? `${confirmedSpark.deltaPercent}%` : "steady"
          }
          direction={confirmedSpark.direction}
          previousWeek={confirmedSpark.previousWeek}
          thisWeek={confirmedSpark.thisWeek}
          accent="emerald"
          sublabel="Verified manually by you"
        />
        <StatCard
          label="Interviewing & Offers"
          value={stats.byStatus.Interview + stats.byStatus.Offer}
          deltaLabel={`${metrics.responseRate}% resp.`}
          direction={stats.byStatus.Interview + stats.byStatus.Offer > 0 ? "up" : "flat"}
          previousWeek={interviewSpark.previousWeek}
          thisWeek={interviewSpark.thisWeek}
          accent="pink"
          sublabel={`${stats.byStatus.Offer} offer${stats.byStatus.Offer === 1 ? "" : "s"} · ${stats.byStatus.Rejected} rejected`}
        />
      </div>

      {/* Search & Dismissible Pill Filters */}
      <div className="flex flex-col gap-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#6B7280] dark:text-[#A4A0B2] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search company, role, resume, or notes..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 text-sm rounded-full border border-black/[0.08] dark:border-white/12 bg-white/75 dark:bg-white/[0.06] text-[#1A1A1A] dark:text-[#F6F4F8] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-pink-400/25 transition-all"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <FilterPill
            label="All"
            count={stats.total}
            active={statusFilter === "All"}
            onClick={() => setStatusFilter("All")}
          />
          {APPLICATION_STATUSES.map((status) => (
            <FilterPill
              key={status}
              label={status}
              count={stats.byStatus[status]}
              active={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              onDismiss={() => setStatusFilter("All")}
            />
          ))}
        </div>
      </div>

      {/* Main Content Grid: Applications List + Activity Side Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div key={statusFilter} className="lg:col-span-2 space-y-3 tab-liquid-enter">
          {isLoading ? (
            <Card className="p-10 text-center text-sm text-[#6B7280]">
              Loading tracked applications...
            </Card>
          ) : filteredApps.length === 0 ? (
            <Card className="p-12 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] mx-auto flex items-center justify-center text-[#6B7280]">
                <Briefcase className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-[#1A1A1A] dark:text-white">
                {applications.length === 0
                  ? "No applications tracked yet"
                  : "No applications match your filter"}
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                {statusFilter !== "All"
                  ? "Dismiss the active status pill to view all tracked roles."
                  : "Add your first opportunity to start building your pipeline."}
              </p>
              <div className="pt-1">
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingApp(null);
                    setPrefillApp(null);
                    setIsModalOpen(true);
                  }}
                >
                  + Add application
                </Button>
              </div>
            </Card>
          ) : (
            filteredApps.map((app) => (
              <Card
                key={app.id}
                className="p-5 hover:-translate-y-0.5 transition-all duration-200"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Link
                      href={`/applications/detail?id=${encodeURIComponent(app.id)}`}
                      className={`h-11 w-11 rounded-2xl ${getMonogramClass(
                        app.companyName
                      )} flex items-center justify-center font-extrabold text-xs shrink-0`}
                    >
                      {app.companyName.slice(0, 2).toUpperCase()}
                    </Link>

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/applications/detail?id=${encodeURIComponent(app.id)}`}
                          className="font-bold text-sm text-[#1A1A1A] dark:text-[#F6F4F8] hover:underline"
                        >
                          {app.jobTitle}
                        </Link>
                        <Badge variant={STATUS_BADGE_VARIANT[app.status]}>
                          {app.status}
                        </Badge>
                        {app.submittedConfirmed && (
                          <Badge variant="success">
                            <CheckCircle2 className="w-3 h-3" />
                            Confirmed
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[#6B7280] dark:text-[#A4A0B2]">
                        {app.companyName}
                      </p>
                      <div className="flex items-center gap-3 text-[11px] text-[#6B7280] dark:text-[#9892A6] flex-wrap pt-0.5">
                        {app.applicationDate && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {app.applicationDate}
                          </span>
                        )}
                        {app.resumeUsed && (
                          <span className="inline-flex items-center gap-1">
                            <FileText className="w-3 h-3" />
                            {app.resumeUsed}
                          </span>
                        )}
                        {toSafeHttpUrl(app.applicationUrl) && (
                          <a
                            href={toSafeHttpUrl(app.applicationUrl)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#A33672] dark:text-[#F9A8D4] font-semibold hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Posting
                          </a>
                        )}
                      </div>
                      {app.notes && (
                        <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] line-clamp-2 pt-1">
                          {app.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    {!app.submittedConfirmed && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleConfirmSubmission(app.id)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Confirm
                      </Button>
                    )}
                    <Link href={`/applications/detail?id=${encodeURIComponent(app.id)}`}>
                      <Button size="sm" variant="outline" title="View details">
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingApp(app);
                        setPrefillApp(null);
                        setIsModalOpen(true);
                      }}
                      title="Edit application"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleDelete(app.id)}
                      title="Delete application"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>

        {/* Recent Activity & Extension Autofill Logs */}
        <div className="space-y-5">
          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#6B7280]" />
                <h2 className="text-sm font-bold text-[#1A1A1A] dark:text-[#F6F4F8]">
                  Recent Activity
                </h2>
              </div>

              {activity.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                  Add or update an application to see your timeline.
                </p>
              ) : (
                <div className="space-y-3">
                  {activity.slice(0, 7).map((item) => (
                    <div
                      key={item.id}
                      className="text-xs border-l-2 border-pink-300/70 dark:border-pink-500/40 pl-3 py-0.5 space-y-0.5"
                    >
                      <p className="font-semibold text-[#1A1A1A] dark:text-[#F6F4F8]">
                        {item.detail}
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#9892A6]">
                        {new Date(item.timestamp).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#A855F7]" />
                  <h2 className="text-sm font-bold text-[#1A1A1A] dark:text-[#F6F4F8]">
                    Extension Autofill Events
                  </h2>
                </div>
                <Badge variant="outline">{extensionEvents.length}</Badge>
              </div>

              {extensionEvents.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                  No autofill events synced yet. Use the extension or Pull Logs in Settings.
                </p>
              ) : (
                <div className="space-y-3">
                  {extensionEvents.slice(0, 6).map((ev) => (
                    <div
                      key={ev.id}
                      className="text-xs border-l-2 border-violet-300/70 dark:border-violet-500/40 pl-3 py-0.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#1A1A1A] dark:text-[#F6F4F8] truncate">
                          {ev.tabHost}
                        </span>
                        {ev.eventType === "autofill" && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingApp(null);
                              setPrefillApp({
                                companyName: ev.tabHost.replace(/^www\./, ""),
                                applicationUrl: ev.tabUrl ?? "",
                                applicationDate: ev.timestamp.slice(0, 10),
                                status: "Preparing",
                                notes: ev.message,
                                submittedConfirmed: false,
                              });
                              setIsModalOpen(true);
                            }}
                            className="text-[11px] font-bold text-[#A33672] dark:text-[#F9A8D4] hover:underline shrink-0 cursor-pointer"
                          >
                            + Track
                          </button>
                        )}
                      </div>
                      <p className="text-[#6B7280] dark:text-[#A4A0B2]">
                        {ev.message || `${ev.eventType}: ${ev.fieldsFilledCount}/${ev.detectedFieldsCount} fields`}
                      </p>
                      <p className="text-[11px] text-[#9CA3AF]">
                        {new Date(ev.timestamp).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {isModalOpen && (
        <ApplicationFormModal
          initial={editingApp}
          prefill={prefillApp}
          onSave={handleSave}
          onClose={() => {
            setIsModalOpen(false);
            setEditingApp(null);
            setPrefillApp(null);
          }}
        />
      )}
    </div>
  );
}

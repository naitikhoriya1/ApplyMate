"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Mail,
  Pencil,
  Save,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { QuickActionPill } from "@/components/ui/GlassKit";
import { ApplicationFormModal } from "@/components/applications/ApplicationFormModal";
import { InterviewFormModal } from "@/components/interviews/InterviewFormModal";
import { ContactFormModal } from "@/components/contacts/ContactFormModal";
import {
  APPLICATION_STATUSES,
  type ApplicationActivityItem,
  type ApplicationStatus,
  type TrackedJobApplication,
} from "@/types/application";
import type { ContactRecord, InterviewEvent } from "@/types/interview";
import {
  applicationStorage,
  type NewApplicationInput,
} from "@/lib/storage/applicationStorage";
import {
  workspaceStorage,
  type NewContactInput,
  type NewInterviewInput,
} from "@/lib/storage/workspaceStorage";
import { toSafeHttpUrl } from "@/utils";

const PIPELINE_STEPS: ApplicationStatus[] = [
  "Interested",
  "Preparing",
  "Applied",
  "Interview",
  "Offer",
];

function ApplicationDetailContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = searchParams.get("id") ?? "";

  const [applications, setApplications] = useState<TrackedJobApplication[]>([]);
  const [app, setApp] = useState<TrackedJobApplication | null>(null);
  const [interviews, setInterviews] = useState<InterviewEvent[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [activity, setActivity] = useState<ApplicationActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notesDraft, setNotesDraft] = useState("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [interviewModalOpen, setInterviewModalOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const loadAll = useCallback(async () => {
    const [allApps, allInterviews, allContacts, allActivity] = await Promise.all([
      applicationStorage.listApplications(),
      workspaceStorage.listInterviews(),
      workspaceStorage.listContacts(),
      applicationStorage.getRecentActivity(50),
    ]);
    setApplications(allApps);
    const found = allApps.find((a) => a.id === id) ?? null;
    setApp(found);
    if (found) setNotesDraft(found.notes);
    setInterviews(allInterviews.filter((i) => i.applicationId === id));
    setContacts(allContacts.filter((c) => c.linkedApplicationId === id));
    setActivity(allActivity.filter((a) => a.applicationId === id));
    setLoading(false);
  }, [id]);

  useEffect(() => {
    let active = true;
    Promise.all([
      applicationStorage.listApplications().catch(() => []),
      workspaceStorage.listInterviews().catch(() => []),
      workspaceStorage.listContacts().catch(() => []),
      applicationStorage.getRecentActivity(50).catch(() => []),
    ])
      .then(([allApps, allInterviews, allContacts, allActivity]) => {
        if (!active) return;
        setApplications(allApps);
        const found = id ? allApps.find((a) => a.id === id) ?? null : null;
        setApp(found);
        if (found) setNotesDraft(found.notes);
        setInterviews(allInterviews.filter((i) => i.applicationId === id));
        setContacts(allContacts.filter((c) => c.linkedApplicationId === id));
        setActivity(allActivity.filter((a) => a.applicationId === id));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleStatusChange = async (next: ApplicationStatus) => {
    if (!app || app.status === next) return;
    await applicationStorage.updateApplication(app.id, { status: next });
    await loadAll();
    showToast(`Moved to ${next}`);
  };

  const handleConfirmSubmission = async () => {
    if (!app) return;
    await applicationStorage.confirmSubmission(app.id);
    await loadAll();
    showToast("Submission confirmed");
  };

  const handleSaveNotes = async () => {
    if (!app) return;
    await applicationStorage.updateApplication(app.id, { notes: notesDraft });
    await loadAll();
    showToast("Notes saved");
  };

  const handleSaveEdit = async (data: NewApplicationInput) => {
    if (!app) return;
    await applicationStorage.updateApplication(app.id, data);
    await loadAll();
    showToast("Application updated");
  };

  const handleDelete = async () => {
    if (!app) return;
    await applicationStorage.deleteApplication(app.id);
    router.push("/applications");
  };

  const handleAddInterview = async (data: NewInterviewInput) => {
    await workspaceStorage.addInterview({ ...data, applicationId: id });
    await loadAll();
    showToast("Interview logged");
  };

  const handleAddContact = async (data: NewContactInput) => {
    await workspaceStorage.addContact({ ...data, linkedApplicationId: id });
    await loadAll();
    showToast("Contact linked");
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-sm text-[#6B7280]">
        Loading application details...
      </div>
    );
  }

  if (!app) {
    return (
      <div className="py-12 text-center space-y-4">
        <p className="text-lg font-extrabold text-[#1A1A1A] dark:text-white">
          Application not found
        </p>
        <p className="text-sm text-[#6B7280] dark:text-[#A4A0B2]">
          It may have been deleted or this link is missing an ID.
        </p>
        <Link href="/applications">
          <Button size="sm">Back to Applications</Button>
        </Link>
      </div>
    );
  }

  const safeUrl = toSafeHttpUrl(app.applicationUrl);
  const currentStepIdx = PIPELINE_STEPS.indexOf(app.status);

  return (
    <div className="space-y-6 soft-fade-in">
      <Link
        href="/applications"
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white/70 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.12] border border-black/[0.06] dark:border-white/12 text-[#4B5563] dark:text-[#C5C0D4] transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Applications
      </Link>

      {/* Hero Header Card */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0">
            <div className="h-16 w-16 rounded-[22px] hero-card-pink flex items-center justify-center font-extrabold text-xl shrink-0">
              {app.companyName.slice(0, 2).toUpperCase()}
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#1A1A1A] dark:text-[#F6F4F8]">
                  {app.jobTitle}
                </h1>
                <Badge
                  variant={
                    app.status === "Offer"
                      ? "success"
                      : app.status === "Rejected"
                        ? "danger"
                        : "info"
                  }
                >
                  {app.status}
                </Badge>
                {app.submittedConfirmed && (
                  <Badge variant="success">
                    <CheckCircle2 className="w-3 h-3" />
                    Submission Confirmed
                  </Badge>
                )}
              </div>
              <p className="text-sm font-semibold text-[#6B7280] dark:text-[#A4A0B2]">
                {app.companyName}
              </p>
              <div className="flex items-center gap-4 text-xs text-[#6B7280] dark:text-[#9892A6] flex-wrap pt-1">
                {app.applicationDate && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    Applied {app.applicationDate}
                  </span>
                )}
                {app.resumeUsed && (
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    {app.resumeUsed}
                  </span>
                )}
                {safeUrl && (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#A33672] dark:text-[#F9A8D4] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    View job posting
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!app.submittedConfirmed && (
              <Button size="sm" onClick={handleConfirmSubmission}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Confirm Submitted
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </Button>
            <Button size="sm" variant="danger" onClick={handleDelete}>
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </Button>
          </div>
        </div>

        {/* Interactive Pipeline Stage Stepper */}
        <div className="mt-7 pt-6 border-t border-black/[0.05] dark:border-white/[0.08] space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#A4A0B2]">
            Stage Pipeline (click to update)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {APPLICATION_STATUSES.map((status) => {
              const isCurrent = app.status === status;
              const isPassed =
                currentStepIdx !== -1 &&
                PIPELINE_STEPS.indexOf(status) !== -1 &&
                PIPELINE_STEPS.indexOf(status) < currentStepIdx;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => handleStatusChange(status)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                    isCurrent
                      ? status === "Rejected"
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-[#1A1A1A] text-white border-[#1A1A1A] dark:bg-white dark:text-[#1A1A1A] dark:border-white shadow-sm"
                      : isPassed
                        ? "bg-emerald-500/15 text-emerald-800 border-emerald-500/25 dark:bg-emerald-400/18 dark:text-emerald-200"
                        : "bg-white/60 hover:bg-white text-[#6B7280] border-black/[0.07] dark:bg-white/[0.05] dark:hover:bg-white/10 dark:text-[#A4A0B2] dark:border-white/12"
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Main Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          {/* Notes Card */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Notes &amp; Prep</CardTitle>
              <Button size="sm" variant="secondary" onClick={handleSaveNotes}>
                <Save className="w-3.5 h-3.5" />
                Save notes
              </Button>
            </CardHeader>
            <CardContent>
              <textarea
                rows={5}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Write interview prep notes, compensation expectations, referral details, or feedback..."
                className="w-full rounded-2xl border border-black/[0.08] dark:border-white/12 bg-white/75 dark:bg-white/[0.05] p-4 text-sm text-[#1A1A1A] dark:text-[#F6F4F8] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-pink-400/25"
              />
            </CardContent>
          </Card>

          {/* Linked Interviews */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Interviews ({interviews.length})</CardTitle>
              <QuickActionPill
                label="Log interview"
                onClick={() => setInterviewModalOpen(true)}
              />
            </CardHeader>
            <CardContent className="space-y-3">
              {interviews.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                  No interviews linked to this application yet.
                </p>
              ) : (
                interviews.map((ev) => {
                  const joinUrl = toSafeHttpUrl(ev.meetingLink);
                  return (
                    <div
                      key={ev.id}
                      className="p-4 rounded-2xl bg-white/60 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[#1A1A1A] dark:text-white">
                            {ev.type}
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
                            {ev.status}
                          </Badge>
                        </div>
                        <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                          {ev.date} at {ev.time} · {ev.durationMinutes} min
                          {ev.interviewerName ? ` · ${ev.interviewerName}` : ""}
                        </p>
                      </div>
                      {joinUrl && (
                        <a
                          href={joinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 hover:opacity-85 shrink-0"
                        >
                          <Video className="w-3.5 h-3.5" />
                          Join
                        </a>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Linked Contacts & Timeline */}
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="w-4 h-4 text-[#6B7280]" />
                Contacts ({contacts.length})
              </CardTitle>
              <QuickActionPill
                label="Add"
                onClick={() => setContactModalOpen(true)}
              />
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {contacts.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                  Link a recruiter or referral to keep follow-ups handy.
                </p>
              ) : (
                contacts.map((c) => (
                  <div
                    key={c.id}
                    className="p-3.5 rounded-2xl bg-white/60 dark:bg-white/[0.05] border border-black/[0.05] dark:border-white/10 space-y-1"
                  >
                    <p className="text-xs font-bold text-[#1A1A1A] dark:text-white">
                      {c.name}
                    </p>
                    {c.role && (
                      <p className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2]">
                        {c.role}
                      </p>
                    )}
                    {c.email && (
                      <a
                        href={`mailto:${c.email}`}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A33672] dark:text-[#F9A8D4] hover:underline"
                      >
                        <Mail className="w-3 h-3" />
                        {c.email}
                      </a>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="w-4 h-4 text-[#6B7280]" />
                Timeline
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {activity.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
                  Created {new Date(app.createdAt).toLocaleString()}
                </p>
              ) : (
                activity.map((item) => (
                  <div
                    key={item.id}
                    className="text-xs border-l-2 border-pink-300/70 dark:border-pink-500/40 pl-3 py-0.5 space-y-0.5"
                  >
                    <p className="font-semibold text-[#1A1A1A] dark:text-white">
                      {item.detail}
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#9892A6]">
                      {new Date(item.timestamp).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {editOpen && (
        <ApplicationFormModal
          initial={app}
          onSave={handleSaveEdit}
          onClose={() => setEditOpen(false)}
        />
      )}
      {interviewModalOpen && (
        <InterviewFormModal
          applications={applications}
          defaultApplicationId={app.id}
          onSave={handleAddInterview}
          onClose={() => setInterviewModalOpen(false)}
        />
      )}
      {contactModalOpen && (
        <ContactFormModal
          applications={applications}
          defaultApplicationId={app.id}
          onSave={handleAddContact}
          onClose={() => setContactModalOpen(false)}
        />
      )}

      <Toast show={Boolean(toastMsg)} message={toastMsg ?? ""} />
    </div>
  );
}

export default function ApplicationDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-sm text-[#6B7280]">
          Loading application...
        </div>
      }
    >
      <ApplicationDetailContent />
    </Suspense>
  );
}

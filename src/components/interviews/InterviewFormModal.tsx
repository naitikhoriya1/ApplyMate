"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  INTERVIEW_STATUSES,
  INTERVIEW_TYPES,
  type InterviewEvent,
  type InterviewStatus,
  type InterviewType,
} from "@/types/interview";
import type { TrackedJobApplication } from "@/types/application";
import {
  validateInterviewInput,
  type NewInterviewInput,
} from "@/lib/storage/workspaceStorage";

interface InterviewFormModalProps {
  initial?: InterviewEvent | null;
  applications: TrackedJobApplication[];
  defaultDate?: string;
  defaultApplicationId?: string;
  onSave: (data: NewInterviewInput) => Promise<void>;
  onClose: () => void;
}

const fieldClass =
  "w-full px-3.5 py-2.5 text-sm rounded-2xl border border-black/[0.08] dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-[#1A1A1A] dark:text-[#F6F4F8] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400/60 transition-all";

export function InterviewFormModal({
  initial,
  applications,
  defaultDate,
  defaultApplicationId,
  onSave,
  onClose,
}: InterviewFormModalProps) {
  const defaultApp = defaultApplicationId
    ? applications.find((a) => a.id === defaultApplicationId)
    : undefined;

  const [applicationId, setApplicationId] = useState(
    initial?.applicationId ?? defaultApplicationId ?? ""
  );
  const [companyName, setCompanyName] = useState(
    initial?.companyName ?? defaultApp?.companyName ?? ""
  );
  const [jobTitle, setJobTitle] = useState(
    initial?.jobTitle ?? defaultApp?.jobTitle ?? ""
  );
  const [date, setDate] = useState(
    initial?.date ?? defaultDate ?? new Date().toISOString().slice(0, 10)
  );
  const [time, setTime] = useState(initial?.time ?? "10:00");
  const [durationMinutes, setDurationMinutes] = useState(
    String(initial?.durationMinutes ?? 45)
  );
  const [type, setType] = useState<InterviewType>(initial?.type ?? "Technical");
  const [status, setStatus] = useState<InterviewStatus>(
    initial?.status ?? "Scheduled"
  );
  const [interviewerName, setInterviewerName] = useState(
    initial?.interviewerName ?? ""
  );
  const [meetingLink, setMeetingLink] = useState(initial?.meetingLink ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleLinkApp = (appId: string) => {
    setApplicationId(appId);
    const app = applications.find((a) => a.id === appId);
    if (app) {
      setCompanyName(app.companyName);
      setJobTitle(app.jobTitle);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: NewInterviewInput = {
      applicationId: applicationId || undefined,
      companyName,
      jobTitle,
      date,
      time,
      durationMinutes: parseInt(durationMinutes, 10) || 45,
      type,
      status,
      interviewerName,
      meetingLink,
      notes,
    };

    const check = validateInterviewInput(payload);
    if (!check.valid) {
      setError(check.error);
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save interview.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="glass-card-strong w-full max-w-lg rounded-[30px] max-h-[90vh] overflow-y-auto p-6 sm:p-7 soft-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div>
            <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[#1A1A1A] dark:text-[#F6F4F8]">
              {initial ? "Edit Interview" : "Log Interview"}
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] mt-0.5">
              Keep your rounds organized alongside your applications.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="glass-icon-btn h-9 w-9 rounded-full flex items-center justify-center text-[#6B7280] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mt-5">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/25 text-xs font-medium text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          {applications.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Link to Application (optional)
              </label>
              <select
                value={applicationId}
                onChange={(e) => handleLinkApp(e.target.value)}
                className={fieldClass}
              >
                <option value="">— Select tracked application —</option>
                {applications.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.companyName} — {app.jobTitle}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Company *
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Stripe"
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Job Title *
              </label>
              <input
                type="text"
                required
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. Product Engineer"
                className={fieldClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Date *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Time
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Duration (min)
              </label>
              <input
                type="number"
                min={10}
                max={480}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className={fieldClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Round Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as InterviewType)}
                className={fieldClass}
              >
                {INTERVIEW_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as InterviewStatus)}
                className={fieldClass}
              >
                {INTERVIEW_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Interviewer
              </label>
              <input
                type="text"
                value={interviewerName}
                onChange={(e) => setInterviewerName(e.target.value)}
                placeholder="e.g. Alex Rivera"
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Meeting Link
              </label>
              <input
                type="url"
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
              Prep Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Topics to review, questions to ask, takeaways..."
              className={fieldClass}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isSaving}>
              {isSaving ? "Saving..." : initial ? "Save Changes" : "Save Interview"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

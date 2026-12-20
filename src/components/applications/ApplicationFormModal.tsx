"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type TrackedJobApplication,
} from "@/types/application";
import {
  validateApplicationInput,
  type NewApplicationInput,
} from "@/lib/storage/applicationStorage";

interface ApplicationFormModalProps {
  initial?: TrackedJobApplication | null;
  prefill?: Partial<NewApplicationInput> | null;
  onSave: (data: NewApplicationInput) => Promise<void>;
  onClose: () => void;
}

const fieldClass =
  "w-full px-3.5 py-2.5 text-sm rounded-2xl border border-black/[0.08] dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-[#1A1A1A] dark:text-[#F6F4F8] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-pink-400/25 focus:border-pink-400/60 transition-all";

export function ApplicationFormModal({
  initial,
  prefill,
  onSave,
  onClose,
}: ApplicationFormModalProps) {
  const [companyName, setCompanyName] = useState(
    initial?.companyName ?? prefill?.companyName ?? ""
  );
  const [jobTitle, setJobTitle] = useState(
    initial?.jobTitle ?? prefill?.jobTitle ?? ""
  );
  const [applicationUrl, setApplicationUrl] = useState(
    initial?.applicationUrl ?? prefill?.applicationUrl ?? ""
  );
  const [applicationDate, setApplicationDate] = useState(
    initial?.applicationDate ?? prefill?.applicationDate ?? ""
  );
  const [resumeUsed, setResumeUsed] = useState(
    initial?.resumeUsed ?? prefill?.resumeUsed ?? ""
  );
  const [status, setStatus] = useState<ApplicationStatus>(
    initial?.status ?? prefill?.status ?? "Interested"
  );
  const [notes, setNotes] = useState(initial?.notes ?? prefill?.notes ?? "");
  const [submittedConfirmed, setSubmittedConfirmed] = useState(
    initial?.submittedConfirmed ?? prefill?.submittedConfirmed ?? false
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: NewApplicationInput = {
      companyName,
      jobTitle,
      applicationUrl,
      applicationDate,
      resumeUsed,
      status,
      notes,
      submittedConfirmed,
    };

    const check = validateApplicationInput(payload);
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
      setError(
        err instanceof Error ? err.message : "Failed to save application."
      );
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
              {initial ? "Edit Application" : "Track Application"}
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] mt-0.5">
              Saved privately in your browser storage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="glass-icon-btn h-9 w-9 rounded-full flex items-center justify-center text-[#6B7280] hover:text-[#1A1A1A] dark:text-[#A4A0B2] dark:hover:text-white cursor-pointer"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Company Name *
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Linear"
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
                placeholder="e.g. Frontend Engineer"
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
              Application URL
            </label>
            <input
              type="url"
              value={applicationUrl}
              onChange={(e) => setApplicationUrl(e.target.value)}
              placeholder="https://..."
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                className={fieldClass}
              >
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={applicationDate}
                onChange={(e) => setApplicationDate(e.target.value)}
                className={fieldClass}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Resume Used
              </label>
              <input
                type="text"
                value={resumeUsed}
                onChange={(e) => setResumeUsed(e.target.value)}
                placeholder="Resume.pdf"
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
              Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Recruiter contact, referral details, key highlights..."
              className={fieldClass}
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium text-[#4B5563] dark:text-[#C5C0D4] cursor-pointer p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04]">
            <input
              type="checkbox"
              checked={submittedConfirmed}
              onChange={(e) => setSubmittedConfirmed(e.target.checked)}
              className="rounded border-black/20 accent-pink-500 h-4 w-4"
            />
            <span>I confirm this application has actually been submitted</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isSaving}>
              {isSaving
                ? "Saving..."
                : initial
                  ? "Save Changes"
                  : "Save Application"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

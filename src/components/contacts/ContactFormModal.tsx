"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { ContactRecord } from "@/types/interview";
import type { TrackedJobApplication } from "@/types/application";
import {
  validateContactInput,
  type NewContactInput,
} from "@/lib/storage/workspaceStorage";

interface ContactFormModalProps {
  initial?: ContactRecord | null;
  applications: TrackedJobApplication[];
  defaultApplicationId?: string;
  onSave: (data: NewContactInput) => Promise<void>;
  onClose: () => void;
}

const fieldClass =
  "w-full px-3.5 py-2.5 text-sm rounded-2xl border border-black/[0.08] dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-[#1A1A1A] dark:text-[#F6F4F8] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-pink-400/25 focus:border-pink-400/60 transition-all";

export function ContactFormModal({
  initial,
  applications,
  defaultApplicationId,
  onSave,
  onClose,
}: ContactFormModalProps) {
  const defaultApp = defaultApplicationId
    ? applications.find((a) => a.id === defaultApplicationId)
    : undefined;

  const [name, setName] = useState(initial?.name ?? "");
  const [role, setRole] = useState(initial?.role ?? "");
  const [company, setCompany] = useState(
    initial?.company ?? defaultApp?.companyName ?? ""
  );
  const [email, setEmail] = useState(initial?.email ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [linkedin, setLinkedin] = useState(initial?.linkedin ?? "");
  const [linkedApplicationId, setLinkedApplicationId] = useState(
    initial?.linkedApplicationId ?? defaultApplicationId ?? ""
  );
  const [followUpDate, setFollowUpDate] = useState(initial?.followUpDate ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: NewContactInput = {
      name,
      role,
      company,
      email,
      phone,
      linkedin,
      linkedApplicationId: linkedApplicationId || undefined,
      followUpDate,
      notes,
    };

    const check = validateContactInput(payload);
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
      setError(err instanceof Error ? err.message : "Failed to save contact.");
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
              {initial ? "Edit Contact" : "Add Contact"}
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] mt-0.5">
              Save recruiters, hiring managers, and referrals locally.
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Maya Patel"
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Company *
              </label>
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Figma"
                className={fieldClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Role / Title
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Technical Recruiter"
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Follow-up Date
              </label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className={fieldClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="maya@company.com"
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Phone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 000-0000"
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
              LinkedIn Profile URL
            </label>
            <input
              type="url"
              value={linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
              placeholder="https://linkedin.com/in/..."
              className={fieldClass}
            />
          </div>

          {applications.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
                Linked Application
              </label>
              <select
                value={linkedApplicationId}
                onChange={(e) => setLinkedApplicationId(e.target.value)}
                className={fieldClass}
              >
                <option value="">— None —</option>
                {applications.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.companyName} — {app.jobTitle}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#C5C0D4] mb-1.5">
              Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="How you met, referral context, last message..."
              className={fieldClass}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isSaving}>
              {isSaving ? "Saving..." : initial ? "Save Changes" : "Save Contact"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

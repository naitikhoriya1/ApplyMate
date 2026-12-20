"use client";

/**
 * ApplicationPreferencesForm — Manage work authorization, notice period,
 * target titles, locations, and salary expectations for autofill.
 */

import React, { useState } from "react";
import { Sliders, DollarSign, Clock, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { ApplicationPreferences, ValidationErrors } from "@/types/profile";
import { validatePreferences, isValid } from "@/lib/validation/profileValidation.ts";

interface ApplicationPreferencesFormProps {
  preferences: ApplicationPreferences;
  onSave: (preferences: ApplicationPreferences) => void;
  defaultEditing?: boolean;
  saveLabel?: string;
  onDraftChange?: (preferences: ApplicationPreferences) => void;
}

export function ApplicationPreferencesForm({
  preferences,
  onSave,
  defaultEditing = false,
  saveLabel = "Save changes",
  onDraftChange,
}: ApplicationPreferencesFormProps) {
  const [pref, setPref] = useState<ApplicationPreferences>(preferences);
  const [errors, setErrors] = useState<ValidationErrors<ApplicationPreferences>>({});
  const [editing, setEditing] = useState(defaultEditing);

  function updatePref(next: ApplicationPreferences) {
    setPref(next);
    onDraftChange?.(next);
  }

  function handleSave() {
    const errs = validatePreferences(pref);
    setErrors(errs);
    if (!isValid(errs)) return;
    onSave(pref);
    if (!defaultEditing) {
      setEditing(false);
    }
  }

  function handleCancel() {
    setPref(preferences);
    setErrors({});
    onDraftChange?.(preferences);
    if (!defaultEditing) {
      setEditing(false);
    }
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<Sliders size={18} />}
          title="Application Preferences"
          description="Default answers used by autofill for repetitive job application questionnaires."
          action={
            editing ? (
              <div className="flex gap-2">
                {!defaultEditing && (
                  <Button size="sm" variant="outline" onClick={handleCancel}>
                    Cancel
                  </Button>
                )}
                <Button size="sm" onClick={handleSave}>
                  {saveLabel}
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                Edit
              </Button>
            )
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label="Work Authorization"
            error={errors.workAuthorization}
            required
            hint="Your legal right to work in your target country"
          >
            <Input
              value={pref.workAuthorization}
              onChange={(e) => updatePref({ ...pref, workAuthorization: e.target.value })}
              disabled={!editing}
              error={!!errors.workAuthorization}
              placeholder="Authorized to work in India"
              icon={<ShieldCheck size={15} />}
            />
          </FormField>

          <FormField
            label="Notice Period / Availability"
            error={errors.noticePeriod}
            required
            hint="How quickly you can join"
          >
            <Input
              value={pref.noticePeriod}
              onChange={(e) => updatePref({ ...pref, noticePeriod: e.target.value })}
              disabled={!editing}
              error={!!errors.noticePeriod}
              placeholder="Available immediately / 2 weeks"
              icon={<Clock size={15} />}
            />
          </FormField>

          <FormField label="Desired Salary Expectation" hint="Expected compensation or range">
            <Input
              value={pref.desiredSalary}
              onChange={(e) => updatePref({ ...pref, desiredSalary: e.target.value })}
              disabled={!editing}
              placeholder="Competitive / Market standard"
              icon={<DollarSign size={15} />}
            />
          </FormField>

          <FormField label="Preferred Currency" hint="e.g. INR, USD, EUR">
            <Input
              value={pref.currency}
              onChange={(e) => updatePref({ ...pref, currency: e.target.value })}
              disabled={!editing}
              placeholder="INR"
            />
          </FormField>

          <FormField label="Preferred Locations" hint="Comma-separated cities or regions">
            <Input
              value={(pref.preferredLocations ?? []).join(", ")}
              onChange={(e) =>
                updatePref({
                  ...pref,
                  preferredLocations: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              disabled={!editing}
              placeholder="Delhi, Bengaluru, Remote"
            />
          </FormField>

          <FormField label="Target Job Titles" hint="Comma-separated roles of interest">
            <Input
              value={(pref.jobTitles ?? []).join(", ")}
              onChange={(e) =>
                updatePref({
                  ...pref,
                  jobTitles: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              disabled={!editing}
              placeholder="QA Automation Engineer, SDET"
            />
          </FormField>

          <FormField label="Preferred Job Role" hint="Primary target role title">
            <Input
              value={pref.preferredJobRole ?? ""}
              onChange={(e) => updatePref({ ...pref, preferredJobRole: e.target.value })}
              disabled={!editing}
              placeholder="Senior QA Automation Engineer"
            />
          </FormField>

          <FormField label="Current Location" hint="City / Region where currently based">
            <Input
              value={pref.currentLocation ?? ""}
              onChange={(e) => updatePref({ ...pref, currentLocation: e.target.value })}
              disabled={!editing}
              placeholder="Delhi, India"
            />
          </FormField>

          <FormField label="Preferred Work Mode" hint="Remote, Hybrid, On-site, or Flexible">
            <select
              value={pref.preferredWorkMode ?? ""}
              onChange={(e) =>
                updatePref({
                  ...pref,
                  preferredWorkMode: e.target.value as ApplicationPreferences["preferredWorkMode"],
                })
              }
              disabled={!editing}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
            >
              <option value="">Select work mode</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
              <option value="Flexible">Flexible</option>
            </select>
          </FormField>

          <FormField label="Preferred Shift" hint="e.g. Day Shift, Rotational, US/UK Overlap">
            <Input
              value={pref.preferredShift ?? ""}
              onChange={(e) => updatePref({ ...pref, preferredShift: e.target.value })}
              disabled={!editing}
              placeholder="Day Shift / Flexible"
            />
          </FormField>

          <FormField label="Interview Availability" hint="When you are available for interviews" className="sm:col-span-2">
            <Input
              value={pref.interviewAvailability ?? ""}
              onChange={(e) => updatePref({ ...pref, interviewAvailability: e.target.value })}
              disabled={!editing}
              placeholder="Weekdays 10 AM - 6 PM IST / 24h notice"
            />
          </FormField>
        </div>

        {/* Toggles */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-4 border-t border-zinc-100 dark:border-zinc-800">
          <label className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={pref.openToRemote}
              onChange={(e) => updatePref({ ...pref, openToRemote: e.target.checked })}
              disabled={!editing}
              className="rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
            />
            <div className="text-xs">
              <span className="font-semibold block text-zinc-900 dark:text-zinc-100">
                Open to Remote
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">Remote / Hybrid roles</span>
            </div>
          </label>

          <label className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={pref.willingToRelocate}
              onChange={(e) => updatePref({ ...pref, willingToRelocate: e.target.checked })}
              disabled={!editing}
              className="rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
            />
            <div className="text-xs">
              <span className="font-semibold block text-zinc-900 dark:text-zinc-100">
                Willing to Relocate
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">Open to on-site moves</span>
            </div>
          </label>

          <label className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={pref.requiresSponsorship}
              onChange={(e) => updatePref({ ...pref, requiresSponsorship: e.target.checked })}
              disabled={!editing}
              className="rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
            />
            <div className="text-xs">
              <span className="font-semibold block text-zinc-900 dark:text-zinc-100">
                Visa Sponsorship
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">
                {pref.requiresSponsorship ? "Requires sponsorship" : "Will not require"}
              </span>
            </div>
          </label>

          <label className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(pref.willingToWorkNightShifts)}
              onChange={(e) => updatePref({ ...pref, willingToWorkNightShifts: e.target.checked })}
              disabled={!editing}
              className="rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
            />
            <div className="text-xs">
              <span className="font-semibold block text-zinc-900 dark:text-zinc-100">
                Night Shifts
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">
                {pref.willingToWorkNightShifts ? "Open to night shifts" : "Day shifts only"}
              </span>
            </div>
          </label>

          <label className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(pref.willingToTravel)}
              onChange={(e) => updatePref({ ...pref, willingToTravel: e.target.checked })}
              disabled={!editing}
              className="rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
            />
            <div className="text-xs">
              <span className="font-semibold block text-zinc-900 dark:text-zinc-100">
                Willing to Travel
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">
                {pref.willingToTravel ? "Available for travel" : "Minimal travel"}
              </span>
            </div>
          </label>
        </div>
      </CardContent>
    </Card>
  );
}

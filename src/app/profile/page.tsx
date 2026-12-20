"use client";

/**
 * /profile — Comprehensive Job Application Profile Management Page
 *
 * Organized into logical section tabs with:
 *  - Profile completion % + missing recommended fields indicator
 *  - Import Resume (PDF) with non-destructive merge review before saving
 *  - Export Profile (JSON), Save Profile, and Reset Profile with confirmation
 *  - Two-column live preview on desktop
 */

import React, { useState, useCallback, useRef } from "react";
import {
  Eye,
  EyeOff,
  RotateCcw,
  FileUp,
  Download,
  Save,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";
import { Toast } from "@/components/ui/Toast";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { PersonalInfoForm } from "@/components/profile/PersonalInfoForm";
import { ExperienceManager } from "@/components/profile/ExperienceManager";
import { EducationManager } from "@/components/profile/EducationManager";
import { SkillsManager } from "@/components/profile/SkillsManager";
import { ApplicationPreferencesForm } from "@/components/profile/ApplicationPreferencesForm";
import {
  AddressInfoForm,
  ProfessionalInfoForm,
  CompensationForm,
  EducationSummaryForm,
  TechnicalSkillsDetailForm,
  WorkAuthorizationForm,
  HRQuestionsForm,
  DocumentsChecklistForm,
} from "@/components/profile/ComprehensiveProfileSections";
import { ProfilePreview } from "@/components/profile/ProfilePreview";
import {
  useProfile,
  resetProfile,
  computeCompletion,
  getMissingRecommendedFields,
  setSetupCompleted,
} from "@/lib/storage/profileStorage";
import { validatePdfFile } from "@/lib/storage/resumeStorage";
import {
  extractTextFromPdfBuffer,
  parseResumeTextToProfile,
  mergeParsedProfile,
  type MergeProfileResult,
} from "@/lib/resume/resumeParser";
import { triggerBrowserDownload } from "@/utils/download";
import type {
  AddressInfo,
  CandidateProfile,
  CompensationInfo,
  DocumentNotesProfile,
  EducationSummary,
  HRQuestionsProfile,
  PersonalInfo,
  ProfessionalInfo,
  SocialLinks,
  TechnicalSkillsProfile,
  WorkAuthorizationDetails,
} from "@/types/profile";

type ProfileTab =
  | "all"
  | "personal"
  | "professional"
  | "education"
  | "preferences"
  | "questions";

const TABS: Array<{ id: ProfileTab; label: string }> = [
  { id: "all", label: "All Sections" },
  { id: "personal", label: "Personal & Address" },
  { id: "professional", label: "Professional & Salary" },
  { id: "education", label: "Education & Skills" },
  { id: "preferences", label: "Preferences & Work Auth" },
  { id: "questions", label: "HR Questions & Docs" },
];

function sectionToTab(section: string): ProfileTab {
  switch (section) {
    case "Personal":
    case "Address":
    case "Online Profiles":
      return "personal";
    case "Professional":
    case "Compensation":
      return "professional";
    case "Education":
    case "Skills":
      return "education";
    case "Work Auth":
      return "preferences";
    case "HR Questions":
      return "questions";
    default:
      return "all";
  }
}

export default function ProfilePage() {
  const [profile, setProfile] = useProfile();
  const [activeTab, setActiveTab] = useState<ProfileTab>("all");
  const [showPreview, setShowPreview] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [pendingMerge, setPendingMerge] = useState<{
    parsed: CandidateProfile;
    previewNonOverwrite: MergeProfileResult;
    previewOverwrite: MergeProfileResult;
  } | null>(null);
  const resumeInputRef = useRef<HTMLInputElement | null>(null);

  const completion = computeCompletion(profile);
  const missingFields = getMissingRecommendedFields(profile);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const persist = useCallback(
    (next: CandidateProfile, msg = "Profile saved & synced ✓") => {
      setProfile(next);
      showToast(msg);
    },
    [setProfile, showToast]
  );

  function handlePersonalSave(personal: PersonalInfo, social: SocialLinks) {
    persist({ ...profile, personal, social });
    if (personal.firstName.trim() && personal.email.trim()) {
      setSetupCompleted(true);
    }
  }

  function handleAddressSave(address: AddressInfo) {
    persist({
      ...profile,
      address,
      personal: {
        ...profile.personal,
        location:
          profile.personal.location ||
          [address.city, address.state, address.country].filter(Boolean).join(", "),
      },
    });
  }

  function handleProfessionalSave(professional: ProfessionalInfo) {
    persist({
      ...profile,
      professional,
      preferences: {
        ...profile.preferences,
        noticePeriod: professional.noticePeriod || profile.preferences.noticePeriod,
      },
    });
  }

  function handleCompensationSave(compensation: CompensationInfo) {
    persist({
      ...profile,
      compensation,
      preferences: {
        ...profile.preferences,
        desiredSalary:
          compensation.expectedSalary ||
          compensation.expectedCtc ||
          profile.preferences.desiredSalary,
        currency: compensation.salaryCurrency || profile.preferences.currency,
      },
    });
  }

  function handleExperienceChange(experience: CandidateProfile["experience"]) {
    persist({ ...profile, experience });
  }

  function handleEducationChange(education: CandidateProfile["education"]) {
    persist({ ...profile, education });
  }

  function handleEducationSummarySave(educationSummary: EducationSummary) {
    persist({ ...profile, educationSummary });
  }

  function handleSkillsChange(skills: string[]) {
    persist({ ...profile, skills });
  }

  function handleTechnicalSkillsSave(technicalSkills: TechnicalSkillsProfile) {
    const mergedSkills = Array.from(
      new Set([
        ...(profile.skills ?? []),
        ...technicalSkills.technicalSkills,
        ...technicalSkills.primarySkills,
        ...technicalSkills.secondarySkills,
        ...technicalSkills.programmingLanguages,
        ...technicalSkills.frameworks,
        ...technicalSkills.testingTools,
        ...technicalSkills.automationTestingTools,
        ...technicalSkills.apiTestingTools,
        ...technicalSkills.databaseSkills,
        ...technicalSkills.toolsAndTechnologies,
      ])
    );
    persist({ ...profile, technicalSkills, skills: mergedSkills });
  }

  function handlePreferencesSave(preferences: CandidateProfile["preferences"]) {
    persist({ ...profile, preferences });
  }

  function handleWorkAuthSave(workAuthorizationDetails: WorkAuthorizationDetails) {
    persist({
      ...profile,
      workAuthorizationDetails,
      preferences: {
        ...profile.preferences,
        workAuthorization:
          workAuthorizationDetails.workAuthorizationStatus ||
          profile.preferences.workAuthorization,
        requiresSponsorship: workAuthorizationDetails.requireVisaSponsorship,
      },
    });
  }

  function handleHrQuestionsSave(hrQuestions: HRQuestionsProfile) {
    persist({ ...profile, hrQuestions });
  }

  function handleDocumentsSave(documents: DocumentNotesProfile) {
    persist({ ...profile, documents });
  }

  function handleExport() {
    triggerBrowserDownload(
      `applymate-profile-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(profile, null, 2),
      "application/json"
    );
    showToast("Exported profile JSON locally ✓");
  }

  async function handleResumeSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const validation = validatePdfFile(file);
    if (!validation.valid) {
      setResumeError(validation.error ?? "Invalid PDF file.");
      return;
    }

    setResumeError(null);
    setResumeBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const rawText = await extractTextFromPdfBuffer(buffer);
      let parsed = parseResumeTextToProfile(rawText);

      if (rawText.trim().length > 40) {
        try {
          const res = await fetch("/api/ai/parse-resume", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: rawText }),
          });
          if (res.ok) {
            const data = (await res.json()) as { profile?: CandidateProfile };
            if (data.profile) parsed = data.profile;
          }
        } catch {
          // Local deterministic extraction remains active
        }
      }

      setPendingMerge({
        parsed,
        previewNonOverwrite: mergeParsedProfile(profile, parsed, false),
        previewOverwrite: mergeParsedProfile(profile, parsed, true),
      });
    } catch {
      setResumeError("Failed to read or parse PDF file.");
    } finally {
      setResumeBusy(false);
    }
  }

  function applyResumeMerge(overwriteExisting: boolean) {
    if (!pendingMerge) return;
    const result = overwriteExisting
      ? pendingMerge.previewOverwrite
      : pendingMerge.previewNonOverwrite;
    persist(
      result.profile,
      `Imported ${result.updatedFields.length} field group(s) from resume ✓`
    );
    if (result.profile.personal.firstName.trim() && result.profile.personal.email.trim()) {
      setSetupCompleted(true);
    }
    setPendingMerge(null);
  }

  function handleReset() {
    if (!resetConfirm) {
      setResetConfirm(true);
      setTimeout(() => setResetConfirm(false), 3500);
      return;
    }
    resetProfile();
    setResetConfirm(false);
    showToast("Profile reset to defaults ✓");
  }

  const showSection = (tab: ProfileTab) => activeTab === "all" || activeTab === tab;

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-200">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-zinc-200/80 dark:border-zinc-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            My Profile
          </h1>
          <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
            Complete job application profile — stored locally and synced automatically to the extension.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5">
            <div className="w-20">
              <ProgressBar value={completion} />
            </div>
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              {completion}% complete
            </span>
          </div>

          <input
            ref={resumeInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={handleResumeSelected}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={resumeBusy}
            onClick={() => resumeInputRef.current?.click()}
          >
            <FileUp size={14} />
            {resumeBusy ? "Parsing..." : "Import Resume"}
          </Button>

          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download size={14} />
            Export
          </Button>

          <Button
            size="sm"
            onClick={() => persist({ ...profile }, "Profile saved & synced ✓")}
          >
            <Save size={14} />
            Save Profile
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowPreview((v) => !v)}
            title={showPreview ? "Hide preview" : "Show preview"}
          >
            {showPreview ? <EyeOff size={15} /> : <Eye size={15} />}
            {showPreview ? "Hide preview" : "Preview"}
          </Button>

          <Button
            variant={resetConfirm ? "danger" : "ghost"}
            size="sm"
            onClick={handleReset}
            title="Reset to defaults"
          >
            <RotateCcw size={14} />
            {resetConfirm ? "Confirm reset?" : "Reset"}
          </Button>
        </div>
      </div>

      {/* Resume Import Error */}
      {resumeError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle size={15} />
          <span>{resumeError}</span>
        </div>
      )}

      {/* Resume Merge Review Banner */}
      {pendingMerge && (
        <Card className="border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Review Extracted Resume Data
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Found {pendingMerge.previewOverwrite.updatedFields.length} populated field group(s).{" "}
                  {pendingMerge.previewNonOverwrite.skippedFields.length > 0
                    ? `${pendingMerge.previewNonOverwrite.skippedFields.length} existing field(s) will be preserved unless you choose overwrite.`
                    : "Ready to populate into your profile."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => applyResumeMerge(false)}>
                  <CheckCircle2 size={14} />
                  Fill Blank Fields Only
                </Button>
                <Button size="sm" variant="outline" onClick={() => applyResumeMerge(true)}>
                  Overwrite Existing
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPendingMerge(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Missing Recommended Fields */}
      {missingFields.length > 0 && (
        <Card className="border-amber-200/80 dark:border-amber-900/40 bg-amber-50/30 dark:bg-amber-950/10">
          <CardContent className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                Missing Recommended Fields ({missingFields.length})
              </span>
              <span className="text-[11px] text-zinc-500">
                Click any item to jump to its section
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {missingFields.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(sectionToTab(item.section))}
                  className="text-left"
                >
                  <Badge variant="warning" className="cursor-pointer hover:opacity-80">
                    {item.section}: {item.label}
                  </Badge>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Section Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-200/80 dark:border-zinc-800 pb-3">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main layout: editor + optional preview */}
      <div
        className={`grid gap-6 ${
          showPreview ? "grid-cols-1 xl:grid-cols-[1fr_320px]" : "grid-cols-1"
        }`}
      >
        <div className="space-y-5">
          {showSection("personal") && (
            <>
              <PersonalInfoForm
                key={`personal-${profile.updatedAt}`}
                personal={profile.personal}
                social={profile.social}
                onSave={handlePersonalSave}
              />
              <AddressInfoForm
                key={`address-${profile.updatedAt}`}
                address={profile.address}
                onSave={handleAddressSave}
              />
            </>
          )}

          {showSection("professional") && (
            <>
              <ProfessionalInfoForm
                key={`prof-${profile.updatedAt}`}
                professional={profile.professional}
                onSave={handleProfessionalSave}
              />
              <CompensationForm
                key={`comp-${profile.updatedAt}`}
                compensation={profile.compensation}
                onSave={handleCompensationSave}
              />
              <ExperienceManager
                experiences={profile.experience}
                onChange={handleExperienceChange}
              />
            </>
          )}

          {showSection("education") && (
            <>
              <EducationSummaryForm
                key={`edusum-${profile.updatedAt}`}
                educationSummary={profile.educationSummary}
                onSave={handleEducationSummarySave}
              />
              <EducationManager
                education={profile.education}
                onChange={handleEducationChange}
              />
              <SkillsManager
                skills={profile.skills}
                onChange={handleSkillsChange}
              />
              <TechnicalSkillsDetailForm
                key={`techskills-${profile.updatedAt}`}
                technicalSkills={profile.technicalSkills}
                onSave={handleTechnicalSkillsSave}
              />
            </>
          )}

          {showSection("preferences") && (
            <>
              <ApplicationPreferencesForm
                key={`prefs-${profile.updatedAt}`}
                preferences={profile.preferences}
                onSave={handlePreferencesSave}
              />
              <WorkAuthorizationForm
                key={`workauth-${profile.updatedAt}`}
                details={profile.workAuthorizationDetails}
                onSave={handleWorkAuthSave}
              />
            </>
          )}

          {showSection("questions") && (
            <>
              <HRQuestionsForm
                key={`hrq-${profile.updatedAt}`}
                hrQuestions={profile.hrQuestions}
                onSave={handleHrQuestionsSave}
              />
              <DocumentsChecklistForm
                key={`docs-${profile.updatedAt}`}
                documents={profile.documents}
                onSave={handleDocumentsSave}
              />
            </>
          )}
        </div>

        {/* Preview column */}
        {showPreview && (
          <div className="hidden xl:block">
            <div className="sticky top-6">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 flex items-center gap-2">
                <Eye size={12} /> Live Preview
              </p>
              <ProfilePreview profile={profile} />
            </div>
          </div>
        )}
      </div>

      {/* Mobile preview */}
      {showPreview && (
        <div className="xl:hidden">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 flex items-center gap-2">
            <Eye size={12} /> Live Preview
          </p>
          <ProfilePreview profile={profile} />
        </div>
      )}

      <Toast show={Boolean(toastMsg)} message={toastMsg ?? ""} />
    </div>
  );
}

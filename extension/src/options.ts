/**
 * ApplyMate — Extension Offline Profile & Options Controller
 *
 * Allows editing, saving, importing from PDF resume, exporting JSON, and
 * resetting the complete CandidateProfile directly inside the extension.
 */

import type { CandidateProfile } from "../../src/types/profile";
import type {
  ExtensionSettings,
  GetProfileResMessage,
  GetSettingsResMessage,
  SaveProfileResMessage,
} from "./types";
import { EMPTY_PROFILE } from "../../src/lib/profile/defaultProfile";
import { sanitizeProfileData } from "../../src/lib/storage/sanitizer";
import {
  computeProfileCompletion,
  getMissingRecommendedFields,
} from "../../src/lib/profile/completion";
import {
  extractTextFromPdfBuffer,
  parseResumeTextToProfile,
  mergeParsedProfile,
} from "../../src/lib/resume/resumeParser";
import { hasPdfMagicBytes, validatePdfFile } from "../../src/lib/storage/resumeStorage";
import {
  DEFAULT_EXTENSION_SETTINGS,
  EXTERNAL_SETTINGS_KEY,
  normalizeExtensionSettings,
} from "./externalBridge";

const ext = (typeof browser !== "undefined" ? browser : chrome) as typeof chrome;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const formEl = $<HTMLFormElement>("opt-profile-form");
const compBar = $("opt-comp-bar");
const compPct = $("opt-comp-pct");
const statusBanner = $("opt-status-banner");
const mergeBanner = $("opt-merge-banner");
const missingBanner = $("opt-missing-banner");
const missingCountEl = $("opt-missing-count");
const missingChipsEl = $("opt-missing-chips");
const importResumeBtn = $<HTMLButtonElement>("opt-import-resume-btn");
const resumeFileInput = $<HTMLInputElement>("opt-resume-file");
const exportBtn = $<HTMLButtonElement>("opt-export-btn");
const editBtn = $<HTMLButtonElement>("opt-edit-btn");
const saveBtn = $<HTMLButtonElement>("opt-save-btn");
const resetBtn = $<HTMLButtonElement>("opt-reset-btn");
const tabsWrap = $("opt-tabs");

type TabId = "personal" | "professional" | "education" | "preferences" | "questions";

let currentTab: TabId = "personal";
let isEditing = false;
let resetArmed = false;
let profile: CandidateProfile = structuredClone(EMPTY_PROFILE);
let settings: ExtensionSettings = { ...DEFAULT_EXTENSION_SETTINGS };

function showBanner(msg: string): void {
  statusBanner.textContent = msg;
  statusBanner.classList.remove("hidden");
  setTimeout(() => statusBanner.classList.add("hidden"), 3000);
}

function getPathValue(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object") {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function setPathValue(obj: Record<string, unknown>, path: string, val: unknown): void {
  const parts = path.split(".");
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (!cur[key] || typeof cur[key] !== "object") cur[key] = {};
    cur = cur[key] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = val;
}

interface FieldDef {
  path: string;
  label: string;
  kind?: "text" | "date" | "number" | "textarea" | "checkbox" | "list";
  placeholder?: string;
  full?: boolean;
}

interface SectionDef {
  tab: TabId;
  title: string;
  subtitle: string;
  fields: FieldDef[];
}

const SECTIONS: SectionDef[] = [
  {
    tab: "personal",
    title: "Personal Information & Online Profiles",
    subtitle: "Identity, contact info, optional demographics, and social links.",
    fields: [
      { path: "personal.firstName", label: "First Name" },
      { path: "personal.middleName", label: "Middle Name" },
      { path: "personal.lastName", label: "Last Name" },
      { path: "personal.fullName", label: "Full Name" },
      { path: "personal.professionalTitle", label: "Professional Title" },
      { path: "personal.email", label: "Email" },
      { path: "personal.countryCode", label: "Country Code", placeholder: "+91" },
      { path: "personal.phone", label: "Phone Number" },
      { path: "personal.location", label: "Current Location" },
      { path: "personal.dateOfBirth", label: "Date of Birth", kind: "date" },
      { path: "personal.gender", label: "Gender" },
      { path: "personal.nationality", label: "Nationality" },
      { path: "personal.maritalStatus", label: "Marital Status" },
      { path: "social.linkedin", label: "LinkedIn URL" },
      { path: "social.github", label: "GitHub URL" },
      { path: "social.portfolio", label: "Portfolio URL" },
      { path: "social.personalWebsite", label: "Personal Website" },
      { path: "personal.bio", label: "Professional Bio", kind: "textarea", full: true },
    ],
  },
  {
    tab: "personal",
    title: "Address Information",
    subtitle: "Current and permanent residential address fields.",
    fields: [
      { path: "address.houseNumber", label: "House Number" },
      { path: "address.streetName", label: "Street Name" },
      { path: "address.city", label: "City" },
      { path: "address.state", label: "State" },
      { path: "address.country", label: "Country" },
      { path: "address.pinCode", label: "PIN Code" },
      { path: "address.currentAddress", label: "Current Address", full: true },
      { path: "address.permanentAddress", label: "Permanent Address", full: true },
      { path: "address.sameAsPermanent", label: "Same as Permanent Address", kind: "checkbox" },
    ],
  },
  {
    tab: "professional",
    title: "Professional Experience & Notice Period",
    subtitle: "Current/previous employment, experience duration, and joining dates.",
    fields: [
      { path: "professional.currentCompany", label: "Current Company" },
      { path: "professional.currentJobTitle", label: "Current Job Title" },
      { path: "professional.currentDesignation", label: "Current Designation" },
      { path: "professional.currentEmploymentStatus", label: "Current Employment Status" },
      { path: "professional.totalExperience", label: "Total Experience" },
      { path: "professional.relevantExperience", label: "Relevant Experience" },
      { path: "professional.experienceYears", label: "Experience (Years)", kind: "number" },
      { path: "professional.experienceMonths", label: "Experience (Months)", kind: "number" },
      { path: "professional.internshipExperience", label: "Internship Experience" },
      { path: "professional.previousCompany", label: "Previous Company" },
      { path: "professional.previousJobTitle", label: "Previous Job Title" },
      { path: "professional.noticePeriod", label: "Notice Period" },
      { path: "professional.noticePeriodDays", label: "Notice Period (Days)", kind: "number" },
      { path: "professional.availableToJoin", label: "Available to Join" },
      { path: "professional.expectedJoiningDate", label: "Expected Joining Date", kind: "date" },
      { path: "professional.lastWorkingDate", label: "Last Working Date", kind: "date" },
      { path: "professional.previousEmploymentDescription", label: "Previous Employment Description", kind: "textarea", full: true },
      { path: "professional.servingNoticePeriod", label: "Serving Notice Period", kind: "checkbox" },
      { path: "professional.immediateJoiner", label: "Immediate Joiner", kind: "checkbox" },
    ],
  },
  {
    tab: "professional",
    title: "Salary & Compensation",
    subtitle: "Current and expected CTC / salary details.",
    fields: [
      { path: "compensation.currentSalary", label: "Current Salary" },
      { path: "compensation.currentCtc", label: "Current CTC" },
      { path: "compensation.currentAnnualCtc", label: "Current Annual CTC" },
      { path: "compensation.currentMonthlySalary", label: "Current Monthly Salary" },
      { path: "compensation.expectedSalary", label: "Expected Salary" },
      { path: "compensation.expectedCtc", label: "Expected CTC" },
      { path: "compensation.expectedAnnualCtc", label: "Expected Annual CTC" },
      { path: "compensation.expectedMonthlySalary", label: "Expected Monthly Salary" },
      { path: "compensation.salaryCurrency", label: "Salary Currency" },
      { path: "compensation.salaryNegotiable", label: "Salary Negotiable", kind: "checkbox" },
    ],
  },
  {
    tab: "education",
    title: "Education Information",
    subtitle: "Academic degree, institution, passing years, CGPA/percentage, projects & certs.",
    fields: [
      { path: "educationSummary.highestQualification", label: "Highest Qualification" },
      { path: "educationSummary.degree", label: "Degree" },
      { path: "educationSummary.educationLevel", label: "Education Level" },
      { path: "educationSummary.fieldOfStudy", label: "Field of Study" },
      { path: "educationSummary.specialization", label: "Specialization" },
      { path: "educationSummary.collegeName", label: "College Name" },
      { path: "educationSummary.universityName", label: "University Name" },
      { path: "educationSummary.institutionName", label: "Institution Name" },
      { path: "educationSummary.graduationYear", label: "Graduation Year" },
      { path: "educationSummary.yearOfPassing", label: "Year of Passing" },
      { path: "educationSummary.educationStartYear", label: "Education Start Year" },
      { path: "educationSummary.educationEndYear", label: "Education End Year" },
      { path: "educationSummary.cgpa", label: "CGPA" },
      { path: "educationSummary.percentage", label: "Percentage" },
      { path: "educationSummary.academicProjects", label: "Academic Projects", kind: "textarea", full: true },
      { path: "educationSummary.certifications", label: "Certifications", kind: "textarea", full: true },
    ],
  },
  {
    tab: "education",
    title: "Technical Skills & Tool Experience",
    subtitle: "Comma-separated skills and tool-specific experience.",
    fields: [
      { path: "skills", label: "All Skills (comma-separated)", kind: "list", full: true },
      { path: "technicalSkills.primarySkills", label: "Primary Skills", kind: "list" },
      { path: "technicalSkills.secondarySkills", label: "Secondary Skills", kind: "list" },
      { path: "technicalSkills.programmingLanguages", label: "Programming Languages", kind: "list" },
      { path: "technicalSkills.frameworks", label: "Frameworks", kind: "list" },
      { path: "technicalSkills.testingTools", label: "Testing Tools", kind: "list" },
      { path: "technicalSkills.automationTestingTools", label: "Automation Testing Tools", kind: "list" },
      { path: "technicalSkills.apiTestingTools", label: "API Testing Tools", kind: "list" },
      { path: "technicalSkills.databaseSkills", label: "Database Skills", kind: "list" },
      { path: "technicalSkills.toolsAndTechnologies", label: "Tools & Technologies", kind: "list" },
      { path: "technicalSkills.manualTestingExperience", label: "Manual Testing Exp" },
      { path: "technicalSkills.automationTestingExperience", label: "Automation Testing Exp" },
      { path: "technicalSkills.apiTestingExperience", label: "API Testing Exp" },
      { path: "technicalSkills.seleniumExperience", label: "Selenium Experience" },
      { path: "technicalSkills.playwrightExperience", label: "Playwright Experience" },
      { path: "technicalSkills.cypressExperience", label: "Cypress Experience" },
      { path: "technicalSkills.sqlExperience", label: "SQL Experience" },
      { path: "technicalSkills.skillSummary", label: "Skill Summary", kind: "textarea", full: true },
    ],
  },
  {
    tab: "preferences",
    title: "Job Preferences & Work Authorization",
    subtitle: "Preferred roles, locations, shift/mode, visa, passport & verification.",
    fields: [
      { path: "preferences.preferredJobRole", label: "Preferred Job Role" },
      { path: "preferences.jobTitles", label: "Preferred Job Titles", kind: "list" },
      { path: "preferences.preferredLocations", label: "Preferred Locations", kind: "list" },
      { path: "preferences.currentLocation", label: "Current Location" },
      { path: "preferences.preferredWorkMode", label: "Work Mode (Remote/Hybrid/On-site)" },
      { path: "preferences.preferredShift", label: "Preferred Shift" },
      { path: "preferences.interviewAvailability", label: "Interview Availability" },
      { path: "preferences.workAuthorization", label: "Work Authorization" },
      { path: "workAuthorizationDetails.workAuthorizationStatus", label: "Work Auth Status" },
      { path: "workAuthorizationDetails.visaStatus", label: "Visa Status" },
      { path: "preferences.willingToRelocate", label: "Willing to Relocate", kind: "checkbox" },
      { path: "preferences.openToRemote", label: "Open to Remote", kind: "checkbox" },
      { path: "preferences.willingToWorkNightShifts", label: "Willing Night Shifts", kind: "checkbox" },
      { path: "preferences.willingToTravel", label: "Willing to Travel", kind: "checkbox" },
      { path: "workAuthorizationDetails.authorizedToWork", label: "Authorized to Work", kind: "checkbox" },
      { path: "workAuthorizationDetails.requireVisaSponsorship", label: "Require Visa Sponsorship", kind: "checkbox" },
      { path: "workAuthorizationDetails.validPassport", label: "Valid Passport", kind: "checkbox" },
      { path: "workAuthorizationDetails.willingToUndergoBackgroundVerification", label: "Background Verification OK", kind: "checkbox" },
    ],
  },
  {
    tab: "questions",
    title: "Application & HR Questions",
    subtitle: "Pre-written answers matched to common screening prompts.",
    fields: [
      { path: "hrQuestions.tellMeAboutYourself", label: "Tell Me About Yourself", kind: "textarea" },
      { path: "hrQuestions.professionalSummary", label: "Professional Summary", kind: "textarea" },
      { path: "hrQuestions.careerObjective", label: "Career Objective", kind: "textarea" },
      { path: "hrQuestions.whyShouldWeHireYou", label: "Why Should We Hire You?", kind: "textarea" },
      { path: "hrQuestions.whyInterestedInRole", label: "Why Interested in This Role?", kind: "textarea" },
      { path: "hrQuestions.whyJoinCompany", label: "Why Join Our Company?", kind: "textarea" },
      { path: "hrQuestions.whyLookingForChange", label: "Why Looking for a Job Change?", kind: "textarea" },
      { path: "hrQuestions.strengths", label: "Strengths", kind: "textarea" },
      { path: "hrQuestions.weaknesses", label: "Weaknesses", kind: "textarea" },
      { path: "hrQuestions.careerGoals", label: "Career Goals", kind: "textarea" },
      { path: "hrQuestions.greatestAchievement", label: "Greatest Achievement", kind: "textarea" },
      { path: "hrQuestions.relevantProjectExperience", label: "Relevant Project Experience", kind: "textarea" },
      { path: "hrQuestions.problemSolvingExperience", label: "Problem-Solving Experience", kind: "textarea" },
      { path: "hrQuestions.additionalInformation", label: "Additional Information", kind: "textarea" },
      { path: "hrQuestions.coverLetter", label: "Cover Letter", kind: "textarea" },
      { path: "hrQuestions.recruiterMessage", label: "Message to Recruiter", kind: "textarea" },
    ],
  },
  {
    tab: "questions",
    title: "Documents Checklist",
    subtitle: "Document reference links/notes (PDF binaries live in Dashboard IndexedDB).",
    fields: [
      { path: "documents.resume", label: "Resume Reference / Link" },
      { path: "documents.coverLetter", label: "Cover Letter Note / Link" },
      { path: "documents.profilePhoto", label: "Profile Photo URL" },
      { path: "documents.portfolio", label: "Portfolio Document" },
      { path: "documents.certificates", label: "Certificates" },
      { path: "documents.academicTranscript", label: "Academic Transcript" },
      { path: "documents.experienceLetter", label: "Experience Letter" },
      { path: "documents.payslip", label: "Payslip Note" },
      { path: "documents.otherDocuments", label: "Other Documents" },
    ],
  },
];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderCompletionAndMissing(): void {
  const pct = computeProfileCompletion(profile);
  compBar.style.width = `${pct}%`;
  compPct.textContent = `${pct}%`;

  const missing = getMissingRecommendedFields(profile);
  if (missing.length > 0) {
    missingBanner.classList.remove("hidden");
    missingCountEl.textContent = String(missing.length);
    missingChipsEl.innerHTML = missing
      .map(
        (m) =>
          `<button class="chip" type="button" data-jump="${escapeHtml(m.section)}">${escapeHtml(m.section)}: ${escapeHtml(m.label)}</button>`
      )
      .join("");
  } else {
    missingBanner.classList.add("hidden");
    missingChipsEl.innerHTML = "";
  }
}

function renderForm(): void {
  editBtn.classList.toggle("hidden", isEditing);
  saveBtn.classList.toggle("hidden", !isEditing);

  const visibleSections = SECTIONS.filter((s) => s.tab === currentTab);
  const parts: string[] = [];

  for (const sec of visibleSections) {
    const regularFields = sec.fields.filter((f) => f.kind !== "checkbox");
    const checkFields = sec.fields.filter((f) => f.kind === "checkbox");

    const regularHtml = regularFields
      .map((f) => {
        const raw = getPathValue(profile, f.path);
        const val =
          f.kind === "list"
            ? Array.isArray(raw)
              ? raw.join(", ")
              : ""
            : typeof raw === "string"
              ? raw
              : "";
        const disabledAttr = isEditing ? "" : "disabled";
        const cls = f.full ? "field full" : "field";
        if (f.kind === "textarea") {
          return `<div class="${cls}"><label>${escapeHtml(f.label)}</label><textarea data-path="${escapeHtml(f.path)}" data-kind="textarea" rows="3" ${disabledAttr}>${escapeHtml(val)}</textarea></div>`;
        }
        const typeAttr = f.kind === "date" ? "date" : f.kind === "number" ? "number" : "text";
        return `<div class="${cls}"><label>${escapeHtml(f.label)}</label><input type="${typeAttr}" data-path="${escapeHtml(f.path)}" data-kind="${f.kind ?? "text"}" value="${escapeHtml(val)}" placeholder="${escapeHtml(f.placeholder ?? "")}" ${disabledAttr} /></div>`;
      })
      .join("");

    const checkHtml =
      checkFields.length > 0
        ? `<div class="check-row">${checkFields
            .map((f) => {
              const checked = Boolean(getPathValue(profile, f.path));
              return `<label class="check-item"><input type="checkbox" data-path="${escapeHtml(f.path)}" data-kind="checkbox" ${checked ? "checked" : ""} ${isEditing ? "" : "disabled"} /> ${escapeHtml(f.label)}</label>`;
            })
            .join("")}</div>`
        : "";

    parts.push(`
      <div class="section-card">
        <div class="section-title">${escapeHtml(sec.title)}</div>
        <div class="section-sub">${escapeHtml(sec.subtitle)}</div>
        <div class="grid">${regularHtml}</div>
        ${checkHtml}
      </div>
    `);
  }

  if (currentTab === "preferences") {
    parts.push(`
      <div class="section-card">
        <div class="section-title">Extension Privacy Toggle</div>
        <div class="section-sub">Control whether personal demographic fields (DOB, Gender, Nationality, Marital Status, Valid Passport) are autofilled.</div>
        <label class="check-item">
          <input type="checkbox" id="opt-allow-demographics" ${settings.allowPersonalDemographics ? "checked" : ""} />
          Allow autofilling personal demographic fields when present in profile
        </label>
      </div>
    `);
  }

  formEl.innerHTML = parts.join("");
  renderCompletionAndMissing();
}

function syncDraftFromDom(): void {
  const clone = structuredClone(profile) as unknown as Record<string, unknown>;
  const controls = formEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-path]");
  controls.forEach((ctrl) => {
    const path = ctrl.dataset.path;
    const kind = ctrl.dataset.kind;
    if (!path) return;
    if (kind === "checkbox") {
      setPathValue(clone, path, (ctrl as HTMLInputElement).checked);
    } else if (kind === "list") {
      const items = ctrl.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      setPathValue(clone, path, items);
    } else {
      setPathValue(clone, path, ctrl.value);
    }
  });

  // Keep synced mirror fields coherent
  const next = sanitizeProfileData(clone).profile;
  if (next.preferences && next.workAuthorizationDetails) {
    next.preferences.workAuthorization =
      next.workAuthorizationDetails.workAuthorizationStatus || next.preferences.workAuthorization;
    next.preferences.requiresSponsorship = next.workAuthorizationDetails.requireVisaSponsorship;
  }
  if (next.preferences && next.compensation) {
    next.preferences.desiredSalary =
      next.compensation.expectedSalary ||
      next.compensation.expectedCtc ||
      next.preferences.desiredSalary;
    next.preferences.currency = next.compensation.salaryCurrency || next.preferences.currency;
  }
  if (next.preferences && next.professional) {
    next.preferences.noticePeriod =
      next.professional.noticePeriod || next.preferences.noticePeriod;
  }
  profile = next;
}

async function persistProfile(): Promise<void> {
  profile.updatedAt = new Date().toISOString();
  try {
    const res = (await ext.runtime.sendMessage({
      type: "SAVE_PROFILE",
      payload: profile,
    })) as SaveProfileResMessage;
    if (res?.type === "SAVE_PROFILE_RES" && res.payload?.success) {
      showBanner("Profile saved to extension storage ✓");
      renderCompletionAndMissing();
      return;
    }
  } catch {}
  await ext.storage?.local?.set({ applymate_profile: profile });
  showBanner("Profile saved locally ✓");
  renderCompletionAndMissing();
}

async function boot(): Promise<void> {
  try {
    const [pRes, sRes] = await Promise.all([
      ext.runtime.sendMessage({ type: "GET_PROFILE" }) as Promise<GetProfileResMessage>,
      ext.runtime.sendMessage({ type: "GET_SETTINGS" }) as Promise<GetSettingsResMessage>,
    ]);
    if (pRes?.payload) {
      profile = sanitizeProfileData(pRes.payload).profile;
    }
    if (sRes?.payload) {
      settings = normalizeExtensionSettings(sRes.payload);
    }
  } catch {}
  renderForm();
}

tabsWrap.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".tab-btn");
  if (!btn?.dataset.tab) return;
  if (isEditing) syncDraftFromDom();
  currentTab = btn.dataset.tab as TabId;
  tabsWrap.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  renderForm();
});

missingChipsEl.addEventListener("click", (e) => {
  const chip = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-jump]");
  if (!chip?.dataset.jump) return;
  const sec = chip.dataset.jump;
  const target: TabId =
    sec === "Personal" || sec === "Address" || sec === "Online Profiles"
      ? "personal"
      : sec === "Professional" || sec === "Compensation"
        ? "professional"
        : sec === "Education" || sec === "Skills"
          ? "education"
          : sec === "Work Auth"
            ? "preferences"
            : "questions";
  if (isEditing) syncDraftFromDom();
  currentTab = target;
  tabsWrap.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", (b as HTMLElement).dataset.tab === target);
  });
  renderForm();
});

editBtn.addEventListener("click", () => {
  isEditing = true;
  renderForm();
});

saveBtn.addEventListener("click", async () => {
  syncDraftFromDom();
  isEditing = false;
  await persistProfile();
  renderForm();
});

exportBtn.addEventListener("click", () => {
  if (isEditing) syncDraftFromDom();
  const blob = new Blob([JSON.stringify(profile, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `applymate-profile-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showBanner("Exported profile JSON ✓");
});

resetBtn.addEventListener("click", async () => {
  if (!resetArmed) {
    resetArmed = true;
    resetBtn.textContent = "Confirm Reset?";
    setTimeout(() => {
      resetArmed = false;
      resetBtn.textContent = "Reset";
    }, 3500);
    return;
  }
  resetArmed = false;
  resetBtn.textContent = "Reset";
  profile = structuredClone(EMPTY_PROFILE);
  isEditing = false;
  await persistProfile();
  renderForm();
});

importResumeBtn.addEventListener("click", () => resumeFileInput.click());

resumeFileInput.addEventListener("change", async () => {
  const file = resumeFileInput.files?.[0];
  resumeFileInput.value = "";
  if (!file) return;
  const check = validatePdfFile(file);
  if (!check.valid) {
    showBanner(check.error ?? "Only valid PDF files under 10 MB are supported.");
    return;
  }
  try {
    const buffer = await file.arrayBuffer();
    if (!hasPdfMagicBytes(buffer)) {
      showBanner("Selected file does not contain a valid PDF header.");
      return;
    }
    const text = await extractTextFromPdfBuffer(buffer);
    const parsed = parseResumeTextToProfile(text);
    const nonOverwrite = mergeParsedProfile(profile, parsed, false);
    const overwrite = mergeParsedProfile(profile, parsed, true);

    mergeBanner.classList.remove("hidden");
    mergeBanner.innerHTML = `
      <strong>Resume parsed (${escapeHtml(file.name)}):</strong>
      Found ${overwrite.updatedFields.length} field group(s).
      <button class="btn primary" type="button" id="opt-merge-safe" style="margin-left:8px">Fill Blank Fields Only</button>
      <button class="btn" type="button" id="opt-merge-all" style="margin-left:4px">Overwrite Existing</button>
      <button class="btn" type="button" id="opt-merge-cancel" style="margin-left:4px">Cancel</button>
    `;
    $("opt-merge-safe").addEventListener("click", async () => {
      profile = nonOverwrite.profile;
      mergeBanner.classList.add("hidden");
      await persistProfile();
      renderForm();
    });
    $("opt-merge-all").addEventListener("click", async () => {
      profile = overwrite.profile;
      mergeBanner.classList.add("hidden");
      await persistProfile();
      renderForm();
    });
    $("opt-merge-cancel").addEventListener("click", () => {
      mergeBanner.classList.add("hidden");
    });
  } catch {
    showBanner("Could not parse the selected PDF file.");
  }
});

formEl.addEventListener("change", async (e) => {
  const target = e.target as HTMLInputElement;
  if (target?.id === "opt-allow-demographics") {
    settings = {
      ...settings,
      allowPersonalDemographics: target.checked,
      updatedAt: new Date().toISOString(),
    };
    try {
      await ext.runtime.sendMessage({
        type: "SETTINGS_SYNC_PUSH",
        payload: settings,
      });
    } catch {
      await ext.storage?.local?.set({ [EXTERNAL_SETTINGS_KEY]: settings });
    }
    showBanner("Extension demographic autofill preference saved ✓");
  }
});

void boot();

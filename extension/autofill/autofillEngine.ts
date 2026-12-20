/**
 * ApplyMate — Reusable One-Click Autofill Engine (v2)
 *
 * Connects the Form Detection Engine (`fieldClassifier.ts`) with the candidate's
 * saved profile (`browser.storage.local` / `DEFAULT_PROFILE`).
 *
 * Features & Safety Guards:
 *  - Fills ONLY empty fields (preserves existing user-entered values).
 *  - Skips low-confidence (< 0.70) and ambiguous fields, flagging them for manual attention.
 *  - Never fills salary or notice period unless explicitly configured.
 *  - Never fills demographic fields or clicks submit buttons.
 *  - Visual feedback: green (filled), neutral slate (skipped), red (error/failed).
 *  - Detailed review items (`fields[]`) + summary counts.
 *  - Single-field manual fill (`fillSingleField`), Undo (`undoLastAutofill`),
 *    and duplicate autofill prevention (`resetAutofillState`).
 */

import type { CandidateProfile } from "../../src/types/profile.ts";
import { DEFAULT_PROFILE } from "../../src/lib/profile/defaultProfile.ts";
import type {
  JobPlatform,
  SemanticFieldType,
  ClassifiedFieldInfo,
  AutofillFieldResult,
  AutofillExecutionResult,
  AutofillSummary,
  FieldReviewItem,
  UndoAutofillResult,
  FillSingleFieldResult,
} from "../src/types.ts";
import { detectJobPlatform } from "../src/detector.ts";
 import { queryFormControlsIncludingShadowDom } from "./fieldClassifier.ts";
import { classifyFieldForPlatform, getSiteAdapter } from "./siteAdapters.ts";

export const PROFILE_STORAGE_KEY = "applymate_profile";
export const MIN_AUTOFILL_CONFIDENCE = 0.70;

const DEFAULT_UNCONFIGURED_NOTICE = "Available immediately / 2 weeks";
const DEFAULT_UNCONFIGURED_SALARY = "Competitive";

export type HighlightKind = "success" | "skipped" | "error";

export interface AutofillOptions {
  /** Override root DOM node to scan (defaults to site adapter root or `document`) */
  root?: Document | HTMLElement;
  /** Override detected platform (useful in tests) */
  platform?: JobPlatform;
  /** Allow filling default noticePeriod/desiredSalary placeholders (default: false) */
  allowDefaultPreferences?: boolean;
  /** Allow filling personal demographic fields (DOB, gender, nationality, maritalStatus, passport) */
  allowPersonalDemographics?: boolean;
  /** Allow classifying and filling radio buttons and checkboxes (default: true in executeAutofill) */
  allowRadioCheckbox?: boolean;
  /** Bypass duplicate-autofill guard (e.g. after explicit rerun) */
  force?: boolean;
}

export interface UnmatchedFieldDetail {
  label: string;
  name: string;
  id: string;
  inputType: string;
}

export interface AutofillExecutionResultExtended extends AutofillExecutionResult {
  unmatchedCount?: number;
  unavailableCount?: number;
  unmatchedFields?: UnmatchedFieldDetail[];
  debugLogs?: string[];
}

// ─── Module-level state for Undo, Manual Fill, & Duplicate Prevention ────────

interface UndoEntry {
  element: HTMLElement;
  tag: string;
  inputType: string;
  prevValue: string;
  prevChecked: boolean;
  prevSelectedIndex: number;
}

interface RegisteredField {
  element: HTMLElement;
  classification: ClassifiedFieldInfo;
  reviewItem: FieldReviewItem;
}

const scannedFieldRegistry = new Map<string, RegisteredField>();
const originalStyleMap = new WeakMap<
  HTMLElement,
  { outline: string; boxShadow: string; transition: string }
>();

let undoStack: UndoEntry[] = [];
let isAutofillRunning = false;
let lastAutofilledRoot: Document | HTMLElement | null = null;
let lastExecutionResult: AutofillExecutionResult | null = null;

/**
 * Clears duplicate-autofill lock & field registry (called on Undo or Rerun Detection).
 */
export function resetAutofillState(): void {
  lastAutofilledRoot = null;
  lastExecutionResult = null;
  scannedFieldRegistry.clear();
}

export function canUndoAutofill(): boolean {
  return undoStack.length > 0;
}

// ─── Storage ─────────────────────────────────────────────────────────────────

/**
 * Loads the candidate's saved profile from extension storage (`browser.storage.local`
 * or `chrome.storage.local`), falling back to `DEFAULT_PROFILE`.
 */
export async function loadSavedProfile(): Promise<CandidateProfile> {
  try {
    const ext =
      typeof browser !== "undefined"
        ? browser
        : typeof chrome !== "undefined"
          ? chrome
          : null;

    if (ext?.storage?.local) {
      const data = await ext.storage.local.get(PROFILE_STORAGE_KEY);
      const saved = data?.[PROFILE_STORAGE_KEY] as CandidateProfile | undefined;
      if (saved && saved.personal && saved.personal.email) {
        return saved;
      }
    }
  } catch {
    // Fallback to DEFAULT_PROFILE if storage is unavailable
  }
  return DEFAULT_PROFILE;
}

// ─── DOM Helpers ─────────────────────────────────────────────────────────────

/**
 * Sets native value using element prototype descriptor so React 18/19, Vue,
 * Angular, and Formik controlled inputs detect the programmatic change.
 */
export function setNativeValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string
): void {
  const valueSetter = Object.getOwnPropertyDescriptor(element, "value")?.set;
  const prototype = Object.getPrototypeOf(element);
  const prototypeValueSetter = prototype
    ? Object.getOwnPropertyDescriptor(prototype, "value")?.set
    : undefined;

  if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
    prototypeValueSetter.call(element, value);
  } else if (valueSetter) {
    valueSetter.call(element, value);
  } else {
    element.value = value;
  }
}

export interface SelectOptionLike {
  text: string;
  value: string;
  disabled?: boolean;
}

export interface SelectElementLike {
  options: ArrayLike<SelectOptionLike>;
  selectedIndex?: number;
}

function isPlaceholderOption(opt: SelectOptionLike | undefined): boolean {
  if (!opt) return true;
  const val = (opt.value ?? "").trim();
  const text = (opt.text ?? "").toLowerCase().trim();
  if (val === "") return true;
  return /^(select|choose|pick|--|please\s+select)/.test(text);
}

/**
 * Intelligently finds and selects an <option> in an HTMLSelectElement.
 */
export function selectBestOption(
  selectEl: HTMLSelectElement | SelectElementLike,
  targetValue: string
): boolean {
  const lowerTarget = targetValue.toLowerCase().trim();
  if (!lowerTarget) return false;

  const options = Array.from(selectEl.options);

  // 1. Exact match on option text or value
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    if (opt.disabled) continue;
    const text = opt.text.toLowerCase().trim();
    const val = opt.value.toLowerCase().trim();
    if (text === lowerTarget || val === lowerTarget) {
      selectEl.selectedIndex = i;
      return true;
    }
  }

  // 2. "Fresher" normalisation
  if (lowerTarget === "fresher" || lowerTarget === "0") {
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      if (opt.disabled) continue;
      const text = opt.text.toLowerCase().trim();
      if (
        text.includes("fresher") ||
        text.includes("0-1") ||
        text.includes("less than 1") ||
        text.includes("no experience")
      ) {
        selectEl.selectedIndex = i;
        return true;
      }
    }
  }

  // 3. Numeric year matching
  const numMatch = lowerTarget.match(/^(\d+)$/);
  if (numMatch) {
    const targetNum = parseInt(numMatch[1], 10);
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      if (opt.disabled) continue;
      const text = opt.text.toLowerCase().trim();
      const rangeMatch = text.match(/(\d+)\s*[-–]\s*(\d+)/);
      if (rangeMatch) {
        const lo = parseInt(rangeMatch[1], 10);
        const hi = parseInt(rangeMatch[2], 10);
        if (targetNum >= lo && targetNum <= hi) {
          selectEl.selectedIndex = i;
          return true;
        }
      }
      const singleMatch = text.match(/^(\d+)\s*(years?|yrs?|\+)/);
      if (singleMatch && parseInt(singleMatch[1], 10) === targetNum) {
        selectEl.selectedIndex = i;
        return true;
      }
    }
  }

  // 4. Substring / keyword match
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    if (opt.disabled || isPlaceholderOption(opt)) continue;
    const text = opt.text.toLowerCase().trim();
    const val = opt.value.toLowerCase().trim();
    if (
      (text && (text.includes(lowerTarget) || lowerTarget.includes(text))) ||
      (val && (val.includes(lowerTarget) || lowerTarget.includes(val)))
    ) {
      selectEl.selectedIndex = i;
      return true;
    }
  }

  return false;
}

/**
 * Dispatches focus, input, change, and blur events so frameworks and native
 * validation respond naturally without bypassing form validation.
 */
export function dispatchInputEvents(el: HTMLElement): void {
  if (typeof el.dispatchEvent !== "function" || typeof Event === "undefined") return;
  el.dispatchEvent(new Event("focus", { bubbles: true }));
  el.dispatchEvent(new Event("input", { bubbles: true, cancelable: true }));
  el.dispatchEvent(new Event("change", { bubbles: true, cancelable: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true }));
}

const HIGHLIGHT_STYLES: Record<HighlightKind, { outline: string; boxShadow: string }> = {
  success: {
    outline: "2px solid #10b981",
    boxShadow: "0 0 0 3px rgba(16, 185, 129, 0.25)",
  },
  skipped: {
    outline: "2px solid #94a3b8",
    boxShadow: "0 0 0 3px rgba(148, 163, 184, 0.18)",
  },
  error: {
    outline: "2px solid #ef4444",
    boxShadow: "0 0 0 3px rgba(239, 68, 68, 0.22)",
  },
};

/**
 * Visually highlights a field based on outcome:
 *  - "success": green (#10b981)
 *  - "skipped": neutral slate (#94a3b8)
 *  - "error":   red (#ef4444)
 */
export function highlightField(el: HTMLElement, kind: HighlightKind): void {
  if (!el.style) return;
  if (!originalStyleMap.has(el)) {
    originalStyleMap.set(el, {
      outline: el.style.outline,
      boxShadow: el.style.boxShadow,
      transition: el.style.transition,
    });
  }

  const palette = HIGHLIGHT_STYLES[kind];
  el.style.transition = "outline 0.2s ease, box-shadow 0.2s ease";
  el.style.outline = palette.outline;
  el.style.boxShadow = palette.boxShadow;
}

export function clearFieldHighlight(el: HTMLElement): void {
  if (!el.style) return;
  const orig = originalStyleMap.get(el);
  if (orig) {
    el.style.outline = orig.outline;
    el.style.boxShadow = orig.boxShadow;
    el.style.transition = orig.transition;
    originalStyleMap.delete(el);
  } else {
    el.style.outline = "";
    el.style.boxShadow = "";
  }
}

/** Backward-compatible alias */
export function highlightFilledField(el: HTMLElement): void {
  highlightField(el, "success");
}

/**
 * Checks whether a form control is empty and eligible to be filled.
 */
export function isFieldEmpty(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
): boolean {
  const tag = (el.tagName || "").toUpperCase();
  const inputType = ((el as HTMLInputElement).type || "").toLowerCase();
  if (tag === "SELECT") {
    const selectEl = el as HTMLSelectElement;
    const idx = selectEl.selectedIndex ?? -1;
    if (idx < 0) return true;
    const currentOpt = selectEl.options?.[idx];
    return isPlaceholderOption(currentOpt);
  }
  if (inputType === "checkbox" || inputType === "radio") {
    return !(el as HTMLInputElement).checked;
  }
  const val = (el as HTMLInputElement | HTMLTextAreaElement).value ?? "";
  return val.trim().length === 0;
}

function normalizeBooleanAnswer(value: string): boolean | null {
  const v = value.toLowerCase().trim();
  if (/^(true|yes|y|1|checked|agree|authorized|immediate|immediately)$/.test(v)) {
    return true;
  }
  if (/^(false|no|n|0|unchecked|disagree)$/.test(v)) {
    return false;
  }
  return null;
}

function formatValueForControl(
  el: HTMLInputElement | HTMLTextAreaElement,
  rawValue: string
): string {
  const inputType = ((el as HTMLInputElement).type || "text").toLowerCase();
  if (inputType === "number") {
    const match = rawValue.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    return match ? match[0] : rawValue;
  }
  if (inputType === "date") {
    const trimmed = rawValue.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    if (/^\d{4}-\d{2}$/.test(trimmed)) return `${trimmed}-01`;
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString().slice(0, 10);
    }
  }
  return rawValue;
}

function readRadioOptionLabel(radio: HTMLInputElement): string {
  const parts: string[] = [];
  const aria = radio.getAttribute?.("aria-label");
  if (aria) parts.push(aria);
  const id = radio.id || radio.getAttribute?.("id") || "";
  if (id && typeof document !== "undefined" && typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    try {
      const assoc = document.querySelector?.<HTMLLabelElement>(`label[for="${CSS.escape(id)}"]`);
      if (assoc?.textContent) parts.push(assoc.textContent);
    } catch {}
  }
  const wrapping = typeof radio.closest === "function" ? radio.closest("label") : null;
  if (wrapping?.textContent) parts.push(wrapping.textContent);
  if (radio.value) parts.push(radio.value);
  return parts.join(" ").toLowerCase().trim();
}

function doesRadioMatchValue(radio: HTMLInputElement, targetValue: string): boolean {
  const target = targetValue.toLowerCase().trim();
  const val = (radio.value ?? "").toLowerCase().trim();
  const labelText = readRadioOptionLabel(radio);

  if (val && val === target) return true;
  if (labelText && (labelText === target || labelText.includes(target))) return true;

  const boolTarget = normalizeBooleanAnswer(target);
  if (boolTarget !== null) {
    if (boolTarget && /\b(yes|true|y|1)\b/i.test(`${val} ${labelText}`)) return true;
    if (!boolTarget && /\b(no|false|n|0)\b/i.test(`${val} ${labelText}`)) return true;
  }
  return false;
}

function computeTotalMonthsFromExperience(profile: CandidateProfile): number {
  return profile.experience.reduce((acc, job) => {
    if (!job.startDate) return acc;
    const start = new Date(job.startDate);
    const end = job.endDate ? new Date(job.endDate) : new Date();
    const diff =
      (end.getFullYear() - start.getFullYear()) * 12 +
      (end.getMonth() - start.getMonth());
    return acc + Math.max(0, diff);
  }, 0);
}

/**
 * Resolves the candidate profile value for a semantic field type.
 */
export function resolveValueForField(
  type: SemanticFieldType,
  profile: CandidateProfile,
  options: AutofillOptions = {}
): string | null {
  const {
    personal,
    social,
    experience,
    education,
    preferences,
    skills,
    address,
    professional,
    compensation,
    educationSummary,
    technicalSkills,
    workAuthorizationDetails,
    hrQuestions,
  } = profile;

  const locParts = (personal.location || preferences.currentLocation || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  const nonEmpty = (val?: string | null): string | null =>
    val && val.trim() ? val.trim() : null;

  const allSkillsList = Array.from(
    new Set([
      ...(skills ?? []),
      ...(technicalSkills?.technicalSkills ?? []),
      ...(technicalSkills?.primarySkills ?? []),
      ...(technicalSkills?.secondarySkills ?? []),
    ])
  );

  switch (type) {
    // ── Personal ──────────────────────────────────────────────────────────
    case "fullName":
      return (
        nonEmpty(personal.fullName) ??
        (nonEmpty(
          [personal.firstName, personal.middleName, personal.lastName]
            .filter((s) => Boolean(s && s.trim()))
            .join(" ")
        ) ||
          null)
      );
    case "firstName":
      return nonEmpty(personal.firstName);
    case "middleName":
      return nonEmpty(personal.middleName);
    case "lastName":
      return nonEmpty(personal.lastName);
    case "email":
      return nonEmpty(personal.email);
    case "phone":
      return nonEmpty(personal.phone);
    case "countryCode":
      return nonEmpty(personal.countryCode);
    case "dateOfBirth":
      return nonEmpty(personal.dateOfBirth);
    case "gender":
      return nonEmpty(personal.gender);
    case "nationality":
      return nonEmpty(personal.nationality);
    case "maritalStatus":
      return nonEmpty(personal.maritalStatus);

    // ── Location & Address ────────────────────────────────────────────────
    case "location":
      return (
        nonEmpty(preferences.currentLocation) ??
        nonEmpty(personal.location) ??
        nonEmpty(address?.currentAddress)
      );
    case "city":
      return nonEmpty(address?.city) ?? (locParts[0] || null);
    case "state":
      return (
        nonEmpty(address?.state) ??
        (locParts.length >= 3 ? locParts[locParts.length - 2] : null)
      );
    case "country":
      return (
        nonEmpty(address?.country) ??
        (locParts.length >= 2 ? locParts[locParts.length - 1] : null)
      );
    case "postalCode":
      return nonEmpty(address?.pinCode);
    case "currentAddress":
      return nonEmpty(address?.currentAddress);
    case "permanentAddress":
      return address?.sameAsPermanent
        ? nonEmpty(address.currentAddress)
        : nonEmpty(address?.permanentAddress);
    case "houseNumber":
      return nonEmpty(address?.houseNumber);
    case "streetName":
      return nonEmpty(address?.streetName);
    case "sameAsPermanent":
      return address?.sameAsPermanent !== undefined ? String(address.sameAsPermanent) : null;

    // ── Professional ──────────────────────────────────────────────────────
    case "currentCompany": {
      const currentJob = experience.find((e) => e.current) ?? experience[0];
      return nonEmpty(professional?.currentCompany) ?? nonEmpty(currentJob?.company);
    }
    case "previousCompany": {
      const prevJob = experience.find((e) => !e.current) ?? experience[1];
      return nonEmpty(professional?.previousCompany) ?? nonEmpty(prevJob?.company);
    }
    case "currentTitle":
      return nonEmpty(professional?.currentJobTitle) ?? nonEmpty(personal.professionalTitle);
    case "currentDesignation":
      return (
        nonEmpty(professional?.currentDesignation) ??
        nonEmpty(professional?.currentJobTitle) ??
        nonEmpty(personal.professionalTitle)
      );
    case "currentEmploymentStatus":
      return nonEmpty(professional?.currentEmploymentStatus);
    case "previousJobTitle": {
      const prevJob = experience.find((e) => !e.current) ?? experience[1];
      return nonEmpty(professional?.previousJobTitle) ?? nonEmpty(prevJob?.role);
    }
    case "previousEmploymentDescription": {
      const prevJob = experience.find((e) => !e.current) ?? experience[1];
      return (
        nonEmpty(professional?.previousEmploymentDescription) ??
        nonEmpty(prevJob?.description)
      );
    }
    case "experience": {
      if (nonEmpty(professional?.totalExperience)) return professional!.totalExperience;
      if (nonEmpty(professional?.experienceYears)) return professional!.experienceYears;
      const totalMonths = computeTotalMonthsFromExperience(profile);
      const totalYears = Math.round(totalMonths / 12);
      if (totalYears === 0) return "Fresher";
      if (totalYears === 1) return "1";
      if (totalYears <= 2) return "2";
      if (totalYears <= 3) return "3";
      if (totalYears <= 5) return "5";
      return String(totalYears);
    }
    case "relevantExperience":
      return nonEmpty(professional?.relevantExperience) ?? nonEmpty(professional?.totalExperience);
    case "experienceYears": {
      if (nonEmpty(professional?.experienceYears)) return professional!.experienceYears;
      const totalMonths = computeTotalMonthsFromExperience(profile);
      return experience.length > 0 ? String(Math.floor(totalMonths / 12)) : null;
    }
    case "experienceMonths": {
      if (nonEmpty(professional?.experienceMonths)) return professional!.experienceMonths;
      const totalMonths = computeTotalMonthsFromExperience(profile);
      return experience.length > 0 ? String(totalMonths % 12) : null;
    }
    case "internshipExperience":
      return nonEmpty(professional?.internshipExperience);

    // ── Social / Online Links ─────────────────────────────────────────────
    case "resumeLink":
      return (
        nonEmpty(profile.documents?.resume) ??
        (nonEmpty(social.linkedin) || nonEmpty(social.portfolio))
      );
    case "linkedin":
      return nonEmpty(social.linkedin);
    case "github":
      return nonEmpty(social.github);
    case "portfolio":
      return nonEmpty(social.portfolio) ?? nonEmpty(social.github);
    case "personalWebsite":
      return nonEmpty(social.personalWebsite) ?? nonEmpty(social.portfolio);

    // ── Bio & Skills ──────────────────────────────────────────────────────
    case "bio":
      return nonEmpty(personal.bio) ?? nonEmpty(hrQuestions?.professionalSummary);
    case "skills":
      return allSkillsList.length > 0 ? allSkillsList.join(", ") : null;
    case "primarySkills":
      return technicalSkills?.primarySkills?.length
        ? technicalSkills.primarySkills.join(", ")
        : allSkillsList.length > 0
          ? allSkillsList.slice(0, 6).join(", ")
          : null;
    case "secondarySkills":
      return technicalSkills?.secondarySkills?.length
        ? technicalSkills.secondarySkills.join(", ")
        : null;
    case "programmingLanguages":
      return technicalSkills?.programmingLanguages?.length
        ? technicalSkills.programmingLanguages.join(", ")
        : null;
    case "frameworks":
      return technicalSkills?.frameworks?.length
        ? technicalSkills.frameworks.join(", ")
        : null;
    case "testingTools":
      return technicalSkills?.testingTools?.length
        ? technicalSkills.testingTools.join(", ")
        : null;
    case "automationTestingTools":
      return technicalSkills?.automationTestingTools?.length
        ? technicalSkills.automationTestingTools.join(", ")
        : null;
    case "apiTestingTools":
      return technicalSkills?.apiTestingTools?.length
        ? technicalSkills.apiTestingTools.join(", ")
        : null;
    case "databaseSkills":
      return technicalSkills?.databaseSkills?.length
        ? technicalSkills.databaseSkills.join(", ")
        : null;
    case "manualTestingExperience":
      return nonEmpty(technicalSkills?.manualTestingExperience);
    case "automationTestingExperience":
      return nonEmpty(technicalSkills?.automationTestingExperience);
    case "apiTestingExperience":
      return nonEmpty(technicalSkills?.apiTestingExperience);
    case "seleniumExperience":
      return nonEmpty(technicalSkills?.seleniumExperience);
    case "playwrightExperience":
      return nonEmpty(technicalSkills?.playwrightExperience);
    case "cypressExperience":
      return nonEmpty(technicalSkills?.cypressExperience);
    case "sqlExperience":
      return nonEmpty(technicalSkills?.sqlExperience);
    case "skillSummary":
      return nonEmpty(technicalSkills?.skillSummary) ?? (allSkillsList.length ? allSkillsList.join(", ") : null);

    // ── Education ─────────────────────────────────────────────────────────
    case "highestQualification":
      return nonEmpty(educationSummary?.highestQualification) ?? nonEmpty(educationSummary?.degree) ?? nonEmpty(education[0]?.degree);
    case "educationDegree":
      return nonEmpty(educationSummary?.degree) ?? nonEmpty(education[0]?.degree);
    case "educationLevel":
      return nonEmpty(educationSummary?.educationLevel) ?? nonEmpty(education[0]?.educationLevel);
    case "fieldOfStudy":
      return nonEmpty(educationSummary?.fieldOfStudy) ?? nonEmpty(education[0]?.fieldOfStudy);
    case "specialization":
      return nonEmpty(educationSummary?.specialization) ?? nonEmpty(education[0]?.specialization);
    case "educationSchool":
      return (
        nonEmpty(educationSummary?.institutionName) ??
        nonEmpty(educationSummary?.collegeName) ??
        nonEmpty(education[0]?.institution)
      );
    case "collegeName":
      return (
        nonEmpty(educationSummary?.collegeName) ??
        nonEmpty(education[0]?.collegeName) ??
        nonEmpty(education[0]?.institution)
      );
    case "universityName":
      return (
        nonEmpty(educationSummary?.universityName) ??
        nonEmpty(education[0]?.universityName) ??
        nonEmpty(education[0]?.institution)
      );
    case "educationStartYear":
      return (
        nonEmpty(educationSummary?.educationStartYear) ??
        (education[0]?.startDate ? education[0].startDate.slice(0, 4) : null)
      );
    case "educationGradYear":
      return (
        nonEmpty(educationSummary?.graduationYear) ??
        nonEmpty(educationSummary?.yearOfPassing) ??
        nonEmpty(educationSummary?.educationEndYear) ??
        (education[0]?.endDate ? education[0].endDate.slice(0, 4) : null)
      );
    case "cgpa":
      return nonEmpty(educationSummary?.cgpa) ?? nonEmpty(education[0]?.cgpa);
    case "percentage":
      return nonEmpty(educationSummary?.percentage) ?? nonEmpty(education[0]?.percentage);
    case "academicProjects":
      return nonEmpty(educationSummary?.academicProjects);
    case "certifications":
      return nonEmpty(educationSummary?.certifications);

    // ── Compensation ──────────────────────────────────────────────────────
    case "currentSalary":
      return nonEmpty(compensation?.currentSalary) ?? nonEmpty(compensation?.currentAnnualCtc) ?? nonEmpty(compensation?.currentCtc);
    case "currentCtc":
      return nonEmpty(compensation?.currentCtc) ?? nonEmpty(compensation?.currentAnnualCtc) ?? nonEmpty(compensation?.currentSalary);
    case "currentMonthlySalary":
      return nonEmpty(compensation?.currentMonthlySalary);
    case "expectedSalary": {
      const compVal =
        nonEmpty(compensation?.expectedSalary) ??
        nonEmpty(compensation?.expectedCtc) ??
        nonEmpty(compensation?.expectedAnnualCtc);
      if (compVal) return compVal;
      const val = (preferences.desiredSalary ?? "").trim();
      if (!val) return null;
      if (!options.allowDefaultPreferences && val === DEFAULT_UNCONFIGURED_SALARY) {
        return null;
      }
      return val;
    }
    case "expectedMonthlySalary":
      return nonEmpty(compensation?.expectedMonthlySalary);
    case "salaryCurrency":
      return nonEmpty(compensation?.salaryCurrency) ?? nonEmpty(preferences.currency);
    case "salaryNegotiable":
      return compensation?.salaryNegotiable !== undefined ? (compensation.salaryNegotiable ? "Yes" : "No") : null;

    // ── Work Authorization & Availability ─────────────────────────────────
    case "workAuth":
      return (
        nonEmpty(workAuthorizationDetails?.workAuthorizationStatus) ??
        nonEmpty(preferences.workAuthorization)
      );
    case "authorizedToWork":
      return workAuthorizationDetails?.authorizedToWork !== undefined
        ? workAuthorizationDetails.authorizedToWork
          ? "Yes"
          : "No"
        : null;
    case "visaStatus":
      return nonEmpty(workAuthorizationDetails?.visaStatus);
    case "requiresSponsorship": {
      const req = workAuthorizationDetails?.requireVisaSponsorship ?? preferences.requiresSponsorship;
      return req ? "Yes" : "No";
    }
    case "validPassport":
      return workAuthorizationDetails?.validPassport !== undefined
        ? workAuthorizationDetails.validPassport
          ? "Yes"
          : "No"
        : null;
    case "backgroundVerification":
      return workAuthorizationDetails?.willingToUndergoBackgroundVerification !== undefined
        ? workAuthorizationDetails.willingToUndergoBackgroundVerification
          ? "Yes"
          : "No"
        : null;
    case "noticePeriod": {
      const profNotice = nonEmpty(professional?.noticePeriod);
      if (profNotice) return profNotice;
      const val = (preferences.noticePeriod ?? "").trim();
      if (!val) return null;
      if (!options.allowDefaultPreferences && val === DEFAULT_UNCONFIGURED_NOTICE) {
        return null;
      }
      return val;
    }
    case "noticePeriodDays":
      return nonEmpty(professional?.noticePeriodDays);
    case "servingNoticePeriod":
      return professional?.servingNoticePeriod !== undefined
        ? professional.servingNoticePeriod
          ? "Yes"
          : "No"
        : null;
    case "availableToJoin":
      return nonEmpty(professional?.availableToJoin) ?? nonEmpty(professional?.noticePeriod);
    case "immediateJoiner":
      return professional?.immediateJoiner !== undefined
        ? professional.immediateJoiner
          ? "Yes"
          : "No"
        : null;
    case "expectedJoiningDate":
      return nonEmpty(professional?.expectedJoiningDate);
    case "lastWorkingDate":
      return nonEmpty(professional?.lastWorkingDate);

    // ── Job Preferences ───────────────────────────────────────────────────
    case "preferredJobRole":
      return nonEmpty(preferences.preferredJobRole) ?? (preferences.jobTitles?.[0] || null);
    case "preferredLocation":
      return preferences.preferredLocations?.length ? preferences.preferredLocations.join(", ") : null;
    case "willingToRelocate":
      return preferences.willingToRelocate ? "Yes" : "No";
    case "openToRemote":
      return preferences.openToRemote ? "Yes" : "No";
    case "preferredWorkMode":
      return nonEmpty(preferences.preferredWorkMode);
    case "preferredShift":
      return nonEmpty(preferences.preferredShift);
    case "willingToWorkNightShifts":
      return preferences.willingToWorkNightShifts !== undefined
        ? preferences.willingToWorkNightShifts
          ? "Yes"
          : "No"
        : null;
    case "willingToTravel":
      return preferences.willingToTravel !== undefined
        ? preferences.willingToTravel
          ? "Yes"
          : "No"
        : null;
    case "interviewAvailability":
      return nonEmpty(preferences.interviewAvailability);

    // ── HR Questions ──────────────────────────────────────────────────────
    case "tellMeAboutYourself":
      return nonEmpty(hrQuestions?.tellMeAboutYourself) ?? nonEmpty(personal.bio);
    case "professionalSummary":
      return nonEmpty(hrQuestions?.professionalSummary) ?? nonEmpty(personal.bio);
    case "careerObjective":
      return nonEmpty(hrQuestions?.careerObjective);
    case "whyShouldWeHireYou":
      return nonEmpty(hrQuestions?.whyShouldWeHireYou);
    case "whyInterestedInRole":
      return nonEmpty(hrQuestions?.whyInterestedInRole);
    case "whyJoinCompany":
      return nonEmpty(hrQuestions?.whyJoinCompany);
    case "whyLookingForChange":
      return nonEmpty(hrQuestions?.whyLookingForChange);
    case "strengths":
      return nonEmpty(hrQuestions?.strengths);
    case "weaknesses":
      return nonEmpty(hrQuestions?.weaknesses);
    case "careerGoals":
      return nonEmpty(hrQuestions?.careerGoals);
    case "greatestAchievement":
      return nonEmpty(hrQuestions?.greatestAchievement);
    case "relevantProjectExperience":
      return nonEmpty(hrQuestions?.relevantProjectExperience) ?? nonEmpty(educationSummary?.academicProjects);
    case "problemSolvingExperience":
      return nonEmpty(hrQuestions?.problemSolvingExperience);
    case "additionalInformation":
      return nonEmpty(hrQuestions?.additionalInformation);
    case "coverLetter":
      return nonEmpty(hrQuestions?.coverLetter);
    case "recruiterMessage":
      return nonEmpty(hrQuestions?.recruiterMessage);
    default:
      return null;
  }
}

// ─── Core Autofill Execution ─────────────────────────────────────────────────

/**
 * Executes one-click autofill across all detected form controls in `root`.
 * Prevents duplicate runs on the same form unless undone or forced.
 */
export function isHiddenOrHoneypot(el: HTMLElement): boolean {
  if (el.getAttribute?.("aria-hidden") === "true") return true;
  if (typeof el.hasAttribute === "function" && el.hasAttribute("hidden")) return true;

  const styleObj = (el as { style?: { display?: string; visibility?: string; opacity?: string } }).style;
  if (styleObj?.display === "none" || styleObj?.visibility === "hidden") return true;

  if (typeof getComputedStyle === "function" && typeof Element !== "undefined" && el instanceof Element) {
    try {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return true;
      if (cs.opacity === "0" && el.tabIndex === -1) return true;
    } catch {}
  }

  return false;
}

export function executeAutofill(
  profile: CandidateProfile,
  options: AutofillOptions = {}
): AutofillExecutionResult {
  const activePlatform: JobPlatform =
    options.platform ??
    (typeof location !== "undefined"
      ? detectJobPlatform(location.href, location.hostname)
      : "Generic Application");

  const adapter = getSiteAdapter(activePlatform);
  const rootNode =
    options.root ??
    (typeof document !== "undefined"
      ? (adapter.getFormRoot?.(document) ?? document)
      : null);

  if (!rootNode || typeof rootNode.querySelectorAll !== "function") {
    return {
      success: false,
      filledCount: 0,
      totalFieldsFound: 0,
      filledFields: [],
      fields: [],
      summary: {
        detectedFields: 0,
        filledFields: 0,
        skippedFields: 0,
        failedFields: 0,
        manualAttentionFields: 0,
      },
      unmatchedCount: 0,
      unavailableCount: 0,
      unmatchedFields: [],
      canUndo: canUndoAutofill(),
      message: "No document available to scan.",
    };
  }

  // Prevent concurrent or duplicate autofill operations on the same root
  if (isAutofillRunning) {
    return {
      success: false,
      filledCount: 0,
      totalFieldsFound: 0,
      filledFields: [],
      fields: lastExecutionResult?.fields ?? [],
      summary: lastExecutionResult?.summary ?? {
        detectedFields: 0,
        filledFields: 0,
        skippedFields: 0,
        failedFields: 0,
        manualAttentionFields: 0,
      },
      canUndo: canUndoAutofill(),
      duplicatePrevented: true,
      message: "Autofill is already in progress.",
    };
  }

  if (!options.force && lastAutofilledRoot === rootNode && lastExecutionResult) {
    return {
      ...lastExecutionResult,
      duplicatePrevented: true,
      canUndo: canUndoAutofill(),
      message: "Autofill already completed for this form. Use Undo or Rerun Detection to run again.",
    };
  }

  isAutofillRunning = true;

  try {
    const hasCustomQueryOnly =
      typeof (rootNode as { querySelectorAll?: unknown }).querySelectorAll === "function" &&
      typeof (rootNode as { nodeType?: unknown }).nodeType !== "number";
    const elements = hasCustomQueryOnly
      ? Array.from(
          rootNode.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
            "input, textarea, select"
          )
        )
      : queryFormControlsIncludingShadowDom(rootNode);

    const classifyOpts = {
      allowRadioCheckbox: options.allowRadioCheckbox ?? true,
      allowPersonalDemographics: options.allowPersonalDemographics ?? false,
    };

    const filledFields: AutofillFieldResult[] = [];
    const reviewItems: FieldReviewItem[] = [];
    const newUndoEntries: UndoEntry[] = [];
    const unmatchedFields: UnmatchedFieldDetail[] = [];
    const debugLogs: string[] = [];
    const handledRadioGroups = new Set<string>();
    const preCheckedRadioGroups = new Set<string>();

    for (const el of elements) {
      const iType = ((el as HTMLInputElement).type || "").toLowerCase();
      const rName = (el as HTMLInputElement).name || "";
      if (iType === "radio" && rName && (el as HTMLInputElement).checked) {
        preCheckedRadioGroups.add(rName);
      }
    }

    scannedFieldRegistry.clear();

    let detectedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    let manualAttentionCount = 0;
    let unavailableCount = 0;

    for (const el of elements) {
      if (typeof el.closest === "function" && el.closest("#applymate-extension-root")) {
        continue;
      }
      if (el.disabled || (el as HTMLInputElement).readOnly) {
        continue;
      }
      if (isHiddenOrHoneypot(el)) {
        continue;
      }

      const tag = (el.tagName || "").toUpperCase();
      const inputType = ((el as HTMLInputElement).type || "text").toLowerCase();
      if (tag === "BUTTON" || ["hidden", "submit", "reset", "button", "file", "image"].includes(inputType)) {
        continue;
      }

      const classification = classifyFieldForPlatform(el, activePlatform, classifyOpts);
      if (!classification) {
        if (inputType !== "password") {
          const labelCue =
            el.getAttribute?.("aria-label") ||
            (el as HTMLInputElement).placeholder ||
            (el as HTMLInputElement).name ||
            el.id ||
            "Unlabeled field";
          unmatchedFields.push({
            label: labelCue,
            name: (el as HTMLInputElement).name || "",
            id: el.id || "",
            inputType: tag === "SELECT" ? "select" : tag === "TEXTAREA" ? "textarea" : inputType,
          });
          debugLogs.push(`Unmatched ${tag.toLowerCase()}[type=${inputType}] "${labelCue}"`);
        }
        continue;
      }

      const radioName = inputType === "radio" ? (el as HTMLInputElement).name || "" : "";
      if (radioName && handledRadioGroups.has(radioName)) {
        continue;
      }

      const fieldId = `am-field-${detectedCount}`;
      detectedCount++;

      const suggested =
        resolveValueForField(classification.type, profile, {
          ...options,
          allowDefaultPreferences: true,
        }) ?? undefined;

      // Guard 1: Low-confidence or ambiguous fields -> manual attention
      if (
        classification.confidence < MIN_AUTOFILL_CONFIDENCE ||
        classification.ambiguous
      ) {
        manualAttentionCount++;
        skippedCount++;
        highlightField(el, "skipped");
        const item: FieldReviewItem = {
          fieldId,
          fieldType: classification.type,
          fieldName: classification.label,
          status: "manual_attention",
          confidence: classification.confidence,
          ambiguous: classification.ambiguous,
          suggestedValue: suggested,
          reason: classification.ambiguous
            ? "Ambiguous field — please review & fill manually"
            : "Low confidence — please verify manually",
        };
        reviewItems.push(item);
        scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
        continue;
      }

      // Guard 2: Preserve existing user-entered values (or pre-checked radio groups)
      if (!isFieldEmpty(el) || (radioName && preCheckedRadioGroups.has(radioName))) {
        if (radioName) handledRadioGroups.add(radioName);
        skippedCount++;
        highlightField(el, "skipped");
        const currentVal =
          tag === "SELECT"
            ? (el as HTMLSelectElement).options?.[(el as HTMLSelectElement).selectedIndex]?.text ?? ""
            : inputType === "checkbox" || inputType === "radio"
              ? "Selected"
              : (el as HTMLInputElement | HTMLTextAreaElement).value ?? "";
        const item: FieldReviewItem = {
          fieldId,
          fieldType: classification.type,
          fieldName: classification.label,
          status: "skipped",
          confidence: classification.confidence,
          ambiguous: false,
          valueFilled: currentVal,
          suggestedValue: suggested,
          reason: "Preserved existing value",
        };
        reviewItems.push(item);
        scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
        continue;
      }

      // Guard 3: Resolve profile value (respects explicit salary/notice rules)
      const value = resolveValueForField(classification.type, profile, options);
      if (!value) {
        if (radioName) handledRadioGroups.add(radioName);
        const isPref =
          classification.type === "expectedSalary" ||
          classification.type === "noticePeriod";
        if (isPref) manualAttentionCount++;
        unavailableCount++;
        skippedCount++;
        highlightField(el, "skipped");
        const item: FieldReviewItem = {
          fieldId,
          fieldType: classification.type,
          fieldName: classification.label,
          status: isPref ? "manual_attention" : "skipped",
          confidence: classification.confidence,
          ambiguous: false,
          suggestedValue: suggested,
          reason: isPref
            ? "Not explicitly configured — fill manually if needed"
            : "No saved value in profile",
        };
        reviewItems.push(item);
        scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
        continue;
      }

      const prevValue =
        tag === "SELECT" ? "" : (el as HTMLInputElement | HTMLTextAreaElement).value ?? "";
      const prevChecked = Boolean((el as HTMLInputElement).checked);
      const prevSelectedIndex =
        tag === "SELECT" ? (el as HTMLSelectElement).selectedIndex ?? 0 : -1;

      try {
        if (inputType === "radio") {
          const radioEl = el as HTMLInputElement;
          const groupRadios = radioName
            ? (elements.filter(
                (cand) =>
                  ((cand as HTMLInputElement).type || "").toLowerCase() === "radio" &&
                  (cand as HTMLInputElement).name === radioName
              ) as HTMLInputElement[])
            : [radioEl];
          const matchingRadio = groupRadios.find((r) => doesRadioMatchValue(r, value));
          if (radioName) handledRadioGroups.add(radioName);
          if (matchingRadio) {
            matchingRadio.checked = true;
            dispatchInputEvents(matchingRadio);
            highlightField(matchingRadio, "success");
            newUndoEntries.push({
              element: matchingRadio,
              tag,
              inputType,
              prevValue: "",
              prevChecked: false,
              prevSelectedIndex: -1,
            });
            filledFields.push({
              fieldType: classification.type,
              fieldName: classification.label,
              valueFilled: value,
              success: true,
            });
            const item: FieldReviewItem = {
              fieldId,
              fieldType: classification.type,
              fieldName: classification.label,
              status: "filled",
              confidence: classification.confidence,
              ambiguous: false,
              valueFilled: value,
              reason: "Selected matching radio option",
            };
            reviewItems.push(item);
            scannedFieldRegistry.set(fieldId, { element: matchingRadio, classification, reviewItem: item });
          } else {
            failedCount++;
            highlightField(el, "error");
            debugLogs.push(`Radio mismatch for ${classification.label}: "${value}"`);
            const item: FieldReviewItem = {
              fieldId,
              fieldType: classification.type,
              fieldName: classification.label,
              status: "failed",
              confidence: classification.confidence,
              ambiguous: false,
              suggestedValue: value,
              reason: `No matching radio option for "${value}"`,
            };
            reviewItems.push(item);
            scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
          }
        } else if (inputType === "checkbox") {
          const boolVal = normalizeBooleanAnswer(value);
          if (boolVal === null) {
            skippedCount++;
            unavailableCount++;
            highlightField(el, "skipped");
            const item: FieldReviewItem = {
              fieldId,
              fieldType: classification.type,
              fieldName: classification.label,
              status: "manual_attention",
              confidence: classification.confidence,
              ambiguous: false,
              suggestedValue: value,
              reason: "Checkbox value requires manual confirmation",
            };
            reviewItems.push(item);
            scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
          } else {
            const cb = el as HTMLInputElement;
            if (cb.checked !== boolVal) {
              cb.checked = boolVal;
              dispatchInputEvents(cb);
            }
            highlightField(cb, "success");
            newUndoEntries.push({
              element: cb,
              tag,
              inputType,
              prevValue: "",
              prevChecked,
              prevSelectedIndex: -1,
            });
            filledFields.push({
              fieldType: classification.type,
              fieldName: classification.label,
              valueFilled: boolVal ? "Checked" : "Unchecked",
              success: true,
            });
            const item: FieldReviewItem = {
              fieldId,
              fieldType: classification.type,
              fieldName: classification.label,
              status: "filled",
              confidence: classification.confidence,
              ambiguous: false,
              valueFilled: boolVal ? "Yes" : "No",
              reason: "Updated checkbox from profile",
            };
            reviewItems.push(item);
            scannedFieldRegistry.set(fieldId, { element: cb, classification, reviewItem: item });
          }
        } else if (tag === "INPUT" || tag === "TEXTAREA") {
          const formatted = formatValueForControl(
            el as HTMLInputElement | HTMLTextAreaElement,
            value
          );
          setNativeValue(el as HTMLInputElement | HTMLTextAreaElement, formatted);
          dispatchInputEvents(el);
          highlightField(el, "success");
          newUndoEntries.push({
            element: el,
            tag,
            inputType,
            prevValue,
            prevChecked,
            prevSelectedIndex,
          });
          filledFields.push({
            fieldType: classification.type,
            fieldName: classification.label,
            valueFilled: formatted,
            success: true,
          });
          const item: FieldReviewItem = {
            fieldId,
            fieldType: classification.type,
            fieldName: classification.label,
            status: "filled",
            confidence: classification.confidence,
            ambiguous: false,
            valueFilled: formatted,
            reason: "Autofilled from profile",
          };
          reviewItems.push(item);
          scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
        } else if (tag === "SELECT") {
          const selected = selectBestOption(el as HTMLSelectElement, value);
          if (selected) {
            dispatchInputEvents(el);
            highlightField(el, "success");
            newUndoEntries.push({
              element: el,
              tag,
              inputType: "select",
              prevValue,
              prevChecked: false,
              prevSelectedIndex,
            });
            filledFields.push({
              fieldType: classification.type,
              fieldName: classification.label,
              valueFilled: value,
              success: true,
            });
            const item: FieldReviewItem = {
              fieldId,
              fieldType: classification.type,
              fieldName: classification.label,
              status: "filled",
              confidence: classification.confidence,
              ambiguous: false,
              valueFilled: value,
              reason: "Matched dropdown option",
            };
            reviewItems.push(item);
            scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
          } else {
            failedCount++;
            highlightField(el, "error");
            debugLogs.push(`Select mismatch for ${classification.label}: "${value}"`);
            const item: FieldReviewItem = {
              fieldId,
              fieldType: classification.type,
              fieldName: classification.label,
              status: "failed",
              confidence: classification.confidence,
              ambiguous: false,
              suggestedValue: value,
              reason: `No matching option for "${value}"`,
            };
            reviewItems.push(item);
            scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
          }
        } else {
          skippedCount++;
        }
      } catch (err) {
        failedCount++;
        highlightField(el, "error");
        debugLogs.push(`Write error for ${classification.label}: ${err instanceof Error ? err.message : "unknown"}`);
        const item: FieldReviewItem = {
          fieldId,
          fieldType: classification.type,
          fieldName: classification.label,
          status: "failed",
          confidence: classification.confidence,
          ambiguous: false,
          suggestedValue: value,
          reason: "Failed to write value to element",
        };
        reviewItems.push(item);
        scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
      }
    }

    if (newUndoEntries.length > 0) {
      undoStack = newUndoEntries;
    }

    const summary: AutofillSummary = {
      detectedFields: detectedCount,
      filledFields: filledFields.length,
      skippedFields: skippedCount,
      failedFields: failedCount,
      manualAttentionFields: manualAttentionCount,
    };

    const success = filledFields.length > 0;
    const message = success
      ? `Autofilled ${filledFields.length} of ${detectedCount} detected field${detectedCount !== 1 ? "s" : ""}.`
      : detectedCount > 0
        ? "No empty matching fields needed autofilling."
        : "No matching fields could be filled on this page.";

    const result: AutofillExecutionResult = {
      success,
      filledCount: filledFields.length,
      totalFieldsFound: detectedCount,
      filledFields,
      fields: reviewItems,
      summary,
      unmatchedCount: unmatchedFields.length,
      unavailableCount,
      unmatchedFields,
      debugLogs,
      canUndo: undoStack.length > 0,
      duplicatePrevented: false,
      message,
    };

    lastAutofilledRoot = rootNode;
    lastExecutionResult = result;
    return result;
  } finally {
    isAutofillRunning = false;
  }
}

/**
 * Manually fills a single registered field (by `fieldId`) with either `customValue`
 * or the resolved profile value. Records the change in `undoStack`.
 */
export function fillSingleField(
  fieldId: string,
  profile: CandidateProfile,
  customValue?: string
): FillSingleFieldResult {
  const entry = scannedFieldRegistry.get(fieldId);
  if (!entry) {
    return {
      success: false,
      message: "Field is no longer available. Try rerunning detection.",
    };
  }

  const { element: el, classification, reviewItem } = entry;
  if ("isConnected" in el && el.isConnected === false) {
    scannedFieldRegistry.delete(fieldId);
    return {
      success: false,
      message: "Field is no longer attached to the page. Try rerunning detection.",
    };
  }
  const value =
    customValue !== undefined && customValue.trim() !== ""
      ? customValue.trim()
      : resolveValueForField(classification.type, profile, {
          allowDefaultPreferences: true,
        });

  if (!value) {
    return {
      success: false,
      message: `No value available for ${classification.label}.`,
    };
  }

  const tag = (el.tagName || "").toUpperCase();
  const inputType = ((el as HTMLInputElement).type || "text").toLowerCase();
  const prevValue =
    tag === "SELECT" ? "" : (el as HTMLInputElement | HTMLTextAreaElement).value ?? "";
  const prevChecked = Boolean((el as HTMLInputElement).checked);
  const prevSelectedIndex =
    tag === "SELECT" ? (el as HTMLSelectElement).selectedIndex ?? 0 : -1;

  try {
    const radioSiblingsToUndo: UndoEntry[] = [];
    if (inputType === "checkbox" || inputType === "radio") {
      const boolVal = inputType === "radio" ? true : normalizeBooleanAnswer(value) ?? true;
      if (inputType === "radio" && boolVal) {
        const name = (el as HTMLInputElement).name;
        const formScope = (el as HTMLInputElement).form ?? (typeof document !== "undefined" ? document : null);
        if (name && formScope && typeof formScope.querySelectorAll === "function") {
          for (const sibling of Array.from(
            formScope.querySelectorAll<HTMLInputElement>("input[type='radio']")
          )) {
            if (sibling !== el && sibling.name === name && sibling.checked) {
              radioSiblingsToUndo.push({
                element: sibling,
                tag: "INPUT",
                inputType: "radio",
                prevValue: sibling.value ?? "",
                prevChecked: true,
                prevSelectedIndex: -1,
              });
            }
          }
        }
      }
      (el as HTMLInputElement).checked = boolVal;
      dispatchInputEvents(el);
      highlightField(el, "success");
    } else if (tag === "INPUT" || tag === "TEXTAREA") {
      const formatted = formatValueForControl(
        el as HTMLInputElement | HTMLTextAreaElement,
        value
      );
      setNativeValue(el as HTMLInputElement | HTMLTextAreaElement, formatted);
      dispatchInputEvents(el);
      highlightField(el, "success");
    } else if (tag === "SELECT") {
      const ok = selectBestOption(el as HTMLSelectElement, value);
      if (!ok) {
        highlightField(el, "error");
        return {
          success: false,
          message: `No dropdown option matches "${value}".`,
        };
      }
      dispatchInputEvents(el);
      highlightField(el, "success");
    } else {
      return { success: false, message: "Unsupported element type." };
    }

    for (const siblingUndo of radioSiblingsToUndo) {
      undoStack.push(siblingUndo);
    }
    undoStack.push({ element: el, tag, inputType, prevValue, prevChecked, prevSelectedIndex });

    const updatedItem: FieldReviewItem = {
      ...reviewItem,
      status: "filled",
      valueFilled: value,
      reason: "Manually filled via review",
    };
    entry.reviewItem = updatedItem;

    return {
      success: true,
      field: updatedItem,
      message: `Filled ${classification.label}.`,
    };
  } catch {
    highlightField(el, "error");
    return {
      success: false,
      message: `Could not fill ${classification.label}.`,
    };
  }
}

/**
 * Undoes the most recent autofill operation, restoring every modified field's
 * previous value/selection, dispatching events, and clearing highlights.
 */
export function undoLastAutofill(): UndoAutofillResult {
  if (undoStack.length === 0) {
    return {
      success: false,
      restoredCount: 0,
      message: "Nothing to undo.",
    };
  }

  let restoredCount = 0;
  for (let i = undoStack.length - 1; i >= 0; i--) {
    const item = undoStack[i];
    try {
      if (item.tag === "SELECT") {
        (item.element as HTMLSelectElement).selectedIndex = item.prevSelectedIndex;
      } else if (item.inputType === "checkbox" || item.inputType === "radio") {
        (item.element as HTMLInputElement).checked = item.prevChecked;
      } else {
        setNativeValue(
          item.element as HTMLInputElement | HTMLTextAreaElement,
          item.prevValue
        );
      }
      dispatchInputEvents(item.element);
      clearFieldHighlight(item.element);
      restoredCount++;
    } catch {
      // Continue restoring remaining elements
    }
  }

  undoStack = [];
  // Allow autofill to run again after undo
  lastAutofilledRoot = null;
  lastExecutionResult = null;

  return {
    success: restoredCount > 0,
    restoredCount,
    message: `Undid autofill for ${restoredCount} field${restoredCount !== 1 ? "s" : ""}.`,
  };
}

/**
 * One-click autofill entry point: retrieves the saved profile from storage
 * (or falls back to DEFAULT_PROFILE) and executes autofill on the page.
 */
export async function runAutofill(
  options: AutofillOptions & { profile?: CandidateProfile } = {}
): Promise<AutofillExecutionResult> {
  const profile = options.profile ?? (await loadSavedProfile());
  return executeAutofill(profile, options);
}

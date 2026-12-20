/**
 * ApplyMate Extension — Shared Message Types & Autofill Contracts
 *
 * Defines contracts between:
 *   content script <-> background service worker <-> popup
 */

import type { CandidateProfile } from "../../src/types/profile.ts";

export type MessageType =
  | "PAGE_INFO"           // content → background: report page title + URL + form detection
  | "PAGE_INFO_REQ"       // popup → background: request current tab info
  | "PAGE_INFO_RES"       // background → popup: respond with current tab info
  | "GET_PROFILE"         // content/popup → background: fetch stored CandidateProfile
  | "GET_PROFILE_RES"     // background → content/popup: candidate profile response
  | "TRIGGER_AUTOFILL"    // popup → content: trigger autofill in active tab
  | "AUTOFILL_RES"        // content → popup: autofill execution result
  | "UNDO_AUTOFILL"       // popup → content: undo most recent autofill
  | "UNDO_AUTOFILL_RES"   // content → popup: undo result
  | "FILL_SINGLE_FIELD"   // popup → content: manually fill a single detected field
  | "FILL_SINGLE_FIELD_RES" // content → popup: single field fill result
  | "RERUN_DETECTION"     // popup → content: re-scan DOM for form fields
  | "ANALYZE_JOB"         // popup → content: extract & analyze job listing
  | "ANALYZE_JOB_RES"     // content → popup: job analysis result
  | "INSERT_ANSWER"       // popup → content: insert edited answer into textarea
  | "INSERT_ANSWER_RES"   // content → popup: insertion result
  | "PROFILE_SYNC_PUSH"   // dashboard → background (external): sync CandidateProfile into extension storage
  | "PROFILE_SYNC_RES"    // background → dashboard (external): sync ack/error
  | "EVENT_LOG"           // extension → dashboard: autofill/undo activity event payload
  | "GET_EVENT_LOG"       // dashboard/popup → background: fetch queued EVENT_LOG items
  | "GET_EVENT_LOG_RES"   // background → dashboard/popup: queued EVENT_LOG items
  | "SETTINGS_SYNC_PUSH"  // dashboard → background: sync extension automation settings
  | "SETTINGS_SYNC_RES"   // background → dashboard: settings sync ack/error
  | "GET_SETTINGS"        // content/popup → background: read persisted extension settings
  | "GET_SETTINGS_RES"    // background → content/popup: settings response
  | "SAVE_PROFILE"        // extension options/popup → background: persist CandidateProfile locally
  | "SAVE_PROFILE_RES"    // background → extension options/popup: save ack
  | "PING"                // health check
  | "PONG";               // health check response

export type JobPlatform =
  | "Greenhouse"
  | "Lever"
  | "Workday"
  | "Ashby"
  | "LinkedIn"
  | "Indeed"
  | "Naukri"
  | "SmartRecruiters"
  | "Generic Application"
  | "None";

export type SemanticFieldType =
  // ── Personal identity ───────────────────────────────────────────────────
  | "fullName"
  | "firstName"
  | "middleName"
  | "lastName"
  | "email"
  | "phone"
  | "countryCode"
  | "dateOfBirth"
  | "gender"
  | "nationality"
  | "maritalStatus"
  // ── Location & Address ──────────────────────────────────────────────────
  | "city"
  | "state"
  | "country"
  | "postalCode"
  | "location"           // generic "current location" field
  | "currentAddress"
  | "permanentAddress"
  | "houseNumber"
  | "streetName"
  | "sameAsPermanent"
  // ── Professional ────────────────────────────────────────────────────────
  | "currentTitle"
  | "currentDesignation"
  | "currentCompany"
  | "currentEmploymentStatus"
  | "previousCompany"
  | "previousJobTitle"
  | "previousEmploymentDescription"
  | "experience"
  | "relevantExperience"
  | "experienceYears"
  | "experienceMonths"
  | "internshipExperience"
  // ── Social / Links ──────────────────────────────────────────────────────
  | "resumeLink"
  | "linkedin"
  | "github"
  | "portfolio"
  | "personalWebsite"
  // ── Narrative & Skills ──────────────────────────────────────────────────
  | "bio"
  | "skills"
  | "primarySkills"
  | "secondarySkills"
  | "programmingLanguages"
  | "frameworks"
  | "testingTools"
  | "automationTestingTools"
  | "apiTestingTools"
  | "databaseSkills"
  | "manualTestingExperience"
  | "automationTestingExperience"
  | "apiTestingExperience"
  | "seleniumExperience"
  | "playwrightExperience"
  | "cypressExperience"
  | "sqlExperience"
  | "skillSummary"
  // ── Education ───────────────────────────────────────────────────────────
  | "highestQualification"
  | "educationDegree"
  | "educationLevel"
  | "fieldOfStudy"
  | "specialization"
  | "educationSchool"
  | "collegeName"
  | "universityName"
  | "educationStartYear"
  | "educationGradYear"  // canonical: graduation year / year of passing / end year
  | "cgpa"
  | "percentage"
  | "academicProjects"
  | "certifications"
  // ── Compensation ────────────────────────────────────────────────────────
  | "currentSalary"
  | "currentCtc"
  | "currentMonthlySalary"
  | "expectedSalary"
  | "expectedMonthlySalary"
  | "salaryCurrency"
  | "salaryNegotiable"
  // ── Preferences & Work Authorization ────────────────────────────────────
  | "workAuth"
  | "authorizedToWork"
  | "visaStatus"
  | "requiresSponsorship"
  | "validPassport"
  | "backgroundVerification"
  | "noticePeriod"
  | "noticePeriodDays"
  | "servingNoticePeriod"
  | "availableToJoin"
  | "immediateJoiner"
  | "expectedJoiningDate"
  | "lastWorkingDate"
  | "preferredJobRole"
  | "preferredLocation"
  | "willingToRelocate"
  | "openToRemote"
  | "preferredWorkMode"
  | "preferredShift"
  | "willingToWorkNightShifts"
  | "willingToTravel"
  | "interviewAvailability"
  // ── HR & Screening Questions ────────────────────────────────────────────
  | "tellMeAboutYourself"
  | "professionalSummary"
  | "careerObjective"
  | "whyShouldWeHireYou"
  | "whyInterestedInRole"
  | "whyJoinCompany"
  | "whyLookingForChange"
  | "strengths"
  | "weaknesses"
  | "careerGoals"
  | "greatestAchievement"
  | "relevantProjectExperience"
  | "problemSolvingExperience"
  | "additionalInformation"
  | "coverLetter"
  | "recruiterMessage";

/**
 * Full metadata extracted from a form element used to drive classification.
 * All fields are pre-normalised (lowercase, trimmed).
 */
export interface FieldMetadata {
  /** Raw element for downstream reference */
  element: HTMLElement;
  /** Normalised label text (from <label>, aria-label, aria-labelledby) */
  labelText: string;
  /** Normalised placeholder */
  placeholderText: string;
  /** Normalised name attribute */
  nameAttr: string;
  /** Normalised id attribute */
  idAttr: string;
  /** HTML autocomplete token */
  autocompleteToken: string;
  /** HTML input type (text, email, tel, url, …) */
  inputType: string;
  /** Nearby container / sibling text (paragraph, div, span) */
  contextText: string;
  /** Concatenated normalised cue string for regex sweeps */
  combined: string;
}

export interface ClassifiedFieldInfo {
  type: SemanticFieldType;
  /** Human-readable display label for the field (e.g. "Full Name") */
  label: string;
  /**
   * 0–1 confidence score.
   * ≥ 0.90  = high — fill without prompting
   * 0.70–0.89 = medium — fill but allow undo
   * 0.50–0.69 = low — flag as ambiguous, do not fill automatically
   * < 0.50  = none — ignore
   */
  confidence: number;
  /** True when multiple rules matched with similar scores (needs disambiguation) */
  ambiguous: boolean;
  /** Signal source that produced the highest score */
  matchedSignal: "inputType" | "autocomplete" | "placeholder" | "label" | "name" | "id" | "context" | "combined";
}

export interface FormDetectionResult {
  detected: boolean;
  platform: JobPlatform;
  fieldsCount: number;
  hasResumeUpload: boolean;
  detectedFields: string[]; // Human-readable field names (e.g. "Full Name", "Email", "Current city")
  classifiedTypes: SemanticFieldType[];
  confidence: "high" | "medium" | "low" | "none";
}

export interface AutofillFieldResult {
  fieldType: SemanticFieldType;
  fieldName: string;
  valueFilled: string;
  success: boolean;
}

export type FieldReviewStatus = "filled" | "skipped" | "failed" | "manual_attention";

export interface FieldReviewItem {
  fieldId: string;
  fieldType: SemanticFieldType;
  fieldName: string;
  status: FieldReviewStatus;
  confidence: number;
  ambiguous: boolean;
  valueFilled?: string;
  suggestedValue?: string;
  reason: string;
}

export interface AutofillSummary {
  detectedFields: number;
  filledFields: number;
  skippedFields: number;
  failedFields: number;
  manualAttentionFields?: number;
  unmatchedFields?: number;
  unavailableFields?: number;
}

export interface UnmatchedFieldDetail {
  label: string;
  name: string;
  id: string;
  inputType: string;
}

export interface AutofillExecutionResult {
  success: boolean;
  filledCount: number;
  totalFieldsFound: number;
  filledFields: AutofillFieldResult[];
  fields?: FieldReviewItem[];
  summary: AutofillSummary;
  unmatchedCount?: number;
  unavailableCount?: number;
  unmatchedFields?: UnmatchedFieldDetail[];
  debugLogs?: string[];
  canUndo?: boolean;
  duplicatePrevented?: boolean;
  message: string;
}

export interface UndoAutofillResult {
  success: boolean;
  restoredCount: number;
  message: string;
}

export interface FillSingleFieldPayload {
  fieldId: string;
  customValue?: string;
}

export interface FillSingleFieldResult {
  success: boolean;
  field?: FieldReviewItem;
  message: string;
}

export interface PageInfoPayload {
  title: string;
  url: string;
  host: string;
  timestamp: number;
  formDetection: FormDetectionResult;
}

export interface Message<T extends MessageType = MessageType, P = unknown> {
  type: T;
  payload?: P;
}

export type PageInfoMessage = Message<"PAGE_INFO", PageInfoPayload>;
export type PageInfoReqMessage = Message<"PAGE_INFO_REQ">;
export type PageInfoResMessage = Message<"PAGE_INFO_RES", PageInfoPayload | null>;
export type GetProfileMessage = Message<"GET_PROFILE">;
export type GetProfileResMessage = Message<"GET_PROFILE_RES", CandidateProfile>;
export interface JobAnalysisResult {
  companyName: string;
  jobTitle: string;
  jobDescription: string;
  requiredSkills: string[];
  preferredSkills: string[];
  experienceRequired: string;
  location: string;
  employmentType: string;
  platform: JobPlatform;
  sourceUrl: string;
  extractedAt: string;
  usedManualSelection?: boolean;
}

export interface AnalyzeJobPayload {
  useSelection?: boolean;
  manualText?: string;
}

export interface InsertAnswerPayload {
  answer: string;
}

export interface InsertAnswerResult {
  success: boolean;
  message: string;
}

export interface ProfileSyncResPayload {
  success: boolean;
  reason?: string;
  updatedAt?: string;
}

export interface AutofillEventLog {
  id: string;
  eventType: "autofill" | "undo" | "manual_fill";
  tabHost: string;
  tabUrl?: string;
  timestamp: string;
  fieldsFilledCount: number;
  detectedFieldsCount: number;
  success: boolean;
  message: string;
}

export interface GetEventLogPayload {
  clear?: boolean;
}

export interface GetEventLogResPayload {
  success: boolean;
  events: AutofillEventLog[];
  reason?: string;
}

export interface ExtensionSettings {
  showFloatingButton: boolean;
  autoDetect: boolean;
  confirmBeforeFill: boolean;
  allowPersonalDemographics?: boolean;
  updatedAt?: string;
}

export interface SettingsSyncResPayload {
  success: boolean;
  settings?: ExtensionSettings;
  reason?: string;
}

export type TriggerAutofillMessage = Message<"TRIGGER_AUTOFILL">;
export type AutofillResMessage = Message<"AUTOFILL_RES", AutofillExecutionResult>;
export type UndoAutofillMessage = Message<"UNDO_AUTOFILL">;
export type UndoAutofillResMessage = Message<"UNDO_AUTOFILL_RES", UndoAutofillResult>;
export type FillSingleFieldMessage = Message<"FILL_SINGLE_FIELD", FillSingleFieldPayload>;
export type FillSingleFieldResMessage = Message<"FILL_SINGLE_FIELD_RES", FillSingleFieldResult>;
export type RerunDetectionMessage = Message<"RERUN_DETECTION">;
export type AnalyzeJobMessage = Message<"ANALYZE_JOB", AnalyzeJobPayload>;
export type AnalyzeJobResMessage = Message<"ANALYZE_JOB_RES", JobAnalysisResult>;
export type InsertAnswerMessage = Message<"INSERT_ANSWER", InsertAnswerPayload>;
export type InsertAnswerResMessage = Message<"INSERT_ANSWER_RES", InsertAnswerResult>;
export type ProfileSyncPushMessage = Message<"PROFILE_SYNC_PUSH", CandidateProfile>;
export type ProfileSyncResMessage = Message<"PROFILE_SYNC_RES", ProfileSyncResPayload>;
export type EventLogMessage = Message<"EVENT_LOG", AutofillEventLog>;
export type GetEventLogMessage = Message<"GET_EVENT_LOG", GetEventLogPayload>;
export type GetEventLogResMessage = Message<"GET_EVENT_LOG_RES", GetEventLogResPayload>;
export type SettingsSyncPushMessage = Message<"SETTINGS_SYNC_PUSH", ExtensionSettings>;
export type SettingsSyncResMessage = Message<"SETTINGS_SYNC_RES", SettingsSyncResPayload>;
export type GetSettingsMessage = Message<"GET_SETTINGS">;
export type GetSettingsResMessage = Message<"GET_SETTINGS_RES", ExtensionSettings>;
export type SaveProfileMessage = Message<"SAVE_PROFILE", CandidateProfile>;
export type SaveProfileResMessage = Message<"SAVE_PROFILE_RES", ProfileSyncResPayload>;
export type PingMessage = Message<"PING">;
export type PongMessage = Message<"PONG", { version: string }>;

export type AnyMessage =
  | PageInfoMessage
  | PageInfoReqMessage
  | PageInfoResMessage
  | GetProfileMessage
  | GetProfileResMessage
  | TriggerAutofillMessage
  | AutofillResMessage
  | UndoAutofillMessage
  | UndoAutofillResMessage
  | FillSingleFieldMessage
  | FillSingleFieldResMessage
  | RerunDetectionMessage
  | AnalyzeJobMessage
  | AnalyzeJobResMessage
  | InsertAnswerMessage
  | InsertAnswerResMessage
  | ProfileSyncPushMessage
  | ProfileSyncResMessage
  | EventLogMessage
  | GetEventLogMessage
  | GetEventLogResMessage
  | SettingsSyncPushMessage
  | SettingsSyncResMessage
  | GetSettingsMessage
  | GetSettingsResMessage
  | SaveProfileMessage
  | SaveProfileResMessage
  | PingMessage
  | PongMessage;

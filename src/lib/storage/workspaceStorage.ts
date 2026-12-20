/**
 * ApplyMate — Interviews, Contacts & Analytics Storage Helpers
 *
 * Uses StorageAdapter so it works identically in browser localStorage,
 * WebExtension storage, and MemoryStorageAdapter unit tests.
 */

import type { StorageAdapter } from "../../types/storage.ts";
import type {
  ContactRecord,
  InterviewEvent,
  InterviewStatus,
  InterviewType,
  SparklineSeries,
  WeeklyMetricPoint,
} from "../../types/interview.ts";
import { INTERVIEW_STATUSES, INTERVIEW_TYPES } from "../../types/interview.ts";
import type { TrackedJobApplication } from "../../types/application.ts";
import { createStorageAdapter } from "./adapters/index.ts";

export const INTERVIEWS_STORAGE_KEY = "applymate_interviews";
export const CONTACTS_STORAGE_KEY = "applymate_contacts";

export type NewInterviewInput = {
  applicationId?: string;
  companyName: string;
  jobTitle: string;
  date: string;
  time?: string;
  durationMinutes?: number;
  type?: InterviewType;
  status?: InterviewStatus;
  interviewerName?: string;
  meetingLink?: string;
  notes?: string;
};

export type NewContactInput = {
  name: string;
  role?: string;
  company: string;
  email?: string;
  phone?: string;
  linkedin?: string;
  linkedApplicationId?: string;
  followUpDate?: string;
  notes?: string;
};

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isValidHttpUrlOrEmpty(raw: string | undefined): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateInterviewInput(
  input: NewInterviewInput
): { valid: true } | { valid: false; error: string } {
  if (!input.companyName?.trim()) {
    return { valid: false, error: "Company name is required." };
  }
  if (!input.jobTitle?.trim()) {
    return { valid: false, error: "Job title is required." };
  }
  if (!input.date?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(input.date.trim())) {
    return { valid: false, error: "Please select a valid interview date." };
  }
  if (input.type && !INTERVIEW_TYPES.includes(input.type)) {
    return { valid: false, error: "Invalid interview type." };
  }
  if (input.status && !INTERVIEW_STATUSES.includes(input.status)) {
    return { valid: false, error: "Invalid interview status." };
  }
  if (!isValidHttpUrlOrEmpty(input.meetingLink)) {
    return { valid: false, error: "Meeting link must start with http:// or https://." };
  }
  return { valid: true };
}

export function validateContactInput(
  input: NewContactInput
): { valid: true } | { valid: false; error: string } {
  if (!input.name?.trim()) {
    return { valid: false, error: "Contact name is required." };
  }
  if (!input.company?.trim()) {
    return { valid: false, error: "Company name is required." };
  }
  if (!isValidHttpUrlOrEmpty(input.linkedin)) {
    return { valid: false, error: "LinkedIn URL must start with http:// or https://." };
  }
  if (input.followUpDate?.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(input.followUpDate.trim())) {
    return { valid: false, error: "Follow-up date must be in YYYY-MM-DD format." };
  }
  return { valid: true };
}

export class WorkspaceStorageService {
  private adapter: StorageAdapter;

  constructor(adapter?: StorageAdapter) {
    this.adapter = adapter ?? createStorageAdapter();
  }

  // ── Interviews ─────────────────────────────────────────────────────────────

  async listInterviews(): Promise<InterviewEvent[]> {
    const stored = await this.adapter.get<InterviewEvent[]>(INTERVIEWS_STORAGE_KEY);
    if (!Array.isArray(stored)) return [];
    return [...stored].sort((a, b) => {
      const aKey = `${a.date}T${a.time || "00:00"}`;
      const bKey = `${b.date}T${b.time || "00:00"}`;
      return aKey.localeCompare(bKey);
    });
  }

  async addInterview(input: NewInterviewInput): Promise<InterviewEvent> {
    const check = validateInterviewInput(input);
    if (!check.valid) throw new Error(check.error);

    const now = new Date().toISOString();
    const record: InterviewEvent = {
      id: makeId("int"),
      applicationId: input.applicationId?.trim() || undefined,
      companyName: input.companyName.trim(),
      jobTitle: input.jobTitle.trim(),
      date: input.date.trim(),
      time: (input.time ?? "10:00").trim() || "10:00",
      durationMinutes: Number(input.durationMinutes) > 0 ? Number(input.durationMinutes) : 45,
      type: input.type ?? "Technical",
      status: input.status ?? "Scheduled",
      interviewerName: (input.interviewerName ?? "").trim(),
      meetingLink: (input.meetingLink ?? "").trim(),
      notes: (input.notes ?? "").trim(),
      createdAt: now,
      updatedAt: now,
    };

    const existing = await this.listInterviews();
    await this.adapter.set(INTERVIEWS_STORAGE_KEY, [record, ...existing]);
    return record;
  }

  async updateInterview(
    id: string,
    patch: Partial<NewInterviewInput>
  ): Promise<InterviewEvent> {
    const existing = await this.listInterviews();
    const target = existing.find((item) => item.id === id);
    if (!target) throw new Error("Interview record not found.");

    const merged: NewInterviewInput = {
      applicationId: patch.applicationId !== undefined ? patch.applicationId : target.applicationId,
      companyName: patch.companyName ?? target.companyName,
      jobTitle: patch.jobTitle ?? target.jobTitle,
      date: patch.date ?? target.date,
      time: patch.time ?? target.time,
      durationMinutes: patch.durationMinutes ?? target.durationMinutes,
      type: patch.type ?? target.type,
      status: patch.status ?? target.status,
      interviewerName: patch.interviewerName ?? target.interviewerName,
      meetingLink: patch.meetingLink ?? target.meetingLink,
      notes: patch.notes ?? target.notes,
    };

    const check = validateInterviewInput(merged);
    if (!check.valid) throw new Error(check.error);

    const updated: InterviewEvent = {
      ...target,
      applicationId: merged.applicationId?.trim() || undefined,
      companyName: merged.companyName.trim(),
      jobTitle: merged.jobTitle.trim(),
      date: merged.date.trim(),
      time: (merged.time ?? "10:00").trim() || "10:00",
      durationMinutes: Number(merged.durationMinutes) > 0 ? Number(merged.durationMinutes) : 45,
      type: merged.type ?? target.type,
      status: merged.status ?? target.status,
      interviewerName: (merged.interviewerName ?? "").trim(),
      meetingLink: (merged.meetingLink ?? "").trim(),
      notes: (merged.notes ?? "").trim(),
      updatedAt: new Date().toISOString(),
    };

    await this.adapter.set(
      INTERVIEWS_STORAGE_KEY,
      existing.map((item) => (item.id === id ? updated : item))
    );
    return updated;
  }

  async deleteInterview(id: string): Promise<void> {
    const existing = await this.listInterviews();
    await this.adapter.set(
      INTERVIEWS_STORAGE_KEY,
      existing.filter((item) => item.id !== id)
    );
  }

  // ── Contacts ───────────────────────────────────────────────────────────────

  async listContacts(): Promise<ContactRecord[]> {
    const stored = await this.adapter.get<ContactRecord[]>(CONTACTS_STORAGE_KEY);
    if (!Array.isArray(stored)) return [];
    return [...stored].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async addContact(input: NewContactInput): Promise<ContactRecord> {
    const check = validateContactInput(input);
    if (!check.valid) throw new Error(check.error);

    const now = new Date().toISOString();
    const record: ContactRecord = {
      id: makeId("cnt"),
      name: input.name.trim(),
      role: (input.role ?? "").trim(),
      company: input.company.trim(),
      email: (input.email ?? "").trim(),
      phone: (input.phone ?? "").trim(),
      linkedin: (input.linkedin ?? "").trim(),
      linkedApplicationId: input.linkedApplicationId?.trim() || undefined,
      followUpDate: (input.followUpDate ?? "").trim(),
      notes: (input.notes ?? "").trim(),
      createdAt: now,
      updatedAt: now,
    };

    const existing = await this.listContacts();
    await this.adapter.set(CONTACTS_STORAGE_KEY, [record, ...existing]);
    return record;
  }

  async updateContact(
    id: string,
    patch: Partial<NewContactInput>
  ): Promise<ContactRecord> {
    const existing = await this.listContacts();
    const target = existing.find((item) => item.id === id);
    if (!target) throw new Error("Contact record not found.");

    const merged: NewContactInput = {
      name: patch.name ?? target.name,
      role: patch.role ?? target.role,
      company: patch.company ?? target.company,
      email: patch.email ?? target.email,
      phone: patch.phone ?? target.phone,
      linkedin: patch.linkedin ?? target.linkedin,
      linkedApplicationId:
        patch.linkedApplicationId !== undefined
          ? patch.linkedApplicationId
          : target.linkedApplicationId,
      followUpDate: patch.followUpDate ?? target.followUpDate,
      notes: patch.notes ?? target.notes,
    };

    const check = validateContactInput(merged);
    if (!check.valid) throw new Error(check.error);

    const updated: ContactRecord = {
      ...target,
      name: merged.name.trim(),
      role: (merged.role ?? "").trim(),
      company: merged.company.trim(),
      email: (merged.email ?? "").trim(),
      phone: (merged.phone ?? "").trim(),
      linkedin: (merged.linkedin ?? "").trim(),
      linkedApplicationId: merged.linkedApplicationId?.trim() || undefined,
      followUpDate: (merged.followUpDate ?? "").trim(),
      notes: (merged.notes ?? "").trim(),
      updatedAt: new Date().toISOString(),
    };

    await this.adapter.set(
      CONTACTS_STORAGE_KEY,
      existing.map((item) => (item.id === id ? updated : item))
    );
    return updated;
  }

  async deleteContact(id: string): Promise<void> {
    const existing = await this.listContacts();
    await this.adapter.set(
      CONTACTS_STORAGE_KEY,
      existing.filter((item) => item.id !== id)
    );
  }
}

export const workspaceStorage = new WorkspaceStorageService();

// ── Analytics & Sparkline Pure Helpers ───────────────────────────────────────

export function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildSparklineSeries(
  timestamps: string[],
  referenceDate: Date = new Date()
): SparklineSeries {
  const ref = new Date(referenceDate);
  ref.setHours(0, 0, 0, 0);

  const dayKey = (offsetDays: number) => {
    const d = new Date(ref);
    d.setDate(d.getDate() + offsetDays);
    return toIsoDate(d);
  };

  const countByDate = new Map<string, number>();
  for (const ts of timestamps) {
    if (!ts) continue;
    const key = ts.slice(0, 10);
    countByDate.set(key, (countByDate.get(key) ?? 0) + 1);
  }

  const previousWeek: number[] = [];
  const thisWeek: number[] = [];

  for (let i = 13; i >= 7; i--) {
    previousWeek.push(countByDate.get(dayKey(-i)) ?? 0);
  }
  for (let i = 6; i >= 0; i--) {
    thisWeek.push(countByDate.get(dayKey(-i)) ?? 0);
  }

  const thisWeekTotal = thisWeek.reduce((s, v) => s + v, 0);
  const previousWeekTotal = previousWeek.reduce((s, v) => s + v, 0);

  let deltaPercent = 0;
  let direction: "up" | "down" | "flat" = "flat";

  if (previousWeekTotal === 0 && thisWeekTotal > 0) {
    deltaPercent = 100;
    direction = "up";
  } else if (previousWeekTotal > 0) {
    deltaPercent = Math.round(((thisWeekTotal - previousWeekTotal) / previousWeekTotal) * 100);
    direction = deltaPercent > 0 ? "up" : deltaPercent < 0 ? "down" : "flat";
  }

  return {
    previousWeek,
    thisWeek,
    thisWeekTotal,
    previousWeekTotal,
    deltaPercent: Math.abs(deltaPercent),
    direction,
  };
}

export function buildWeeklyApplicationBuckets(
  apps: TrackedJobApplication[],
  weeks = 8,
  referenceDate: Date = new Date()
): WeeklyMetricPoint[] {
  const ref = new Date(referenceDate);
  ref.setHours(0, 0, 0, 0);
  // Start of current week (Monday)
  const dayOfWeek = (ref.getDay() + 6) % 7;
  const currentWeekStart = new Date(ref);
  currentWeekStart.setDate(ref.getDate() - dayOfWeek);

  const buckets: WeeklyMetricPoint[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(currentWeekStart);
    start.setDate(currentWeekStart.getDate() - i * 7);
    const label = start.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    buckets.push({
      label,
      weekStart: toIsoDate(start),
      count: 0,
    });
  }

  for (const app of apps) {
    const rawDate = (app.applicationDate || app.createdAt || "").slice(0, 10);
    if (!rawDate) continue;
    for (let i = buckets.length - 1; i >= 0; i--) {
      if (rawDate >= buckets[i].weekStart) {
        buckets[i].count++;
        break;
      }
    }
  }

  return buckets;
}

export interface PipelineMetrics {
  total: number;
  active: number;
  confirmed: number;
  interviews: number;
  offers: number;
  rejected: number;
  responseRate: number;
  interviewRate: number;
  offerRate: number;
  followUpsDue: TrackedJobApplication[];
}

export function computePipelineMetrics(
  apps: TrackedJobApplication[],
  referenceDate: Date = new Date()
): PipelineMetrics {
  const total = apps.length;
  const active = apps.filter(
    (a) => a.status !== "Rejected" && a.status !== "Offer"
  ).length;
  const confirmed = apps.filter((a) => a.submittedConfirmed).length;
  const appliedOrBeyond = apps.filter((a) =>
    a.submittedConfirmed ||
    a.status === "Applied" ||
    a.status === "Interview" ||
    a.status === "Offer" ||
    a.status === "Rejected"
  ).length;
  const responded = apps.filter(
    (a) => a.status === "Interview" || a.status === "Offer"
  ).length;
  const interviews = apps.filter((a) => a.status === "Interview").length;
  const offers = apps.filter((a) => a.status === "Offer").length;
  const rejected = apps.filter((a) => a.status === "Rejected").length;

  const denom = appliedOrBeyond > 0 ? appliedOrBeyond : 0;
  const responseRate = denom > 0 ? Math.round((responded / denom) * 100) : 0;
  const interviewRate = denom > 0 ? Math.round(((interviews + offers) / denom) * 100) : 0;
  const offerRate = responded > 0 ? Math.round((offers / responded) * 100) : 0;

  const sevenDaysAgo = new Date(referenceDate);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const cutoff = toIsoDate(sevenDaysAgo);

  const followUpsDue = apps.filter((a) => {
    if (a.status === "Rejected" || a.status === "Offer") return false;
    const refDate = (a.applicationDate || a.updatedAt || "").slice(0, 10);
    return a.status === "Applied" && Boolean(refDate) && refDate <= cutoff;
  });

  return {
    total,
    active,
    confirmed,
    interviews,
    offers,
    rejected,
    responseRate,
    interviewRate,
    offerRate,
    followUpsDue,
  };
}

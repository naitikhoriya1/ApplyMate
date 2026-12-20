/**
 * ApplyMate — Interview, Contact & Analytics Types
 */

export const INTERVIEW_TYPES = [
  "Phone Screen",
  "Technical",
  "System Design",
  "Hiring Manager",
  "Final Round",
  "HR / Culture",
] as const;

export type InterviewType = (typeof INTERVIEW_TYPES)[number];

export const INTERVIEW_STATUSES = [
  "Scheduled",
  "Completed",
  "Cancelled",
] as const;

export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export interface InterviewEvent {
  id: string;
  applicationId?: string;
  companyName: string;
  jobTitle: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  durationMinutes: number;
  type: InterviewType;
  status: InterviewStatus;
  interviewerName: string;
  meetingLink: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContactRecord {
  id: string;
  name: string;
  role: string;
  company: string;
  email: string;
  phone: string;
  linkedin: string;
  linkedApplicationId?: string;
  followUpDate: string; // YYYY-MM-DD or ""
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyMetricPoint {
  label: string;
  weekStart: string; // YYYY-MM-DD
  count: number;
}

export interface SparklineSeries {
  previousWeek: number[];
  thisWeek: number[];
  thisWeekTotal: number;
  previousWeekTotal: number;
  deltaPercent: number;
  direction: "up" | "down" | "flat";
}

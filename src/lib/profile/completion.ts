/**
 * ApplyMate — Shared Candidate Profile Completion Calculator
 *
 * Pure utility shared across the Next.js Dashboard and Browser Extension Popup.
 */

import type { CandidateProfile } from "../../types/profile.ts";

export function computeProfileCompletion(p: CandidateProfile): number {
  const checks: boolean[] = [
    !!p.personal?.firstName?.trim(),
    !!p.personal?.lastName?.trim(),
    !!p.personal?.email?.trim(),
    !!p.personal?.phone?.trim(),
    !!p.personal?.location?.trim(),
    !!p.personal?.professionalTitle?.trim(),
    !!p.personal?.bio?.trim(),
    !!p.social?.linkedin?.trim(),
    !!p.social?.github?.trim(),
    Array.isArray(p.experience) && p.experience.length > 0,
    Array.isArray(p.education) && p.education.length > 0,
    Array.isArray(p.skills) && p.skills.length >= 5,
    !!p.preferences?.workAuthorization?.trim(),
    !!p.preferences?.noticePeriod?.trim(),
  ];
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
}


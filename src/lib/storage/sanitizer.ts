/**
 * ApplyMate — Data Sanitizer & Schema Healer
 *
 * Handles missing, corrupted, outdated, or invalid stored data.
 * Guarantees that whatever is retrieved from storage (localStorage,
 * browser.storage.local, or imported JSON) is healed into a strictly-typed,
 * valid CandidateProfile instance.
 */

import type { Experience, Education } from "@/types/profile";
import type { SanitizationResult } from "@/types/storage";
import { DEFAULT_PROFILE } from "../profile/defaultProfile.ts";
import { toSafeHttpUrl } from "../../utils/index.ts";

export function sanitizeProfileData(raw: unknown): SanitizationResult {
  const issues: string[] = [];

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      healed: true,
      issues: ["Stored data was empty or invalid JSON; restored default profile."],
      profile: structuredClone(DEFAULT_PROFILE),
    };
  }

  const obj = raw as Record<string, unknown>;
  const base = structuredClone(DEFAULT_PROFILE);

  const pickStr = (
    rec: Record<string, unknown>,
    key: string,
    fallback: string,
    label: string
  ): string => {
    if (typeof rec[key] === "string") return rec[key] as string;
    issues.push(`Repaired invalid/missing '${label}'.`);
    return fallback;
  };

  const pickBool = (
    rec: Record<string, unknown>,
    key: string,
    fallback: boolean,
    label: string
  ): boolean => {
    if (typeof rec[key] === "boolean") return rec[key] as boolean;
    issues.push(`Repaired invalid/missing '${label}'.`);
    return fallback;
  };

  const normalizeStringList = (val: unknown): string[] =>
    Array.from(
      new Set(
        (Array.isArray(val) ? val : [])
          .filter((s): s is string => typeof s === "string")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

  // 1. Personal Info
  let personal = base.personal;
  if (!obj.personal || typeof obj.personal !== "object" || Array.isArray(obj.personal)) {
    issues.push("Missing or invalid personal section; restored default.");
  } else {
    const rawP = obj.personal as Record<string, unknown>;
    personal = {
      firstName: pickStr(rawP, "firstName", base.personal.firstName, "personal.firstName"),
      lastName: pickStr(rawP, "lastName", base.personal.lastName, "personal.lastName"),
      professionalTitle: pickStr(
        rawP,
        "professionalTitle",
        base.personal.professionalTitle,
        "personal.professionalTitle"
      ),
      email: pickStr(rawP, "email", base.personal.email, "personal.email"),
      phone: pickStr(rawP, "phone", base.personal.phone, "personal.phone"),
      location: pickStr(rawP, "location", base.personal.location, "personal.location"),
      bio: pickStr(rawP, "bio", base.personal.bio, "personal.bio"),
    };
  }

  // 2. Social Links
  let social = base.social;
  if (!obj.social || typeof obj.social !== "object" || Array.isArray(obj.social)) {
    issues.push("Missing social links section; restored default.");
  } else {
    const rawS = obj.social as Record<string, unknown>;
    const sanitizeSocialUrl = (val: unknown, fallback: string, label: string): string => {
      if (typeof val !== "string") {
        issues.push(`Repaired invalid '${label}'.`);
        return fallback;
      }
      const trimmed = val.trim();
      if (!trimmed) return "";
      const safe = toSafeHttpUrl(trimmed);
      if (safe) return safe;
      // Preserve plain hostnames/strings unless they carry an explicit non-http scheme like javascript:
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
        issues.push(`Removed unsafe URL protocol from ${label}.`);
        return "";
      }
      return trimmed;
    };
    social = {
      linkedin: sanitizeSocialUrl(rawS.linkedin, base.social.linkedin, "social.linkedin"),
      github: sanitizeSocialUrl(rawS.github, base.social.github, "social.github"),
      portfolio: sanitizeSocialUrl(rawS.portfolio, base.social.portfolio, "social.portfolio"),
    };
  }

  // 3. Experience Array
  let experience = base.experience;
  if (!Array.isArray(obj.experience)) {
    issues.push("Experience was not an array; restored default experience.");
  } else {
    experience = obj.experience.map((item, idx): Experience => {
      if (!item || typeof item !== "object") {
        issues.push(`Experience index ${idx} was corrupted; created blank entry.`);
        return {
          id: `exp-${Date.now()}-${idx}`,
          company: "",
          role: "",
          startDate: "",
          endDate: "",
          current: false,
          description: "",
          skills: [],
        };
      }
      const expObj = item as Record<string, unknown>;
      const id =
        typeof expObj.id === "string" && expObj.id ? expObj.id : `exp-${Date.now()}-${idx}`;
      if (id !== expObj.id) {
        issues.push(`Generated missing id for experience[${idx}].`);
      }
      return {
        id,
        company: pickStr(expObj, "company", "", `experience[${idx}].company`),
        role: pickStr(expObj, "role", "", `experience[${idx}].role`),
        startDate: pickStr(expObj, "startDate", "", `experience[${idx}].startDate`),
        endDate: pickStr(expObj, "endDate", "", `experience[${idx}].endDate`),
        current: Boolean(expObj.current),
        description: pickStr(expObj, "description", "", `experience[${idx}].description`),
        skills: normalizeStringList(expObj.skills),
      };
    });
  }

  // 4. Education Array
  let education = base.education;
  if (!Array.isArray(obj.education)) {
    issues.push("Education was not an array; restored default education.");
  } else {
    education = obj.education.map((item, idx): Education => {
      if (!item || typeof item !== "object") {
        issues.push(`Education index ${idx} was corrupted; created blank entry.`);
        return {
          id: `edu-${Date.now()}-${idx}`,
          institution: "",
          degree: "",
          fieldOfStudy: "",
          startDate: "",
          endDate: "",
          current: false,
          grade: "",
        };
      }
      const eduObj = item as Record<string, unknown>;
      const id =
        typeof eduObj.id === "string" && eduObj.id ? eduObj.id : `edu-${Date.now()}-${idx}`;
      if (id !== eduObj.id) {
        issues.push(`Generated missing id for education[${idx}].`);
      }
      return {
        id,
        institution: pickStr(eduObj, "institution", "", `education[${idx}].institution`),
        degree: pickStr(eduObj, "degree", "", `education[${idx}].degree`),
        fieldOfStudy: pickStr(eduObj, "fieldOfStudy", "", `education[${idx}].fieldOfStudy`),
        startDate: pickStr(eduObj, "startDate", "", `education[${idx}].startDate`),
        endDate: pickStr(eduObj, "endDate", "", `education[${idx}].endDate`),
        current: Boolean(eduObj.current),
        grade: typeof eduObj.grade === "string" ? eduObj.grade : "",
      };
    });
  }

  // 5. Skills Array
  let skills = base.skills;
  if (!Array.isArray(obj.skills)) {
    issues.push("Skills was not an array; restored default skills list.");
  } else {
    skills = normalizeStringList(obj.skills);
  }

  // 6. Application Preferences
  let preferences = base.preferences;
  if (!obj.preferences || typeof obj.preferences !== "object" || Array.isArray(obj.preferences)) {
    issues.push("Application preferences missing; initialized with defaults.");
  } else {
    const rawPref = obj.preferences as Record<string, unknown>;
    preferences = {
      workAuthorization: pickStr(
        rawPref,
        "workAuthorization",
        base.preferences.workAuthorization,
        "preferences.workAuthorization"
      ),
      requiresSponsorship: pickBool(
        rawPref,
        "requiresSponsorship",
        base.preferences.requiresSponsorship,
        "preferences.requiresSponsorship"
      ),
      noticePeriod: pickStr(
        rawPref,
        "noticePeriod",
        base.preferences.noticePeriod,
        "preferences.noticePeriod"
      ),
      desiredSalary: pickStr(
        rawPref,
        "desiredSalary",
        base.preferences.desiredSalary,
        "preferences.desiredSalary"
      ),
      currency: pickStr(rawPref, "currency", base.preferences.currency, "preferences.currency"),
      openToRemote: pickBool(
        rawPref,
        "openToRemote",
        base.preferences.openToRemote,
        "preferences.openToRemote"
      ),
      preferredLocations: normalizeStringList(rawPref.preferredLocations),
      jobTitles: normalizeStringList(rawPref.jobTitles),
      willingToRelocate: pickBool(
        rawPref,
        "willingToRelocate",
        base.preferences.willingToRelocate,
        "preferences.willingToRelocate"
      ),
    };
  }

  // 7. Timestamp
  let updatedAt: string;
  if (obj.updatedAt === "") {
    updatedAt = "";
  } else if (typeof obj.updatedAt === "string" && !isNaN(Date.parse(obj.updatedAt))) {
    updatedAt = obj.updatedAt;
  } else {
    issues.push("Repaired invalid 'updatedAt' timestamp.");
    updatedAt = new Date().toISOString();
  }

  const healed = issues.length > 0;

  return {
    healed,
    issues,
    profile: {
      personal,
      social,
      experience,
      education,
      skills,
      preferences,
      updatedAt,
    },
  };
}


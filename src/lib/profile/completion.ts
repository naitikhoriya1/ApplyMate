/**
 * ApplyMate — Shared Candidate Profile Completion Calculator
 *
 * Pure utility shared across the Next.js Dashboard and Browser Extension Popup/Options.
 */

import type { CandidateProfile } from "../../types/profile.ts";

export interface RecommendedFieldStatus {
  key: string;
  label: string;
  section: string;
  completed: boolean;
}

export function getRecommendedFieldStatuses(
  p: CandidateProfile
): RecommendedFieldStatus[] {
  const hasAddress = Boolean(
    p.address?.city?.trim() ||
      p.address?.currentAddress?.trim() ||
      p.personal?.location?.trim()
  );
  const hasExperience =
    (Array.isArray(p.experience) && p.experience.length > 0) ||
    Boolean(p.professional?.totalExperience?.trim() || p.professional?.currentCompany?.trim());
  const hasEducation =
    (Array.isArray(p.education) && p.education.length > 0) ||
    Boolean(
      p.educationSummary?.degree?.trim() ||
        p.educationSummary?.institutionName?.trim() ||
        p.educationSummary?.collegeName?.trim()
    );
  const skillCount = new Set([
    ...(Array.isArray(p.skills) ? p.skills : []),
    ...(p.technicalSkills?.technicalSkills ?? []),
    ...(p.technicalSkills?.primarySkills ?? []),
  ]).size;
  const hasNotice = Boolean(
    p.preferences?.noticePeriod?.trim() || p.professional?.noticePeriod?.trim()
  );
  const hasExpectedSalary = Boolean(
    p.preferences?.desiredSalary?.trim() ||
      p.compensation?.expectedSalary?.trim() ||
      p.compensation?.expectedCtc?.trim()
  );
  const hasWorkAuth = Boolean(
    p.preferences?.workAuthorization?.trim() ||
      p.workAuthorizationDetails?.workAuthorizationStatus?.trim()
  );
  const hasHrAnswers = Boolean(
    p.hrQuestions?.tellMeAboutYourself?.trim() ||
      p.hrQuestions?.whyShouldWeHireYou?.trim() ||
      p.personal?.bio?.trim()
  );

  return [
    { key: "firstName", label: "First Name", section: "Personal", completed: !!p.personal?.firstName?.trim() },
    { key: "lastName", label: "Last Name", section: "Personal", completed: !!p.personal?.lastName?.trim() },
    { key: "email", label: "Email Address", section: "Personal", completed: !!p.personal?.email?.trim() },
    { key: "phone", label: "Phone Number", section: "Personal", completed: !!p.personal?.phone?.trim() },
    { key: "location", label: "City / Location", section: "Address", completed: hasAddress },
    { key: "professionalTitle", label: "Current Title / Role", section: "Professional", completed: !!p.personal?.professionalTitle?.trim() || !!p.professional?.currentJobTitle?.trim() },
    { key: "bio", label: "Professional Bio / Summary", section: "Personal", completed: !!p.personal?.bio?.trim() || !!p.hrQuestions?.professionalSummary?.trim() },
    { key: "linkedin", label: "LinkedIn URL", section: "Online Profiles", completed: !!p.social?.linkedin?.trim() },
    { key: "github", label: "GitHub / Portfolio URL", section: "Online Profiles", completed: !!p.social?.github?.trim() || !!p.social?.portfolio?.trim() },
    { key: "experience", label: "Work Experience", section: "Professional", completed: hasExperience },
    { key: "education", label: "Education Details", section: "Education", completed: hasEducation },
    { key: "skills", label: "Technical Skills (5+)", section: "Skills", completed: skillCount >= 5 },
    { key: "workAuthorization", label: "Work Authorization", section: "Work Auth", completed: hasWorkAuth },
    { key: "noticePeriod", label: "Notice Period", section: "Professional", completed: hasNotice },
    { key: "expectedSalary", label: "Expected Salary / CTC", section: "Compensation", completed: hasExpectedSalary },
    { key: "hrQuestions", label: "HR / Screening Answers", section: "HR Questions", completed: hasHrAnswers },
  ];
}

export function getMissingRecommendedFields(
  p: CandidateProfile
): RecommendedFieldStatus[] {
  return getRecommendedFieldStatuses(p).filter((item) => !item.completed);
}

export function computeProfileCompletion(p: CandidateProfile): number {
  const checks = getRecommendedFieldStatuses(p);
  const done = checks.filter((c) => c.completed).length;
  return Math.round((done / checks.length) * 100);
}

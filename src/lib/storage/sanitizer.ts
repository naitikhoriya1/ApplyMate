/**
 * ApplyMate — Data Sanitizer & Schema Healer
 *
 * Handles missing, corrupted, outdated, or invalid stored data.
 * Guarantees that whatever is retrieved from storage (localStorage,
 * browser.storage.local, or imported JSON) is healed into a strictly-typed,
 * valid CandidateProfile instance while keeping legacy v1 profiles backward-compatible.
 */

import type {
  AddressInfo,
  CompensationInfo,
  DocumentNotesProfile,
  Education,
  EducationSummary,
  Experience,
  HRQuestionsProfile,
  ProfessionalInfo,
  TechnicalSkillsProfile,
  WorkAuthorizationDetails,
} from "@/types/profile";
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
    label: string,
    optional = false
  ): string => {
    if (typeof rec[key] === "string") return rec[key] as string;
    if (!optional || rec[key] !== undefined) {
      issues.push(`Repaired invalid/missing '${label}'.`);
    }
    return fallback;
  };

  const pickBool = (
    rec: Record<string, unknown>,
    key: string,
    fallback: boolean,
    label: string,
    optional = false
  ): boolean => {
    if (typeof rec[key] === "boolean") return rec[key] as boolean;
    if (!optional || rec[key] !== undefined) {
      issues.push(`Repaired invalid/missing '${label}'.`);
    }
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

  const sanitizeSocialUrl = (
    val: unknown,
    fallback: string,
    label: string,
    optional = false
  ): string => {
    if (typeof val !== "string") {
      if (!optional || val !== undefined) {
        issues.push(`Repaired invalid '${label}'.`);
      }
      return fallback;
    }
    const trimmed = val.trim();
    if (!trimmed) return "";
    const safe = toSafeHttpUrl(trimmed);
    if (safe) return safe;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      issues.push(`Removed unsafe URL protocol from ${label}.`);
      return "";
    }
    return trimmed;
  };

  // 1. Personal Info
  let personal = base.personal;
  if (!obj.personal || typeof obj.personal !== "object" || Array.isArray(obj.personal)) {
    issues.push("Missing or invalid personal section; restored default.");
  } else {
    const rawP = obj.personal as Record<string, unknown>;
    personal = {
      firstName: pickStr(rawP, "firstName", base.personal.firstName, "personal.firstName"),
      middleName: pickStr(rawP, "middleName", base.personal.middleName ?? "", "personal.middleName", true),
      lastName: pickStr(rawP, "lastName", base.personal.lastName, "personal.lastName"),
      fullName: pickStr(rawP, "fullName", base.personal.fullName ?? "", "personal.fullName", true),
      professionalTitle: pickStr(
        rawP,
        "professionalTitle",
        base.personal.professionalTitle,
        "personal.professionalTitle"
      ),
      email: pickStr(rawP, "email", base.personal.email, "personal.email"),
      phone: pickStr(rawP, "phone", base.personal.phone, "personal.phone"),
      countryCode: pickStr(rawP, "countryCode", base.personal.countryCode ?? "", "personal.countryCode", true),
      location: pickStr(rawP, "location", base.personal.location, "personal.location"),
      bio: pickStr(rawP, "bio", base.personal.bio, "personal.bio"),
      dateOfBirth: pickStr(rawP, "dateOfBirth", base.personal.dateOfBirth ?? "", "personal.dateOfBirth", true),
      gender: pickStr(rawP, "gender", base.personal.gender ?? "", "personal.gender", true),
      nationality: pickStr(rawP, "nationality", base.personal.nationality ?? "", "personal.nationality", true),
      maritalStatus: pickStr(rawP, "maritalStatus", base.personal.maritalStatus ?? "", "personal.maritalStatus", true),
    };
  }

  // 2. Social Links
  let social = base.social;
  if (!obj.social || typeof obj.social !== "object" || Array.isArray(obj.social)) {
    issues.push("Missing social links section; restored default.");
  } else {
    const rawS = obj.social as Record<string, unknown>;
    social = {
      linkedin: sanitizeSocialUrl(rawS.linkedin, base.social.linkedin, "social.linkedin"),
      github: sanitizeSocialUrl(rawS.github, base.social.github, "social.github"),
      portfolio: sanitizeSocialUrl(rawS.portfolio, base.social.portfolio, "social.portfolio"),
      personalWebsite: sanitizeSocialUrl(
        rawS.personalWebsite,
        base.social.personalWebsite ?? "",
        "social.personalWebsite",
        true
      ),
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
        collegeName: typeof eduObj.collegeName === "string" ? eduObj.collegeName : "",
        universityName: typeof eduObj.universityName === "string" ? eduObj.universityName : "",
        specialization: typeof eduObj.specialization === "string" ? eduObj.specialization : "",
        educationLevel: typeof eduObj.educationLevel === "string" ? eduObj.educationLevel : "",
        cgpa: typeof eduObj.cgpa === "string" ? eduObj.cgpa : "",
        percentage: typeof eduObj.percentage === "string" ? eduObj.percentage : "",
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
    const rawWorkMode = rawPref.preferredWorkMode;
    const validWorkMode =
      rawWorkMode === "Remote" ||
      rawWorkMode === "Hybrid" ||
      rawWorkMode === "On-site" ||
      rawWorkMode === "Flexible" ||
      rawWorkMode === ""
        ? rawWorkMode
        : "";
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
      preferredJobRole: pickStr(rawPref, "preferredJobRole", "", "preferences.preferredJobRole", true),
      currentLocation: pickStr(rawPref, "currentLocation", "", "preferences.currentLocation", true),
      preferredWorkMode: validWorkMode,
      preferredShift: pickStr(rawPref, "preferredShift", "", "preferences.preferredShift", true),
      willingToWorkNightShifts: pickBool(
        rawPref,
        "willingToWorkNightShifts",
        false,
        "preferences.willingToWorkNightShifts",
        true
      ),
      willingToTravel: pickBool(rawPref, "willingToTravel", false, "preferences.willingToTravel", true),
      interviewAvailability: pickStr(
        rawPref,
        "interviewAvailability",
        "",
        "preferences.interviewAvailability",
        true
      ),
    };
  }

  // Helper to sanitize optional flat/typed v2 sections without breaking legacy profiles
  const sanitizeSectionObject = <T extends Record<string, unknown>>(
    sectionKey: string,
    defaults: T,
    mapper: (rawSec: Record<string, unknown>, baseSec: T) => T
  ): T => {
    const rawSec = obj[sectionKey];
    if (rawSec === undefined) return structuredClone(defaults);
    if (!rawSec || typeof rawSec !== "object" || Array.isArray(rawSec)) {
      issues.push(`Invalid '${sectionKey}' section; restored defaults.`);
      return structuredClone(defaults);
    }
    return mapper(rawSec as Record<string, unknown>, structuredClone(defaults));
  };

  const address = sanitizeSectionObject<AddressInfo & Record<string, unknown>>(
    "address",
    base.address as AddressInfo & Record<string, unknown>,
    (r, d) => ({
      currentAddress: pickStr(r, "currentAddress", d.currentAddress, "address.currentAddress", true),
      permanentAddress: pickStr(r, "permanentAddress", d.permanentAddress, "address.permanentAddress", true),
      houseNumber: pickStr(r, "houseNumber", d.houseNumber, "address.houseNumber", true),
      streetName: pickStr(r, "streetName", d.streetName, "address.streetName", true),
      city: pickStr(r, "city", d.city, "address.city", true),
      state: pickStr(r, "state", d.state, "address.state", true),
      country: pickStr(r, "country", d.country, "address.country", true),
      pinCode: pickStr(r, "pinCode", d.pinCode, "address.pinCode", true),
      sameAsPermanent: pickBool(r, "sameAsPermanent", d.sameAsPermanent, "address.sameAsPermanent", true),
    })
  );

  const professional = sanitizeSectionObject<ProfessionalInfo & Record<string, unknown>>(
    "professional",
    base.professional as ProfessionalInfo & Record<string, unknown>,
    (r, d) => ({
      currentCompany: pickStr(r, "currentCompany", d.currentCompany, "professional.currentCompany", true),
      currentJobTitle: pickStr(r, "currentJobTitle", d.currentJobTitle, "professional.currentJobTitle", true),
      currentDesignation: pickStr(r, "currentDesignation", d.currentDesignation, "professional.currentDesignation", true),
      currentEmploymentStatus: pickStr(r, "currentEmploymentStatus", d.currentEmploymentStatus, "professional.currentEmploymentStatus", true),
      totalExperience: pickStr(r, "totalExperience", d.totalExperience, "professional.totalExperience", true),
      relevantExperience: pickStr(r, "relevantExperience", d.relevantExperience, "professional.relevantExperience", true),
      experienceYears: pickStr(r, "experienceYears", d.experienceYears, "professional.experienceYears", true),
      experienceMonths: pickStr(r, "experienceMonths", d.experienceMonths, "professional.experienceMonths", true),
      internshipExperience: pickStr(r, "internshipExperience", d.internshipExperience, "professional.internshipExperience", true),
      previousCompany: pickStr(r, "previousCompany", d.previousCompany, "professional.previousCompany", true),
      previousJobTitle: pickStr(r, "previousJobTitle", d.previousJobTitle, "professional.previousJobTitle", true),
      previousEmploymentDescription: pickStr(r, "previousEmploymentDescription", d.previousEmploymentDescription, "professional.previousEmploymentDescription", true),
      noticePeriod: pickStr(r, "noticePeriod", d.noticePeriod, "professional.noticePeriod", true),
      noticePeriodDays: pickStr(r, "noticePeriodDays", d.noticePeriodDays, "professional.noticePeriodDays", true),
      servingNoticePeriod: pickBool(r, "servingNoticePeriod", d.servingNoticePeriod, "professional.servingNoticePeriod", true),
      availableToJoin: pickStr(r, "availableToJoin", d.availableToJoin, "professional.availableToJoin", true),
      immediateJoiner: pickBool(r, "immediateJoiner", d.immediateJoiner, "professional.immediateJoiner", true),
      expectedJoiningDate: pickStr(r, "expectedJoiningDate", d.expectedJoiningDate, "professional.expectedJoiningDate", true),
      lastWorkingDate: pickStr(r, "lastWorkingDate", d.lastWorkingDate, "professional.lastWorkingDate", true),
    })
  );

  const compensation = sanitizeSectionObject<CompensationInfo & Record<string, unknown>>(
    "compensation",
    base.compensation as CompensationInfo & Record<string, unknown>,
    (r, d) => ({
      currentSalary: pickStr(r, "currentSalary", d.currentSalary, "compensation.currentSalary", true),
      currentCtc: pickStr(r, "currentCtc", d.currentCtc, "compensation.currentCtc", true),
      currentAnnualCtc: pickStr(r, "currentAnnualCtc", d.currentAnnualCtc, "compensation.currentAnnualCtc", true),
      currentMonthlySalary: pickStr(r, "currentMonthlySalary", d.currentMonthlySalary, "compensation.currentMonthlySalary", true),
      expectedSalary: pickStr(r, "expectedSalary", d.expectedSalary, "compensation.expectedSalary", true),
      expectedCtc: pickStr(r, "expectedCtc", d.expectedCtc, "compensation.expectedCtc", true),
      expectedAnnualCtc: pickStr(r, "expectedAnnualCtc", d.expectedAnnualCtc, "compensation.expectedAnnualCtc", true),
      expectedMonthlySalary: pickStr(r, "expectedMonthlySalary", d.expectedMonthlySalary, "compensation.expectedMonthlySalary", true),
      salaryCurrency: pickStr(r, "salaryCurrency", d.salaryCurrency, "compensation.salaryCurrency", true),
      salaryNegotiable: pickBool(r, "salaryNegotiable", d.salaryNegotiable, "compensation.salaryNegotiable", true),
    })
  );

  const educationSummary = sanitizeSectionObject<EducationSummary & Record<string, unknown>>(
    "educationSummary",
    base.educationSummary as EducationSummary & Record<string, unknown>,
    (r, d) => ({
      highestQualification: pickStr(r, "highestQualification", d.highestQualification, "educationSummary.highestQualification", true),
      degree: pickStr(r, "degree", d.degree, "educationSummary.degree", true),
      educationLevel: pickStr(r, "educationLevel", d.educationLevel, "educationSummary.educationLevel", true),
      fieldOfStudy: pickStr(r, "fieldOfStudy", d.fieldOfStudy, "educationSummary.fieldOfStudy", true),
      specialization: pickStr(r, "specialization", d.specialization, "educationSummary.specialization", true),
      collegeName: pickStr(r, "collegeName", d.collegeName, "educationSummary.collegeName", true),
      universityName: pickStr(r, "universityName", d.universityName, "educationSummary.universityName", true),
      institutionName: pickStr(r, "institutionName", d.institutionName, "educationSummary.institutionName", true),
      graduationYear: pickStr(r, "graduationYear", d.graduationYear, "educationSummary.graduationYear", true),
      yearOfPassing: pickStr(r, "yearOfPassing", d.yearOfPassing, "educationSummary.yearOfPassing", true),
      educationStartYear: pickStr(r, "educationStartYear", d.educationStartYear, "educationSummary.educationStartYear", true),
      educationEndYear: pickStr(r, "educationEndYear", d.educationEndYear, "educationSummary.educationEndYear", true),
      cgpa: pickStr(r, "cgpa", d.cgpa, "educationSummary.cgpa", true),
      percentage: pickStr(r, "percentage", d.percentage, "educationSummary.percentage", true),
      academicProjects: pickStr(r, "academicProjects", d.academicProjects, "educationSummary.academicProjects", true),
      certifications: pickStr(r, "certifications", d.certifications, "educationSummary.certifications", true),
    })
  );

  const technicalSkills = sanitizeSectionObject<TechnicalSkillsProfile & Record<string, unknown>>(
    "technicalSkills",
    base.technicalSkills as TechnicalSkillsProfile & Record<string, unknown>,
    (r, d) => ({
      technicalSkills: normalizeStringList(r.technicalSkills),
      primarySkills: normalizeStringList(r.primarySkills),
      secondarySkills: normalizeStringList(r.secondarySkills),
      programmingLanguages: normalizeStringList(r.programmingLanguages),
      frameworks: normalizeStringList(r.frameworks),
      testingTools: normalizeStringList(r.testingTools),
      automationTestingTools: normalizeStringList(r.automationTestingTools),
      apiTestingTools: normalizeStringList(r.apiTestingTools),
      databaseSkills: normalizeStringList(r.databaseSkills),
      toolsAndTechnologies: normalizeStringList(r.toolsAndTechnologies),
      manualTestingExperience: pickStr(r, "manualTestingExperience", d.manualTestingExperience, "technicalSkills.manualTestingExperience", true),
      automationTestingExperience: pickStr(r, "automationTestingExperience", d.automationTestingExperience, "technicalSkills.automationTestingExperience", true),
      apiTestingExperience: pickStr(r, "apiTestingExperience", d.apiTestingExperience, "technicalSkills.apiTestingExperience", true),
      seleniumExperience: pickStr(r, "seleniumExperience", d.seleniumExperience, "technicalSkills.seleniumExperience", true),
      playwrightExperience: pickStr(r, "playwrightExperience", d.playwrightExperience, "technicalSkills.playwrightExperience", true),
      cypressExperience: pickStr(r, "cypressExperience", d.cypressExperience, "technicalSkills.cypressExperience", true),
      sqlExperience: pickStr(r, "sqlExperience", d.sqlExperience, "technicalSkills.sqlExperience", true),
      skillSummary: pickStr(r, "skillSummary", d.skillSummary, "technicalSkills.skillSummary", true),
    })
  );

  const workAuthorizationDetails = sanitizeSectionObject<WorkAuthorizationDetails & Record<string, unknown>>(
    "workAuthorizationDetails",
    base.workAuthorizationDetails as WorkAuthorizationDetails & Record<string, unknown>,
    (r, d) => ({
      authorizedToWork: pickBool(r, "authorizedToWork", d.authorizedToWork, "workAuthorizationDetails.authorizedToWork", true),
      workAuthorizationStatus: pickStr(r, "workAuthorizationStatus", d.workAuthorizationStatus, "workAuthorizationDetails.workAuthorizationStatus", true),
      visaStatus: pickStr(r, "visaStatus", d.visaStatus, "workAuthorizationDetails.visaStatus", true),
      requireVisaSponsorship: pickBool(r, "requireVisaSponsorship", d.requireVisaSponsorship, "workAuthorizationDetails.requireVisaSponsorship", true),
      validPassport: pickBool(r, "validPassport", d.validPassport, "workAuthorizationDetails.validPassport", true),
      willingToUndergoBackgroundVerification: pickBool(
        r,
        "willingToUndergoBackgroundVerification",
        d.willingToUndergoBackgroundVerification,
        "workAuthorizationDetails.willingToUndergoBackgroundVerification",
        true
      ),
    })
  );

  const hrQuestions = sanitizeSectionObject<HRQuestionsProfile & Record<string, unknown>>(
    "hrQuestions",
    base.hrQuestions as HRQuestionsProfile & Record<string, unknown>,
    (r, d) => ({
      tellMeAboutYourself: pickStr(r, "tellMeAboutYourself", d.tellMeAboutYourself, "hrQuestions.tellMeAboutYourself", true),
      professionalSummary: pickStr(r, "professionalSummary", d.professionalSummary, "hrQuestions.professionalSummary", true),
      careerObjective: pickStr(r, "careerObjective", d.careerObjective, "hrQuestions.careerObjective", true),
      whyShouldWeHireYou: pickStr(r, "whyShouldWeHireYou", d.whyShouldWeHireYou, "hrQuestions.whyShouldWeHireYou", true),
      whyInterestedInRole: pickStr(r, "whyInterestedInRole", d.whyInterestedInRole, "hrQuestions.whyInterestedInRole", true),
      whyJoinCompany: pickStr(r, "whyJoinCompany", d.whyJoinCompany, "hrQuestions.whyJoinCompany", true),
      whyLookingForChange: pickStr(r, "whyLookingForChange", d.whyLookingForChange, "hrQuestions.whyLookingForChange", true),
      strengths: pickStr(r, "strengths", d.strengths, "hrQuestions.strengths", true),
      weaknesses: pickStr(r, "weaknesses", d.weaknesses, "hrQuestions.weaknesses", true),
      careerGoals: pickStr(r, "careerGoals", d.careerGoals, "hrQuestions.careerGoals", true),
      greatestAchievement: pickStr(r, "greatestAchievement", d.greatestAchievement, "hrQuestions.greatestAchievement", true),
      relevantProjectExperience: pickStr(r, "relevantProjectExperience", d.relevantProjectExperience, "hrQuestions.relevantProjectExperience", true),
      problemSolvingExperience: pickStr(r, "problemSolvingExperience", d.problemSolvingExperience, "hrQuestions.problemSolvingExperience", true),
      additionalInformation: pickStr(r, "additionalInformation", d.additionalInformation, "hrQuestions.additionalInformation", true),
      coverLetter: pickStr(r, "coverLetter", d.coverLetter, "hrQuestions.coverLetter", true),
      recruiterMessage: pickStr(r, "recruiterMessage", d.recruiterMessage, "hrQuestions.recruiterMessage", true),
    })
  );

  const documents = sanitizeSectionObject<DocumentNotesProfile & Record<string, unknown>>(
    "documents",
    base.documents as DocumentNotesProfile & Record<string, unknown>,
    (r, d) => ({
      resume: pickStr(r, "resume", d.resume, "documents.resume", true),
      coverLetter: pickStr(r, "coverLetter", d.coverLetter, "documents.coverLetter", true),
      profilePhoto: pickStr(r, "profilePhoto", d.profilePhoto, "documents.profilePhoto", true),
      portfolio: pickStr(r, "portfolio", d.portfolio, "documents.portfolio", true),
      certificates: pickStr(r, "certificates", d.certificates, "documents.certificates", true),
      academicTranscript: pickStr(r, "academicTranscript", d.academicTranscript, "documents.academicTranscript", true),
      experienceLetter: pickStr(r, "experienceLetter", d.experienceLetter, "documents.experienceLetter", true),
      payslip: pickStr(r, "payslip", d.payslip, "documents.payslip", true),
      otherDocuments: pickStr(r, "otherDocuments", d.otherDocuments, "documents.otherDocuments", true),
    })
  );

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
      address,
      professional,
      compensation,
      educationSummary,
      technicalSkills,
      workAuthorizationDetails,
      hrQuestions,
      documents,
      updatedAt,
    },
  };
}

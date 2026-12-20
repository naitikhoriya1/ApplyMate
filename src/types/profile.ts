/**
 * ApplyMate — Canonical Profile Types
 *
 * Single source of truth for all candidate data shapes.
 * Used by: dashboard, profile page, extension options, resume manager, extension autofill.
 */

// ─── Personal / Contact ──────────────────────────────────────────────────────

export interface PersonalInfo {
  firstName: string;
  middleName?: string;
  lastName: string;
  fullName?: string;
  professionalTitle: string;
  email: string;
  phone: string;
  countryCode?: string;
  location: string;
  bio: string;
  dateOfBirth?: string;
  gender?: string;
  nationality?: string;
  maritalStatus?: string;
}

export interface SocialLinks {
  linkedin: string;
  github: string;
  portfolio: string;
  personalWebsite?: string;
}

// ─── Address ─────────────────────────────────────────────────────────────────

export interface AddressInfo {
  currentAddress: string;
  permanentAddress: string;
  houseNumber: string;
  streetName: string;
  city: string;
  state: string;
  country: string;
  pinCode: string;
  sameAsPermanent: boolean;
}

// ─── Experience & Professional Summary ───────────────────────────────────────

export interface Experience {
  id: string;
  company: string;
  role: string;
  startDate: string; // e.g. "2026-05"
  endDate: string;   // e.g. "2026-08" | "" (empty = current)
  current: boolean;
  description: string;
  skills: string[];
}

export interface ProfessionalInfo {
  currentCompany: string;
  currentJobTitle: string;
  currentDesignation: string;
  currentEmploymentStatus: string;
  totalExperience: string;
  relevantExperience: string;
  experienceYears: string;
  experienceMonths: string;
  internshipExperience: string;
  previousCompany: string;
  previousJobTitle: string;
  previousEmploymentDescription: string;
  noticePeriod: string;
  noticePeriodDays: string;
  servingNoticePeriod: boolean;
  availableToJoin: string;
  immediateJoiner: boolean;
  expectedJoiningDate: string;
  lastWorkingDate: string;
}

// ─── Compensation ────────────────────────────────────────────────────────────

export interface CompensationInfo {
  currentSalary: string;
  currentCtc: string;
  currentAnnualCtc: string;
  currentMonthlySalary: string;
  expectedSalary: string;
  expectedCtc: string;
  expectedAnnualCtc: string;
  expectedMonthlySalary: string;
  salaryCurrency: string;
  salaryNegotiable: boolean;
}

// ─── Education ────────────────────────────────────────────────────────────────

export interface Education {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string;
  endDate: string;
  current: boolean;
  grade?: string;
  collegeName?: string;
  universityName?: string;
  specialization?: string;
  educationLevel?: string;
  cgpa?: string;
  percentage?: string;
}

export interface EducationSummary {
  highestQualification: string;
  degree: string;
  educationLevel: string;
  fieldOfStudy: string;
  specialization: string;
  collegeName: string;
  universityName: string;
  institutionName: string;
  graduationYear: string;
  yearOfPassing: string;
  educationStartYear: string;
  educationEndYear: string;
  cgpa: string;
  percentage: string;
  academicProjects: string;
  certifications: string;
}

// ─── Technical Skills ─────────────────────────────────────────────────────────

export interface TechnicalSkillsProfile {
  technicalSkills: string[];
  primarySkills: string[];
  secondarySkills: string[];
  programmingLanguages: string[];
  frameworks: string[];
  testingTools: string[];
  automationTestingTools: string[];
  apiTestingTools: string[];
  databaseSkills: string[];
  toolsAndTechnologies: string[];
  manualTestingExperience: string;
  automationTestingExperience: string;
  apiTestingExperience: string;
  seleniumExperience: string;
  playwrightExperience: string;
  cypressExperience: string;
  sqlExperience: string;
  skillSummary: string;
}

// ─── Application Preferences & Work Authorization ─────────────────────────────

export interface ApplicationPreferences {
  workAuthorization: string;
  requiresSponsorship: boolean;
  noticePeriod: string;
  desiredSalary: string;
  currency: string;
  openToRemote: boolean;
  preferredLocations: string[];
  jobTitles: string[];
  willingToRelocate: boolean;
  preferredJobRole?: string;
  currentLocation?: string;
  preferredWorkMode?: "Remote" | "Hybrid" | "On-site" | "Flexible" | "";
  preferredShift?: string;
  willingToWorkNightShifts?: boolean;
  willingToTravel?: boolean;
  interviewAvailability?: string;
}

export interface WorkAuthorizationDetails {
  authorizedToWork: boolean;
  workAuthorizationStatus: string;
  visaStatus: string;
  requireVisaSponsorship: boolean;
  validPassport: boolean;
  willingToUndergoBackgroundVerification: boolean;
}

// ─── HR & Application Questions ──────────────────────────────────────────────

export interface HRQuestionsProfile {
  tellMeAboutYourself: string;
  professionalSummary: string;
  careerObjective: string;
  whyShouldWeHireYou: string;
  whyInterestedInRole: string;
  whyJoinCompany: string;
  whyLookingForChange: string;
  strengths: string;
  weaknesses: string;
  careerGoals: string;
  greatestAchievement: string;
  relevantProjectExperience: string;
  problemSolvingExperience: string;
  additionalInformation: string;
  coverLetter: string;
  recruiterMessage: string;
}

// ─── Document Metadata (PDF binaries stay strictly in IndexedDB) ──────────────

export interface DocumentNotesProfile {
  resume: string;
  coverLetter: string;
  profilePhoto: string;
  portfolio: string;
  certificates: string;
  academicTranscript: string;
  experienceLetter: string;
  payslip: string;
  otherDocuments: string;
}

// ─── Root Profile ─────────────────────────────────────────────────────────────

export interface CandidateProfile {
  personal: PersonalInfo;
  social: SocialLinks;
  experience: Experience[];
  education: Education[];
  skills: string[];
  preferences: ApplicationPreferences;
  address?: AddressInfo;
  professional?: ProfessionalInfo;
  compensation?: CompensationInfo;
  educationSummary?: EducationSummary;
  technicalSkills?: TechnicalSkillsProfile;
  workAuthorizationDetails?: WorkAuthorizationDetails;
  hrQuestions?: HRQuestionsProfile;
  documents?: DocumentNotesProfile;
  updatedAt: string; // ISO timestamp
}

// ─── Validation errors map ────────────────────────────────────────────────────

export type ValidationErrors<T> = Partial<Record<keyof T, string>>;

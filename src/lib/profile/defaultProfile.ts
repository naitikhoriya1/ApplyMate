/**
 * ApplyMate — Clean Initial Profile Template
 *
 * Production runs always start from a blank `EMPTY_PROFILE` so each user
 * configures their own profile manually or via PDF resume import.
 */

import type {
  AddressInfo,
  CandidateProfile,
  CompensationInfo,
  DocumentNotesProfile,
  EducationSummary,
  HRQuestionsProfile,
  ProfessionalInfo,
  TechnicalSkillsProfile,
  WorkAuthorizationDetails,
} from "@/types/profile";

export const EMPTY_ADDRESS: AddressInfo = {
  currentAddress: "",
  permanentAddress: "",
  houseNumber: "",
  streetName: "",
  city: "",
  state: "",
  country: "",
  pinCode: "",
  sameAsPermanent: false,
};

export const EMPTY_PROFESSIONAL: ProfessionalInfo = {
  currentCompany: "",
  currentJobTitle: "",
  currentDesignation: "",
  currentEmploymentStatus: "",
  totalExperience: "",
  relevantExperience: "",
  experienceYears: "",
  experienceMonths: "",
  internshipExperience: "",
  previousCompany: "",
  previousJobTitle: "",
  previousEmploymentDescription: "",
  noticePeriod: "",
  noticePeriodDays: "",
  servingNoticePeriod: false,
  availableToJoin: "",
  immediateJoiner: false,
  expectedJoiningDate: "",
  lastWorkingDate: "",
};

export const EMPTY_COMPENSATION: CompensationInfo = {
  currentSalary: "",
  currentCtc: "",
  currentAnnualCtc: "",
  currentMonthlySalary: "",
  expectedSalary: "",
  expectedCtc: "",
  expectedAnnualCtc: "",
  expectedMonthlySalary: "",
  salaryCurrency: "INR",
  salaryNegotiable: true,
};

export const EMPTY_EDUCATION_SUMMARY: EducationSummary = {
  highestQualification: "",
  degree: "",
  educationLevel: "",
  fieldOfStudy: "",
  specialization: "",
  collegeName: "",
  universityName: "",
  institutionName: "",
  graduationYear: "",
  yearOfPassing: "",
  educationStartYear: "",
  educationEndYear: "",
  cgpa: "",
  percentage: "",
  academicProjects: "",
  certifications: "",
};

export const EMPTY_TECHNICAL_SKILLS: TechnicalSkillsProfile = {
  technicalSkills: [],
  primarySkills: [],
  secondarySkills: [],
  programmingLanguages: [],
  frameworks: [],
  testingTools: [],
  automationTestingTools: [],
  apiTestingTools: [],
  databaseSkills: [],
  toolsAndTechnologies: [],
  manualTestingExperience: "",
  automationTestingExperience: "",
  apiTestingExperience: "",
  seleniumExperience: "",
  playwrightExperience: "",
  cypressExperience: "",
  sqlExperience: "",
  skillSummary: "",
};

export const EMPTY_WORK_AUTHORIZATION_DETAILS: WorkAuthorizationDetails = {
  authorizedToWork: true,
  workAuthorizationStatus: "",
  visaStatus: "",
  requireVisaSponsorship: false,
  validPassport: false,
  willingToUndergoBackgroundVerification: true,
};

export const EMPTY_HR_QUESTIONS: HRQuestionsProfile = {
  tellMeAboutYourself: "",
  professionalSummary: "",
  careerObjective: "",
  whyShouldWeHireYou: "",
  whyInterestedInRole: "",
  whyJoinCompany: "",
  whyLookingForChange: "",
  strengths: "",
  weaknesses: "",
  careerGoals: "",
  greatestAchievement: "",
  relevantProjectExperience: "",
  problemSolvingExperience: "",
  additionalInformation: "",
  coverLetter: "",
  recruiterMessage: "",
};

export const EMPTY_DOCUMENTS: DocumentNotesProfile = {
  resume: "",
  coverLetter: "",
  profilePhoto: "",
  portfolio: "",
  certificates: "",
  academicTranscript: "",
  experienceLetter: "",
  payslip: "",
  otherDocuments: "",
};

export const EMPTY_PROFILE: CandidateProfile = {
  personal: {
    firstName: "",
    middleName: "",
    lastName: "",
    fullName: "",
    professionalTitle: "",
    email: "",
    phone: "",
    countryCode: "",
    location: "",
    bio: "",
    dateOfBirth: "",
    gender: "",
    nationality: "",
    maritalStatus: "",
  },
  social: {
    linkedin: "",
    github: "",
    portfolio: "",
    personalWebsite: "",
  },
  experience: [],
  education: [],
  skills: [],
  preferences: {
    workAuthorization: "",
    requiresSponsorship: false,
    noticePeriod: "",
    desiredSalary: "",
    currency: "INR",
    openToRemote: true,
    preferredLocations: [],
    jobTitles: [],
    willingToRelocate: false,
    preferredJobRole: "",
    currentLocation: "",
    preferredWorkMode: "",
    preferredShift: "",
    willingToWorkNightShifts: false,
    willingToTravel: false,
    interviewAvailability: "",
  },
  address: { ...EMPTY_ADDRESS },
  professional: { ...EMPTY_PROFESSIONAL },
  compensation: { ...EMPTY_COMPENSATION },
  educationSummary: { ...EMPTY_EDUCATION_SUMMARY },
  technicalSkills: structuredClone(EMPTY_TECHNICAL_SKILLS),
  workAuthorizationDetails: { ...EMPTY_WORK_AUTHORIZATION_DETAILS },
  hrQuestions: { ...EMPTY_HR_QUESTIONS },
  documents: { ...EMPTY_DOCUMENTS },
  updatedAt: "",
};

/**
 * Returns a fresh, isolated deep clone of the empty candidate profile so callers
 * can never accidentally mutate the shared EMPTY_PROFILE / DEFAULT_PROFILE template.
 */
export function createEmptyProfile(): CandidateProfile {
  return structuredClone(EMPTY_PROFILE);
}

/**
 * Default fallback profile used when storage has not yet been initialized.
 * Kept identical to EMPTY_PROFILE so no hardcoded user details leak into runtime.
 */
export const DEFAULT_PROFILE: CandidateProfile = EMPTY_PROFILE;

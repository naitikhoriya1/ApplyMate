"use strict";
(() => {
  // src/lib/profile/defaultProfile.ts
  var EMPTY_ADDRESS = {
    currentAddress: "",
    permanentAddress: "",
    houseNumber: "",
    streetName: "",
    city: "",
    state: "",
    country: "",
    pinCode: "",
    sameAsPermanent: false
  };
  var EMPTY_PROFESSIONAL = {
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
    lastWorkingDate: ""
  };
  var EMPTY_COMPENSATION = {
    currentSalary: "",
    currentCtc: "",
    currentAnnualCtc: "",
    currentMonthlySalary: "",
    expectedSalary: "",
    expectedCtc: "",
    expectedAnnualCtc: "",
    expectedMonthlySalary: "",
    salaryCurrency: "INR",
    salaryNegotiable: true
  };
  var EMPTY_EDUCATION_SUMMARY = {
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
    certifications: ""
  };
  var EMPTY_TECHNICAL_SKILLS = {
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
    skillSummary: ""
  };
  var EMPTY_WORK_AUTHORIZATION_DETAILS = {
    authorizedToWork: true,
    workAuthorizationStatus: "",
    visaStatus: "",
    requireVisaSponsorship: false,
    validPassport: false,
    willingToUndergoBackgroundVerification: true
  };
  var EMPTY_HR_QUESTIONS = {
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
    recruiterMessage: ""
  };
  var EMPTY_DOCUMENTS = {
    resume: "",
    coverLetter: "",
    profilePhoto: "",
    portfolio: "",
    certificates: "",
    academicTranscript: "",
    experienceLetter: "",
    payslip: "",
    otherDocuments: ""
  };
  var EMPTY_PROFILE = {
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
      maritalStatus: ""
    },
    social: {
      linkedin: "",
      github: "",
      portfolio: "",
      personalWebsite: ""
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
      interviewAvailability: ""
    },
    address: { ...EMPTY_ADDRESS },
    professional: { ...EMPTY_PROFESSIONAL },
    compensation: { ...EMPTY_COMPENSATION },
    educationSummary: { ...EMPTY_EDUCATION_SUMMARY },
    technicalSkills: structuredClone(EMPTY_TECHNICAL_SKILLS),
    workAuthorizationDetails: { ...EMPTY_WORK_AUTHORIZATION_DETAILS },
    hrQuestions: { ...EMPTY_HR_QUESTIONS },
    documents: { ...EMPTY_DOCUMENTS },
    updatedAt: ""
  };
  var DEFAULT_PROFILE = EMPTY_PROFILE;

  // src/utils/index.ts
  function toSafeHttpUrl(raw) {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed || /\s/.test(trimmed)) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return null;
      }
      return parsed.toString();
    } catch {
      return null;
    }
  }

  // src/lib/storage/sanitizer.ts
  function sanitizeProfileData(raw) {
    const issues = [];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return {
        healed: true,
        issues: ["Stored data was empty or invalid JSON; restored default profile."],
        profile: structuredClone(DEFAULT_PROFILE)
      };
    }
    const obj = raw;
    const base = structuredClone(DEFAULT_PROFILE);
    const pickStr = (rec, key, fallback, label, optional = false) => {
      if (typeof rec[key] === "string") return rec[key];
      if (!optional || rec[key] !== void 0) {
        issues.push(`Repaired invalid/missing '${label}'.`);
      }
      return fallback;
    };
    const pickBool = (rec, key, fallback, label, optional = false) => {
      if (typeof rec[key] === "boolean") return rec[key];
      if (!optional || rec[key] !== void 0) {
        issues.push(`Repaired invalid/missing '${label}'.`);
      }
      return fallback;
    };
    const normalizeStringList = (val) => Array.from(
      new Set(
        (Array.isArray(val) ? val : []).filter((s) => typeof s === "string").map((s) => s.trim()).filter(Boolean)
      )
    );
    const sanitizeSocialUrl = (val, fallback, label, optional = false) => {
      if (typeof val !== "string") {
        if (!optional || val !== void 0) {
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
    let personal = base.personal;
    if (!obj.personal || typeof obj.personal !== "object" || Array.isArray(obj.personal)) {
      issues.push("Missing or invalid personal section; restored default.");
    } else {
      const rawP = obj.personal;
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
        maritalStatus: pickStr(rawP, "maritalStatus", base.personal.maritalStatus ?? "", "personal.maritalStatus", true)
      };
    }
    let social = base.social;
    if (!obj.social || typeof obj.social !== "object" || Array.isArray(obj.social)) {
      issues.push("Missing social links section; restored default.");
    } else {
      const rawS = obj.social;
      social = {
        linkedin: sanitizeSocialUrl(rawS.linkedin, base.social.linkedin, "social.linkedin"),
        github: sanitizeSocialUrl(rawS.github, base.social.github, "social.github"),
        portfolio: sanitizeSocialUrl(rawS.portfolio, base.social.portfolio, "social.portfolio"),
        personalWebsite: sanitizeSocialUrl(
          rawS.personalWebsite,
          base.social.personalWebsite ?? "",
          "social.personalWebsite",
          true
        )
      };
    }
    let experience = base.experience;
    if (!Array.isArray(obj.experience)) {
      issues.push("Experience was not an array; restored default experience.");
    } else {
      experience = obj.experience.map((item, idx) => {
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
            skills: []
          };
        }
        const expObj = item;
        const id = typeof expObj.id === "string" && expObj.id ? expObj.id : `exp-${Date.now()}-${idx}`;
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
          skills: normalizeStringList(expObj.skills)
        };
      });
    }
    let education = base.education;
    if (!Array.isArray(obj.education)) {
      issues.push("Education was not an array; restored default education.");
    } else {
      education = obj.education.map((item, idx) => {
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
            grade: ""
          };
        }
        const eduObj = item;
        const id = typeof eduObj.id === "string" && eduObj.id ? eduObj.id : `edu-${Date.now()}-${idx}`;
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
          percentage: typeof eduObj.percentage === "string" ? eduObj.percentage : ""
        };
      });
    }
    let skills = base.skills;
    if (!Array.isArray(obj.skills)) {
      issues.push("Skills was not an array; restored default skills list.");
    } else {
      skills = normalizeStringList(obj.skills);
    }
    let preferences = base.preferences;
    if (!obj.preferences || typeof obj.preferences !== "object" || Array.isArray(obj.preferences)) {
      issues.push("Application preferences missing; initialized with defaults.");
    } else {
      const rawPref = obj.preferences;
      const rawWorkMode = rawPref.preferredWorkMode;
      const validWorkMode = rawWorkMode === "Remote" || rawWorkMode === "Hybrid" || rawWorkMode === "On-site" || rawWorkMode === "Flexible" || rawWorkMode === "" ? rawWorkMode : "";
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
        )
      };
    }
    const sanitizeSectionObject = (sectionKey, defaults, mapper) => {
      const rawSec = obj[sectionKey];
      if (rawSec === void 0) return structuredClone(defaults);
      if (!rawSec || typeof rawSec !== "object" || Array.isArray(rawSec)) {
        issues.push(`Invalid '${sectionKey}' section; restored defaults.`);
        return structuredClone(defaults);
      }
      return mapper(rawSec, structuredClone(defaults));
    };
    const address = sanitizeSectionObject(
      "address",
      base.address,
      (r, d) => ({
        currentAddress: pickStr(r, "currentAddress", d.currentAddress, "address.currentAddress", true),
        permanentAddress: pickStr(r, "permanentAddress", d.permanentAddress, "address.permanentAddress", true),
        houseNumber: pickStr(r, "houseNumber", d.houseNumber, "address.houseNumber", true),
        streetName: pickStr(r, "streetName", d.streetName, "address.streetName", true),
        city: pickStr(r, "city", d.city, "address.city", true),
        state: pickStr(r, "state", d.state, "address.state", true),
        country: pickStr(r, "country", d.country, "address.country", true),
        pinCode: pickStr(r, "pinCode", d.pinCode, "address.pinCode", true),
        sameAsPermanent: pickBool(r, "sameAsPermanent", d.sameAsPermanent, "address.sameAsPermanent", true)
      })
    );
    const professional = sanitizeSectionObject(
      "professional",
      base.professional,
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
        lastWorkingDate: pickStr(r, "lastWorkingDate", d.lastWorkingDate, "professional.lastWorkingDate", true)
      })
    );
    const compensation = sanitizeSectionObject(
      "compensation",
      base.compensation,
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
        salaryNegotiable: pickBool(r, "salaryNegotiable", d.salaryNegotiable, "compensation.salaryNegotiable", true)
      })
    );
    const educationSummary = sanitizeSectionObject(
      "educationSummary",
      base.educationSummary,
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
        certifications: pickStr(r, "certifications", d.certifications, "educationSummary.certifications", true)
      })
    );
    const technicalSkills = sanitizeSectionObject(
      "technicalSkills",
      base.technicalSkills,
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
        skillSummary: pickStr(r, "skillSummary", d.skillSummary, "technicalSkills.skillSummary", true)
      })
    );
    const workAuthorizationDetails = sanitizeSectionObject(
      "workAuthorizationDetails",
      base.workAuthorizationDetails,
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
        )
      })
    );
    const hrQuestions = sanitizeSectionObject(
      "hrQuestions",
      base.hrQuestions,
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
        recruiterMessage: pickStr(r, "recruiterMessage", d.recruiterMessage, "hrQuestions.recruiterMessage", true)
      })
    );
    const documents = sanitizeSectionObject(
      "documents",
      base.documents,
      (r, d) => ({
        resume: pickStr(r, "resume", d.resume, "documents.resume", true),
        coverLetter: pickStr(r, "coverLetter", d.coverLetter, "documents.coverLetter", true),
        profilePhoto: pickStr(r, "profilePhoto", d.profilePhoto, "documents.profilePhoto", true),
        portfolio: pickStr(r, "portfolio", d.portfolio, "documents.portfolio", true),
        certificates: pickStr(r, "certificates", d.certificates, "documents.certificates", true),
        academicTranscript: pickStr(r, "academicTranscript", d.academicTranscript, "documents.academicTranscript", true),
        experienceLetter: pickStr(r, "experienceLetter", d.experienceLetter, "documents.experienceLetter", true),
        payslip: pickStr(r, "payslip", d.payslip, "documents.payslip", true),
        otherDocuments: pickStr(r, "otherDocuments", d.otherDocuments, "documents.otherDocuments", true)
      })
    );
    let updatedAt;
    if (obj.updatedAt === "") {
      updatedAt = "";
    } else if (typeof obj.updatedAt === "string" && !isNaN(Date.parse(obj.updatedAt))) {
      updatedAt = obj.updatedAt;
    } else {
      issues.push("Repaired invalid 'updatedAt' timestamp.");
      updatedAt = (/* @__PURE__ */ new Date()).toISOString();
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
        updatedAt
      }
    };
  }

  // src/lib/profile/completion.ts
  function getRecommendedFieldStatuses(p) {
    const hasAddress = Boolean(
      p.address?.city?.trim() || p.address?.currentAddress?.trim() || p.personal?.location?.trim()
    );
    const hasExperience = Array.isArray(p.experience) && p.experience.length > 0 || Boolean(p.professional?.totalExperience?.trim() || p.professional?.currentCompany?.trim());
    const hasEducation = Array.isArray(p.education) && p.education.length > 0 || Boolean(
      p.educationSummary?.degree?.trim() || p.educationSummary?.institutionName?.trim() || p.educationSummary?.collegeName?.trim()
    );
    const skillCount = (/* @__PURE__ */ new Set([
      ...Array.isArray(p.skills) ? p.skills : [],
      ...p.technicalSkills?.technicalSkills ?? [],
      ...p.technicalSkills?.primarySkills ?? []
    ])).size;
    const hasNotice = Boolean(
      p.preferences?.noticePeriod?.trim() || p.professional?.noticePeriod?.trim()
    );
    const hasExpectedSalary = Boolean(
      p.preferences?.desiredSalary?.trim() || p.compensation?.expectedSalary?.trim() || p.compensation?.expectedCtc?.trim()
    );
    const hasWorkAuth = Boolean(
      p.preferences?.workAuthorization?.trim() || p.workAuthorizationDetails?.workAuthorizationStatus?.trim()
    );
    const hasHrAnswers = Boolean(
      p.hrQuestions?.tellMeAboutYourself?.trim() || p.hrQuestions?.whyShouldWeHireYou?.trim() || p.personal?.bio?.trim()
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
      { key: "hrQuestions", label: "HR / Screening Answers", section: "HR Questions", completed: hasHrAnswers }
    ];
  }
  function getMissingRecommendedFields(p) {
    return getRecommendedFieldStatuses(p).filter((item) => !item.completed);
  }
  function computeProfileCompletion(p) {
    const checks = getRecommendedFieldStatuses(p);
    const done = checks.filter((c) => c.completed).length;
    return Math.round(done / checks.length * 100);
  }

  // src/lib/resume/resumeParser.ts
  var KNOWN_SKILLS = [
    { name: "TypeScript", pattern: /\btypescript\b/i },
    { name: "JavaScript", pattern: /\b(javascript|ecmascript)\b/i },
    { name: "React.js", pattern: /\breact(\.js|js)?\b/i },
    { name: "React Testing Library", pattern: /\breact\s*testing\s*library\b/i },
    { name: "Next.js", pattern: /\bnext(\.js|js)\b/i },
    { name: "Node.js", pattern: /\bnode(\.js|js)\b/i },
    { name: "Express.js", pattern: /\bexpress(\.js|js)?\b/i },
    { name: "Playwright", pattern: /\bplaywright\b/i },
    { name: "Selenium WebDriver", pattern: /\bselenium(\s*webdriver)?\b/i },
    { name: "Cypress", pattern: /\bcypress\b/i },
    { name: "Jest", pattern: /\bjest\b/i },
    { name: "C++", pattern: /\bc\+\+/i },
    { name: "Python", pattern: /\bpython\b/i },
    { name: "Java", pattern: /\bjava\b(?!script)/i },
    { name: "Go", pattern: /\bgolang\b/i },
    { name: "REST APIs", pattern: /\brest(\s*apis?|ful\s*apis?)\b/i },
    { name: "GraphQL", pattern: /\bgraphql\b/i },
    { name: "MongoDB", pattern: /\bmongodb\b/i },
    { name: "PostgreSQL", pattern: /\bpostgres(ql)?\b/i },
    { name: "MySQL", pattern: /\bmysql\b/i },
    { name: "SQL", pattern: /\bsql\b/i },
    { name: "Firebase", pattern: /\bfirebase\b/i },
    { name: "Git", pattern: /\bgit\b(?!hub)/i },
    { name: "GitHub", pattern: /\bgithub\b/i },
    { name: "CI/CD", pattern: /\bci\s*\/\s*cd\b/i },
    { name: "Docker", pattern: /\bdocker\b/i },
    { name: "Kubernetes", pattern: /\bkubernetes\b/i },
    { name: "AWS", pattern: /\baws\b|amazon\s*web\s*services/i },
    { name: "HTML", pattern: /\bhtml5?\b/i },
    { name: "CSS", pattern: /\bcss3?\b/i },
    { name: "Tailwind CSS", pattern: /\btailwind(\s*css)?\b/i },
    { name: "Agile/Scrum", pattern: /\b(agile|scrum)\b/i },
    { name: "SDLC", pattern: /\bsdlc\b/i },
    { name: "Test Automation", pattern: /\btest\s*automation\b/i },
    { name: "Regression Testing", pattern: /\bregression\s*testing\b/i },
    { name: "Unit Testing", pattern: /\bunit\s*testing\b/i },
    { name: "Component Testing", pattern: /\bcomponent\s*testing\b/i }
  ];
  function unescapePdfString(raw) {
    return raw.replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, " ").replace(/\\\(/g, "(").replace(/\\\)/g, ")").replace(/\\\\/g, "\\");
  }
  function extractTextOperators(content) {
    const chunks = [];
    const stringRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let match;
    while ((match = stringRegex.exec(content)) !== null) {
      const decoded = unescapePdfString(match[1]).trim();
      if (decoded && /[a-zA-Z0-9@.+]/.test(decoded)) {
        chunks.push(decoded);
      }
    }
    return chunks.join(" ");
  }
  async function tryInflateBytes(bytes) {
    if (typeof DecompressionStream === "undefined") return null;
    try {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const stream = new Blob([copy]).stream().pipeThrough(
        new DecompressionStream("deflate")
      );
      const inflated = await new Response(stream).arrayBuffer();
      return new TextDecoder("latin1").decode(inflated);
    } catch {
      return null;
    }
  }
  async function extractTextFromPdfBuffer(buffer) {
    const bytes = new Uint8Array(buffer);
    const rawText = new TextDecoder("latin1").decode(bytes);
    const extractedParts = [];
    const streamMarker = "stream";
    const endMarker = "endstream";
    let cursor = 0;
    while (cursor < rawText.length) {
      const startIdx = rawText.indexOf(streamMarker, cursor);
      if (startIdx === -1) break;
      let dataStart = startIdx + streamMarker.length;
      if (rawText[dataStart] === "\r" && rawText[dataStart + 1] === "\n") {
        dataStart += 2;
      } else if (rawText[dataStart] === "\n" || rawText[dataStart] === "\r") {
        dataStart += 1;
      }
      const endIdx = rawText.indexOf(endMarker, dataStart);
      if (endIdx === -1) break;
      const headerSlice = rawText.slice(Math.max(0, startIdx - 200), startIdx);
      const streamBytes = bytes.slice(dataStart, endIdx);
      let decodedStream = null;
      if (/\/FlateDecode/i.test(headerSlice)) {
        decodedStream = await tryInflateBytes(streamBytes);
      } else {
        decodedStream = rawText.slice(dataStart, endIdx);
      }
      if (decodedStream) {
        const opsText = extractTextOperators(decodedStream);
        if (opsText) extractedParts.push(opsText);
      }
      cursor = endIdx + endMarker.length;
    }
    if (extractedParts.length === 0) {
      const literalFallback = extractTextOperators(rawText);
      if (literalFallback) {
        extractedParts.push(literalFallback);
      } else if (!rawText.startsWith("%PDF-")) {
        return new TextDecoder("utf-8").decode(bytes).trim();
      }
    }
    return extractedParts.join("\n").replace(/[ \t]+/g, " ").trim();
  }
  function splitSections(lines) {
    const sections = { header: [] };
    let current = "header";
    for (const line of lines) {
      const clean = line.trim();
      if (!clean) continue;
      if (/^(experience|work\s*experience|employment|internship)/i.test(clean) && clean.length < 45) {
        current = "experience";
        sections[current] = sections[current] ?? [];
        continue;
      }
      if (/^(education|academic\s*(background|details|qualifications)?|qualifications)/i.test(clean) && clean.length < 45) {
        current = "education";
        sections[current] = sections[current] ?? [];
        continue;
      }
      if (/^(skills|technical\s*skills|core\s*competencies|technologies)/i.test(clean) && clean.length < 45) {
        current = "skills";
        sections[current] = sections[current] ?? [];
        continue;
      }
      if (/^(projects|academic\s*projects|key\s*projects)/i.test(clean) && clean.length < 45) {
        current = "projects";
        sections[current] = sections[current] ?? [];
        continue;
      }
      if (/^(certifications|certificates|licenses|achievements)/i.test(clean) && clean.length < 45) {
        current = "certifications";
        sections[current] = sections[current] ?? [];
        continue;
      }
      if (/^(summary|profile|about|objective|career\s*objective)/i.test(clean) && clean.length < 45) {
        current = "summary";
        sections[current] = sections[current] ?? [];
        continue;
      }
      sections[current] = sections[current] ?? [];
      sections[current].push(clean);
    }
    return sections;
  }
  var SKILL_CATEGORIES = {
    TypeScript: "programmingLanguages",
    JavaScript: "programmingLanguages",
    "C++": "programmingLanguages",
    Python: "programmingLanguages",
    Java: "programmingLanguages",
    Go: "programmingLanguages",
    "React.js": "frameworks",
    "Next.js": "frameworks",
    "Node.js": "frameworks",
    "Express.js": "frameworks",
    "Tailwind CSS": "frameworks",
    Playwright: "automationTestingTools",
    "Selenium WebDriver": "automationTestingTools",
    Cypress: "automationTestingTools",
    Jest: "testingTools",
    "React Testing Library": "testingTools",
    "Test Automation": "testingTools",
    "Regression Testing": "testingTools",
    "Unit Testing": "testingTools",
    "Component Testing": "testingTools",
    "REST APIs": "apiTestingTools",
    GraphQL: "apiTestingTools",
    MongoDB: "databaseSkills",
    PostgreSQL: "databaseSkills",
    MySQL: "databaseSkills",
    SQL: "databaseSkills",
    Firebase: "databaseSkills",
    Git: "toolsAndTechnologies",
    GitHub: "toolsAndTechnologies",
    "CI/CD": "toolsAndTechnologies",
    Docker: "toolsAndTechnologies",
    Kubernetes: "toolsAndTechnologies",
    AWS: "toolsAndTechnologies"
  };
  function parseResumeTextToProfile(text) {
    const base = structuredClone(EMPTY_PROFILE);
    const normalized = text.replace(/\r\n?/g, "\n").trim();
    if (!normalized) return base;
    const lines = normalized.split("\n").map((l) => l.trim()).filter(Boolean);
    const sections = splitSections(lines);
    const emailMatch = normalized.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const phoneMatch = normalized.match(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)\d{3,5}[\s-]?\d{4,5}/);
    const linkedinMatch = normalized.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
    const githubMatch = normalized.match(/https?:\/\/(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);
    const portfolioMatch = normalized.match(/https?:\/\/(?!(?:www\.)?(?:linkedin|github)\.com)[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?/i);
    base.personal.email = emailMatch?.[0] ?? "";
    base.personal.phone = phoneMatch?.[0]?.trim() ?? "";
    const countryCodeMatch = base.personal.phone.match(/^(\+\d{1,3})[\s-]/);
    if (countryCodeMatch) {
      base.personal.countryCode = countryCodeMatch[1];
    }
    base.social.linkedin = linkedinMatch?.[0] ?? "";
    base.social.github = githubMatch?.[0] ?? "";
    base.social.portfolio = portfolioMatch?.[0] ?? "";
    const headerLines = sections.header ?? lines.slice(0, 6);
    for (const line of headerLines) {
      if (!base.personal.firstName && !line.includes("@") && !/https?:\/\//i.test(line) && !/\d{5,}/.test(line) && /^[A-Za-z][A-Za-z.'-]{1,25}(\s+[A-Za-z][A-Za-z.'-]{1,25}){1,2}$/.test(line)) {
        const parts = line.split(/\s+/);
        base.personal.firstName = parts[0] ?? "";
        if (parts.length >= 3) {
          base.personal.middleName = parts[1];
          base.personal.lastName = parts.slice(2).join(" ");
        } else {
          base.personal.lastName = parts.slice(1).join(" ");
        }
        base.personal.fullName = parts.join(" ");
        continue;
      }
      if (base.personal.firstName && !base.personal.professionalTitle && !line.includes("@") && !/https?:\/\//i.test(line) && /\b(engineer|developer|sdet|qa|tester|designer|analyst|intern|architect|manager)\b/i.test(line)) {
        base.personal.professionalTitle = line.slice(0, 100);
        continue;
      }
      if (!base.personal.location && /\b([A-Za-z\s]+,\s*(India|USA|United States|UK|Canada|Remote|[A-Z]{2}))\b/i.test(line)) {
        const locMatch = line.match(
          /\b([A-Za-z]+(?:\s+[A-Za-z]+)?,\s*(?:India|USA|United States|UK|Canada|Remote|[A-Z]{2}))\b/i
        );
        if (locMatch) {
          base.personal.location = locMatch[1].trim();
          const locParts = base.personal.location.split(",").map((s) => s.trim());
          if (base.address) {
            base.address.city = locParts[0] ?? "";
            base.address.country = locParts.length >= 2 ? locParts[locParts.length - 1] : "";
            if (locParts.length >= 3) base.address.state = locParts[locParts.length - 2];
          }
          if (base.preferences) {
            base.preferences.currentLocation = base.personal.location;
          }
        }
      }
    }
    const pinMatch = headerLines.join(" ").match(/\b(\d{6}|\d{5}(?:-\d{4})?)\b/);
    if (pinMatch && base.address) {
      base.address.pinCode = pinMatch[1];
    }
    if (sections.summary?.length) {
      const bio = sections.summary.join(" ").slice(0, 600);
      base.personal.bio = bio;
      if (base.hrQuestions) {
        base.hrQuestions.professionalSummary = bio;
      }
    }
    const matchedSkills = [];
    for (const s of KNOWN_SKILLS) {
      if (s.pattern.test(normalized) && !matchedSkills.includes(s.name)) {
        matchedSkills.push(s.name);
        const bucket = SKILL_CATEGORIES[s.name];
        if (bucket && base.technicalSkills) {
          base.technicalSkills[bucket].push(s.name);
        }
      }
    }
    base.skills = matchedSkills;
    if (base.technicalSkills) {
      base.technicalSkills.technicalSkills = [...matchedSkills];
      base.technicalSkills.primarySkills = matchedSkills.slice(0, 6);
      base.technicalSkills.secondarySkills = matchedSkills.slice(6, 12);
      if (matchedSkills.length > 0) {
        base.technicalSkills.skillSummary = matchedSkills.join(", ");
      }
    }
    const eduLines = sections.education?.length ? sections.education : lines;
    const eduEntries = [];
    const degreeRegex = /\b(B\.?Tech|M\.?Tech|B\.?E\.?|B\.?Sc|M\.?Sc|BCA|MCA|MBA|B\.?A\.?|Ph\.?D|Bachelor|Master)\b/i;
    for (let i = 0; i < eduLines.length; i++) {
      const line = eduLines[i].slice(0, 240);
      const degMatch = line.match(degreeRegex);
      if (!degMatch) continue;
      const context = `${line} ${(eduLines[i + 1] ?? "").slice(0, 240)}`;
      const yearMatch = context.match(/\b(20\d{2}|19\d{2})\b/g);
      const instMatch = context.match(
        /\b([A-Z][A-Za-z0-9 &.-]{0,60}?(?:University|Institute|College|School|Academy)(?:[A-Za-z0-9 &.-]{0,40}))/
      ) ?? context.match(/\b(?:at|from)\s+([A-Z][A-Za-z0-9 &.-]{2,60}?)(?=\s*\(|\s*,|\s+\d{4}|$)/);
      const fieldMatch = context.match(/\bin\s+([A-Za-z\s&]+?)(?:\s+at|\s+from|\s*\d|,|$)/i);
      const cgpaMatch = context.match(/\b(?:CGPA|GPA)\s*[:\-]?\s*(\d(?:\.\d{1,2})?)/i);
      const pctMatch = context.match(/\b(\d{2}(?:\.\d{1,2})?)\s*%/);
      eduEntries.push({
        id: `edu-${eduEntries.length + 1}`,
        degree: degMatch[1],
        fieldOfStudy: fieldMatch?.[1]?.trim() ?? "",
        institution: instMatch?.[1]?.trim() ?? "",
        collegeName: instMatch?.[1]?.trim() ?? "",
        startDate: yearMatch && yearMatch.length > 1 ? `${yearMatch[0]}-08` : "",
        endDate: yearMatch ? `${yearMatch[yearMatch.length - 1]}-05` : "",
        current: false,
        grade: cgpaMatch ? `${cgpaMatch[1]} CGPA` : pctMatch ? `${pctMatch[1]}%` : "",
        cgpa: cgpaMatch?.[1] ?? "",
        percentage: pctMatch?.[1] ?? ""
      });
      if (eduEntries.length >= 2) break;
    }
    base.education = eduEntries;
    if (base.educationSummary) {
      const primaryEdu = eduEntries[0];
      if (primaryEdu) {
        base.educationSummary.degree = primaryEdu.degree;
        base.educationSummary.highestQualification = primaryEdu.degree;
        base.educationSummary.fieldOfStudy = primaryEdu.fieldOfStudy;
        base.educationSummary.institutionName = primaryEdu.institution;
        base.educationSummary.collegeName = primaryEdu.collegeName ?? primaryEdu.institution;
        base.educationSummary.educationStartYear = primaryEdu.startDate ? primaryEdu.startDate.slice(0, 4) : "";
        base.educationSummary.educationEndYear = primaryEdu.endDate ? primaryEdu.endDate.slice(0, 4) : "";
        base.educationSummary.graduationYear = base.educationSummary.educationEndYear;
        base.educationSummary.yearOfPassing = base.educationSummary.educationEndYear;
        base.educationSummary.cgpa = primaryEdu.cgpa ?? "";
        base.educationSummary.percentage = primaryEdu.percentage ?? "";
      }
      if (sections.projects?.length) {
        base.educationSummary.academicProjects = sections.projects.join(" | ").slice(0, 800);
        if (base.hrQuestions) {
          base.hrQuestions.relevantProjectExperience = base.educationSummary.academicProjects;
        }
      }
      if (sections.certifications?.length) {
        base.educationSummary.certifications = sections.certifications.join(" | ").slice(0, 600);
      }
    }
    const expLines = sections.experience ?? [];
    const expEntries = [];
    for (let i = 0; i < expLines.length; i++) {
      const line = expLines[i];
      const dashMatch = line.match(
        /^(.{3,60}?)\s+(?:[-–|@]|\bat\b)\s+(.{2,60}?)(?:\s*\(([^)]+)\))?$/i
      );
      if (dashMatch && !/^[-•*]/.test(line)) {
        const desc = expLines[i + 1] && /^[a-zA-Z•*-]/.test(expLines[i + 1]) ? expLines[i + 1].replace(/^[•*-]\s*/, "") : "";
        expEntries.push({
          id: `exp-${expEntries.length + 1}`,
          role: dashMatch[1].trim(),
          company: dashMatch[2].trim(),
          startDate: "",
          endDate: "",
          current: /present|current/i.test(line),
          description: desc,
          skills: []
        });
        if (expEntries.length >= 4) break;
      }
    }
    base.experience = expEntries;
    const expYearsMatch = normalized.match(
      /\b(\d{1,2}(?:\.\d)?)\+?\s*years?\s*(?:of\s*)?(?:experience|exp)\b/i
    );
    if (base.professional) {
      const currentJob = expEntries.find((e) => e.current) ?? expEntries[0];
      const prevJob = expEntries.find((e) => e !== currentJob) ?? expEntries[1];
      if (currentJob) {
        base.professional.currentCompany = currentJob.company;
        base.professional.currentJobTitle = currentJob.role;
        base.professional.currentDesignation = currentJob.role;
      } else if (base.personal.professionalTitle) {
        base.professional.currentJobTitle = base.personal.professionalTitle;
      }
      if (prevJob) {
        base.professional.previousCompany = prevJob.company;
        base.professional.previousJobTitle = prevJob.role;
        base.professional.previousEmploymentDescription = prevJob.description;
      }
      if (expYearsMatch) {
        base.professional.experienceYears = expYearsMatch[1];
        base.professional.totalExperience = `${expYearsMatch[1]} years`;
      }
    }
    base.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    return base;
  }
  function mergeObjectFields(target, incoming, prefix, overwriteExisting, updatedFields, skippedFields) {
    const result = { ...target };
    for (const [key, nextVal] of Object.entries(incoming)) {
      const currVal = result[key];
      if (typeof nextVal === "string") {
        if (!nextVal.trim()) continue;
        if (typeof currVal === "string" && currVal.trim() && !overwriteExisting) {
          if (currVal.trim() !== nextVal.trim()) {
            skippedFields.push(`${prefix}.${key}`);
          }
          continue;
        }
        if (currVal !== nextVal) {
          result[key] = nextVal;
          updatedFields.push(`${prefix}.${key}`);
        }
      } else if (Array.isArray(nextVal) && nextVal.length > 0) {
        const currArr = Array.isArray(currVal) ? currVal : [];
        const merged = Array.from(/* @__PURE__ */ new Set([...currArr, ...nextVal]));
        if (merged.length > currArr.length) {
          result[key] = merged;
          updatedFields.push(`${prefix}.${key}`);
        }
      }
    }
    return result;
  }
  function mergeParsedProfile(existing, parsed, overwriteExisting = false) {
    const updatedFields = [];
    const skippedFields = [];
    const personal = mergeObjectFields(
      existing.personal,
      parsed.personal,
      "personal",
      overwriteExisting,
      updatedFields,
      skippedFields
    );
    const social = mergeObjectFields(
      existing.social,
      parsed.social,
      "social",
      overwriteExisting,
      updatedFields,
      skippedFields
    );
    const skills = Array.from(/* @__PURE__ */ new Set([...existing.skills ?? [], ...parsed.skills ?? []]));
    if (skills.length > (existing.skills ?? []).length) {
      updatedFields.push("skills");
    }
    let experience = existing.experience ?? [];
    if (parsed.experience.length > 0) {
      if (experience.length === 0 || overwriteExisting) {
        experience = parsed.experience;
        updatedFields.push("experience");
      } else {
        skippedFields.push("experience");
      }
    }
    let education = existing.education ?? [];
    if (parsed.education.length > 0) {
      if (education.length === 0 || overwriteExisting) {
        education = parsed.education;
        updatedFields.push("education");
      } else {
        skippedFields.push("education");
      }
    }
    const mergeOptionalSection = (key) => {
      const curr = existing[key] ?? {};
      const next = parsed[key] ?? {};
      return mergeObjectFields(
        curr,
        next,
        String(key),
        overwriteExisting,
        updatedFields,
        skippedFields
      );
    };
    return {
      profile: {
        ...existing,
        personal,
        social,
        skills,
        experience,
        education,
        address: mergeOptionalSection("address"),
        professional: mergeOptionalSection("professional"),
        educationSummary: mergeOptionalSection("educationSummary"),
        technicalSkills: mergeOptionalSection("technicalSkills"),
        hrQuestions: mergeOptionalSection("hrQuestions"),
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      },
      updatedFields,
      skippedFields
    };
  }

  // src/lib/storage/resumeStorage.ts
  var RESUME_DB_NAME = "applymate_resumes_db";
  var RESUME_DB_VERSION = 1;
  var RESUME_STORE_NAME = "resumes";
  var MAX_RESUME_SIZE_BYTES = 10 * 1024 * 1024;
  function validatePdfFile(file) {
    const lowerName = (file.name ?? "").toLowerCase().trim();
    const mime = (file.type ?? "").toLowerCase().trim();
    if (!lowerName.endsWith(".pdf") && mime !== "application/pdf") {
      return {
        valid: false,
        error: "Only PDF files (.pdf) are supported."
      };
    }
    if (mime && mime !== "application/pdf") {
      return {
        valid: false,
        error: "Invalid file type. Please select a valid PDF document."
      };
    }
    if (file.size <= 0) {
      return {
        valid: false,
        error: "The selected PDF file is empty."
      };
    }
    if (file.size > MAX_RESUME_SIZE_BYTES) {
      return {
        valid: false,
        error: "PDF file exceeds the 10 MB size limit."
      };
    }
    return { valid: true };
  }
  function hasPdfMagicBytes(buffer) {
    const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 1024));
    if (bytes.length < 5) return false;
    for (let i = 0; i <= bytes.length - 5; i++) {
      if (bytes[i] === 37 && // %
      bytes[i + 1] === 80 && // P
      bytes[i + 2] === 68 && // D
      bytes[i + 3] === 70 && // F
      bytes[i + 4] === 45) {
        return true;
      }
    }
    return false;
  }
  function generateResumeId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `res-${crypto.randomUUID()}`;
    }
    return `res-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
  var ResumeStorageService = class {
    constructor(idbFactory) {
      if (idbFactory !== void 0) {
        this.idbFactory = idbFactory;
      } else if (typeof indexedDB !== "undefined") {
        this.idbFactory = indexedDB;
      } else {
        this.idbFactory = null;
      }
    }
    openDB() {
      return new Promise((resolve, reject) => {
        if (!this.idbFactory) {
          reject(new Error("IndexedDB is not available in this environment."));
          return;
        }
        const request = this.idbFactory.open(RESUME_DB_NAME, RESUME_DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(RESUME_STORE_NAME)) {
            db.createObjectStore(RESUME_STORE_NAME, { keyPath: "id" });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB."));
      });
    }
    async runTx(mode, fn) {
      const db = await this.openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(RESUME_STORE_NAME, mode);
        const store = tx.objectStore(RESUME_STORE_NAME);
        const req = fn(store);
        const closeDb = () => {
          try {
            db.close?.();
          } catch {
          }
        };
        req.onsuccess = () => {
          const res = req.result;
          if (!("oncomplete" in tx) || tx.oncomplete === void 0) {
            closeDb();
            resolve(res);
            return;
          }
          tx.oncomplete = () => {
            closeDb();
            resolve(res);
          };
        };
        req.onerror = () => {
          closeDb();
          reject(req.error ?? new Error("IndexedDB request failed."));
        };
        if ("onabort" in tx) {
          tx.onabort = () => {
            closeDb();
            reject(tx.error ?? new Error("IndexedDB transaction aborted."));
          };
        }
      });
    }
    async runMultiWriteTx(fn) {
      const db = await this.openDB();
      const closeDb = () => {
        try {
          db.close?.();
        } catch {
        }
      };
      try {
        const tx = db.transaction(RESUME_STORE_NAME, "readwrite");
        const store = tx.objectStore(RESUME_STORE_NAME);
        const result = await fn(store);
        if ("oncomplete" in tx && tx.oncomplete !== void 0) {
          await new Promise((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted."));
            tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed."));
          });
        }
        return result;
      } finally {
        closeDb();
      }
    }
    /**
     * Lists metadata for all stored resumes, sorted newest first.
     */
    async listResumes() {
      const records = await this.runTx(
        "readonly",
        (store) => store.getAll()
      );
      return (records ?? []).map((r) => ({
        id: r.id,
        fileName: r.fileName,
        fileSize: r.fileSize,
        mimeType: r.mimeType,
        uploadedAt: r.uploadedAt,
        updatedAt: r.updatedAt,
        isDefault: r.isDefault
      })).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    }
    /**
     * Retrieves a full resume record (including binary PDF data) by ID.
     */
    async getResume(id) {
      const record = await this.runTx(
        "readonly",
        (store) => store.get(id)
      );
      return record ?? null;
    }
    /**
     * Retrieves the active/default resume (or the most recently uploaded one).
     */
    async getActiveResume() {
      const records = await this.runTx(
        "readonly",
        (store) => store.getAll()
      );
      if (!records || records.length === 0) return null;
      return records.find((r) => r.isDefault) ?? records[0];
    }
    /**
     * Stores a new PDF resume in IndexedDB after validation.
     * Sets it as default if it is the first resume or `makeDefault` is true.
     */
    async saveResume(file, options = {}) {
      const validation = validatePdfFile(file);
      if (!validation.valid) {
        throw new Error(validation.error ?? "Invalid PDF file.");
      }
      const buffer = await file.arrayBuffer();
      if (!hasPdfMagicBytes(buffer)) {
        throw new Error("Selected file does not contain a valid PDF header.");
      }
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const record = {
        id: generateResumeId(),
        fileName: file.name,
        fileSize: file.size,
        mimeType: "application/pdf",
        uploadedAt: now,
        updatedAt: now,
        isDefault: false,
        data: buffer
      };
      await this.runMultiWriteTx(
        (store) => new Promise((resolve, reject) => {
          const getAllReq = store.getAll();
          getAllReq.onsuccess = () => {
            const existing = getAllReq.result ?? [];
            const shouldBeDefault = options.makeDefault ?? existing.length === 0;
            record.isDefault = shouldBeDefault;
            const writeReqs = [];
            if (shouldBeDefault) {
              for (const rec of existing) {
                if (rec.isDefault) {
                  writeReqs.push(store.put({ ...rec, isDefault: false }));
                }
              }
            }
            writeReqs.push(store.put(record));
            let remaining = writeReqs.length;
            let settled = false;
            for (const req of writeReqs) {
              req.onsuccess = () => {
                remaining -= 1;
                if (remaining === 0 && !settled) {
                  settled = true;
                  resolve();
                }
              };
              req.onerror = () => {
                if (!settled) {
                  settled = true;
                  reject(req.error ?? new Error("Failed to store resume."));
                }
              };
            }
          };
          getAllReq.onerror = () => reject(getAllReq.error ?? new Error("Failed to read resumes."));
        })
      );
      return {
        id: record.id,
        fileName: record.fileName,
        fileSize: record.fileSize,
        mimeType: record.mimeType,
        uploadedAt: record.uploadedAt,
        updatedAt: record.updatedAt,
        isDefault: record.isDefault
      };
    }
    /**
     * Replaces an existing stored resume's PDF file and metadata in IndexedDB.
     */
    async replaceResume(id, file) {
      const validation = validatePdfFile(file);
      if (!validation.valid) {
        throw new Error(validation.error ?? "Invalid PDF file.");
      }
      const existing = await this.getResume(id);
      if (!existing) {
        throw new Error("Resume to replace was not found.");
      }
      const buffer = await file.arrayBuffer();
      if (!hasPdfMagicBytes(buffer)) {
        throw new Error("Selected file does not contain a valid PDF header.");
      }
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const updated = {
        ...existing,
        fileName: file.name,
        fileSize: file.size,
        mimeType: "application/pdf",
        uploadedAt: now,
        updatedAt: now,
        data: buffer
      };
      await this.runTx("readwrite", (store) => store.put(updated));
      return {
        id: updated.id,
        fileName: updated.fileName,
        fileSize: updated.fileSize,
        mimeType: updated.mimeType,
        uploadedAt: updated.uploadedAt,
        updatedAt: updated.updatedAt,
        isDefault: updated.isDefault
      };
    }
    /**
     * Marks a specific resume as the active default atomically in one transaction.
     */
    async setActiveResume(id) {
      const now = (/* @__PURE__ */ new Date()).toISOString();
      await this.runMultiWriteTx(
        (store) => new Promise((resolve, reject) => {
          const getAllReq = store.getAll();
          getAllReq.onsuccess = () => {
            const records = getAllReq.result ?? [];
            const target = records.find((r) => r.id === id);
            if (!target) {
              reject(new Error("Selected resume not found."));
              return;
            }
            const writeReqs = [];
            for (const rec of records) {
              const nextDefault = rec.id === id;
              if (rec.isDefault !== nextDefault) {
                writeReqs.push(
                  store.put({ ...rec, isDefault: nextDefault, updatedAt: now })
                );
              }
            }
            if (writeReqs.length === 0) {
              resolve();
              return;
            }
            let remaining = writeReqs.length;
            let settled = false;
            for (const req of writeReqs) {
              req.onsuccess = () => {
                remaining -= 1;
                if (remaining === 0 && !settled) {
                  settled = true;
                  resolve();
                }
              };
              req.onerror = () => {
                if (!settled) {
                  settled = true;
                  reject(req.error ?? new Error("Failed to update active resume."));
                }
              };
            }
          };
          getAllReq.onerror = () => reject(getAllReq.error ?? new Error("Failed to read resumes."));
        })
      );
    }
    /**
     * Deletes a resume from IndexedDB. If it was default and others remain,
     * promotes the newest remaining resume to default.
     */
    async deleteResume(id) {
      const target = await this.getResume(id);
      if (!target) return;
      await this.runTx("readwrite", (store) => store.delete(id));
      if (target.isDefault) {
        const remaining = await this.listResumes();
        if (remaining.length > 0) {
          await this.setActiveResume(remaining[0].id);
        }
      }
    }
  };
  var resumeStorage = new ResumeStorageService();

  // extension/src/externalBridge.ts
  var EXTERNAL_SETTINGS_KEY = "applymate_settings";
  var DEFAULT_EXTENSION_SETTINGS = {
    showFloatingButton: true,
    autoDetect: true,
    confirmBeforeFill: true,
    allowPersonalDemographics: false
  };
  function normalizeExtensionSettings(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ...DEFAULT_EXTENSION_SETTINGS };
    }
    const obj = raw;
    return {
      showFloatingButton: typeof obj.showFloatingButton === "boolean" ? obj.showFloatingButton : DEFAULT_EXTENSION_SETTINGS.showFloatingButton,
      autoDetect: typeof obj.autoDetect === "boolean" ? obj.autoDetect : DEFAULT_EXTENSION_SETTINGS.autoDetect,
      confirmBeforeFill: typeof obj.confirmBeforeFill === "boolean" ? obj.confirmBeforeFill : DEFAULT_EXTENSION_SETTINGS.confirmBeforeFill,
      allowPersonalDemographics: typeof obj.allowPersonalDemographics === "boolean" ? obj.allowPersonalDemographics : DEFAULT_EXTENSION_SETTINGS.allowPersonalDemographics,
      updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : void 0
    };
  }

  // extension/src/options.ts
  var ext = typeof browser !== "undefined" ? browser : chrome;
  var $ = (id) => document.getElementById(id);
  var formEl = $("opt-profile-form");
  var compBar = $("opt-comp-bar");
  var compPct = $("opt-comp-pct");
  var statusBanner = $("opt-status-banner");
  var mergeBanner = $("opt-merge-banner");
  var missingBanner = $("opt-missing-banner");
  var missingCountEl = $("opt-missing-count");
  var missingChipsEl = $("opt-missing-chips");
  var importResumeBtn = $("opt-import-resume-btn");
  var resumeFileInput = $("opt-resume-file");
  var exportBtn = $("opt-export-btn");
  var editBtn = $("opt-edit-btn");
  var saveBtn = $("opt-save-btn");
  var resetBtn = $("opt-reset-btn");
  var tabsWrap = $("opt-tabs");
  var currentTab = "personal";
  var isEditing = false;
  var resetArmed = false;
  var profile = structuredClone(EMPTY_PROFILE);
  var settings = { ...DEFAULT_EXTENSION_SETTINGS };
  function showBanner(msg) {
    statusBanner.textContent = msg;
    statusBanner.classList.remove("hidden");
    setTimeout(() => statusBanner.classList.add("hidden"), 3e3);
  }
  function getPathValue(obj, path) {
    return path.split(".").reduce((acc, key) => {
      if (acc && typeof acc === "object") {
        return acc[key];
      }
      return void 0;
    }, obj);
  }
  function setPathValue(obj, path, val) {
    const parts = path.split(".");
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      const key = parts[i];
      if (!cur[key] || typeof cur[key] !== "object") cur[key] = {};
      cur = cur[key];
    }
    cur[parts[parts.length - 1]] = val;
  }
  var SECTIONS = [
    {
      tab: "personal",
      title: "Personal Information & Online Profiles",
      subtitle: "Identity, contact info, optional demographics, and social links.",
      fields: [
        { path: "personal.firstName", label: "First Name" },
        { path: "personal.middleName", label: "Middle Name" },
        { path: "personal.lastName", label: "Last Name" },
        { path: "personal.fullName", label: "Full Name" },
        { path: "personal.professionalTitle", label: "Professional Title" },
        { path: "personal.email", label: "Email" },
        { path: "personal.countryCode", label: "Country Code", placeholder: "+91" },
        { path: "personal.phone", label: "Phone Number" },
        { path: "personal.location", label: "Current Location" },
        { path: "personal.dateOfBirth", label: "Date of Birth", kind: "date" },
        { path: "personal.gender", label: "Gender" },
        { path: "personal.nationality", label: "Nationality" },
        { path: "personal.maritalStatus", label: "Marital Status" },
        { path: "social.linkedin", label: "LinkedIn URL" },
        { path: "social.github", label: "GitHub URL" },
        { path: "social.portfolio", label: "Portfolio URL" },
        { path: "social.personalWebsite", label: "Personal Website" },
        { path: "personal.bio", label: "Professional Bio", kind: "textarea", full: true }
      ]
    },
    {
      tab: "personal",
      title: "Address Information",
      subtitle: "Current and permanent residential address fields.",
      fields: [
        { path: "address.houseNumber", label: "House Number" },
        { path: "address.streetName", label: "Street Name" },
        { path: "address.city", label: "City" },
        { path: "address.state", label: "State" },
        { path: "address.country", label: "Country" },
        { path: "address.pinCode", label: "PIN Code" },
        { path: "address.currentAddress", label: "Current Address", full: true },
        { path: "address.permanentAddress", label: "Permanent Address", full: true },
        { path: "address.sameAsPermanent", label: "Same as Permanent Address", kind: "checkbox" }
      ]
    },
    {
      tab: "professional",
      title: "Professional Experience & Notice Period",
      subtitle: "Current/previous employment, experience duration, and joining dates.",
      fields: [
        { path: "professional.currentCompany", label: "Current Company" },
        { path: "professional.currentJobTitle", label: "Current Job Title" },
        { path: "professional.currentDesignation", label: "Current Designation" },
        { path: "professional.currentEmploymentStatus", label: "Current Employment Status" },
        { path: "professional.totalExperience", label: "Total Experience" },
        { path: "professional.relevantExperience", label: "Relevant Experience" },
        { path: "professional.experienceYears", label: "Experience (Years)", kind: "number" },
        { path: "professional.experienceMonths", label: "Experience (Months)", kind: "number" },
        { path: "professional.internshipExperience", label: "Internship Experience" },
        { path: "professional.previousCompany", label: "Previous Company" },
        { path: "professional.previousJobTitle", label: "Previous Job Title" },
        { path: "professional.noticePeriod", label: "Notice Period" },
        { path: "professional.noticePeriodDays", label: "Notice Period (Days)", kind: "number" },
        { path: "professional.availableToJoin", label: "Available to Join" },
        { path: "professional.expectedJoiningDate", label: "Expected Joining Date", kind: "date" },
        { path: "professional.lastWorkingDate", label: "Last Working Date", kind: "date" },
        { path: "professional.previousEmploymentDescription", label: "Previous Employment Description", kind: "textarea", full: true },
        { path: "professional.servingNoticePeriod", label: "Serving Notice Period", kind: "checkbox" },
        { path: "professional.immediateJoiner", label: "Immediate Joiner", kind: "checkbox" }
      ]
    },
    {
      tab: "professional",
      title: "Salary & Compensation",
      subtitle: "Current and expected CTC / salary details.",
      fields: [
        { path: "compensation.currentSalary", label: "Current Salary" },
        { path: "compensation.currentCtc", label: "Current CTC" },
        { path: "compensation.currentAnnualCtc", label: "Current Annual CTC" },
        { path: "compensation.currentMonthlySalary", label: "Current Monthly Salary" },
        { path: "compensation.expectedSalary", label: "Expected Salary" },
        { path: "compensation.expectedCtc", label: "Expected CTC" },
        { path: "compensation.expectedAnnualCtc", label: "Expected Annual CTC" },
        { path: "compensation.expectedMonthlySalary", label: "Expected Monthly Salary" },
        { path: "compensation.salaryCurrency", label: "Salary Currency" },
        { path: "compensation.salaryNegotiable", label: "Salary Negotiable", kind: "checkbox" }
      ]
    },
    {
      tab: "education",
      title: "Education Information",
      subtitle: "Academic degree, institution, passing years, CGPA/percentage, projects & certs.",
      fields: [
        { path: "educationSummary.highestQualification", label: "Highest Qualification" },
        { path: "educationSummary.degree", label: "Degree" },
        { path: "educationSummary.educationLevel", label: "Education Level" },
        { path: "educationSummary.fieldOfStudy", label: "Field of Study" },
        { path: "educationSummary.specialization", label: "Specialization" },
        { path: "educationSummary.collegeName", label: "College Name" },
        { path: "educationSummary.universityName", label: "University Name" },
        { path: "educationSummary.institutionName", label: "Institution Name" },
        { path: "educationSummary.graduationYear", label: "Graduation Year" },
        { path: "educationSummary.yearOfPassing", label: "Year of Passing" },
        { path: "educationSummary.educationStartYear", label: "Education Start Year" },
        { path: "educationSummary.educationEndYear", label: "Education End Year" },
        { path: "educationSummary.cgpa", label: "CGPA" },
        { path: "educationSummary.percentage", label: "Percentage" },
        { path: "educationSummary.academicProjects", label: "Academic Projects", kind: "textarea", full: true },
        { path: "educationSummary.certifications", label: "Certifications", kind: "textarea", full: true }
      ]
    },
    {
      tab: "education",
      title: "Technical Skills & Tool Experience",
      subtitle: "Comma-separated skills and tool-specific experience.",
      fields: [
        { path: "skills", label: "All Skills (comma-separated)", kind: "list", full: true },
        { path: "technicalSkills.primarySkills", label: "Primary Skills", kind: "list" },
        { path: "technicalSkills.secondarySkills", label: "Secondary Skills", kind: "list" },
        { path: "technicalSkills.programmingLanguages", label: "Programming Languages", kind: "list" },
        { path: "technicalSkills.frameworks", label: "Frameworks", kind: "list" },
        { path: "technicalSkills.testingTools", label: "Testing Tools", kind: "list" },
        { path: "technicalSkills.automationTestingTools", label: "Automation Testing Tools", kind: "list" },
        { path: "technicalSkills.apiTestingTools", label: "API Testing Tools", kind: "list" },
        { path: "technicalSkills.databaseSkills", label: "Database Skills", kind: "list" },
        { path: "technicalSkills.toolsAndTechnologies", label: "Tools & Technologies", kind: "list" },
        { path: "technicalSkills.manualTestingExperience", label: "Manual Testing Exp" },
        { path: "technicalSkills.automationTestingExperience", label: "Automation Testing Exp" },
        { path: "technicalSkills.apiTestingExperience", label: "API Testing Exp" },
        { path: "technicalSkills.seleniumExperience", label: "Selenium Experience" },
        { path: "technicalSkills.playwrightExperience", label: "Playwright Experience" },
        { path: "technicalSkills.cypressExperience", label: "Cypress Experience" },
        { path: "technicalSkills.sqlExperience", label: "SQL Experience" },
        { path: "technicalSkills.skillSummary", label: "Skill Summary", kind: "textarea", full: true }
      ]
    },
    {
      tab: "preferences",
      title: "Job Preferences & Work Authorization",
      subtitle: "Preferred roles, locations, shift/mode, visa, passport & verification.",
      fields: [
        { path: "preferences.preferredJobRole", label: "Preferred Job Role" },
        { path: "preferences.jobTitles", label: "Preferred Job Titles", kind: "list" },
        { path: "preferences.preferredLocations", label: "Preferred Locations", kind: "list" },
        { path: "preferences.currentLocation", label: "Current Location" },
        { path: "preferences.preferredWorkMode", label: "Work Mode (Remote/Hybrid/On-site)" },
        { path: "preferences.preferredShift", label: "Preferred Shift" },
        { path: "preferences.interviewAvailability", label: "Interview Availability" },
        { path: "preferences.workAuthorization", label: "Work Authorization" },
        { path: "workAuthorizationDetails.workAuthorizationStatus", label: "Work Auth Status" },
        { path: "workAuthorizationDetails.visaStatus", label: "Visa Status" },
        { path: "preferences.willingToRelocate", label: "Willing to Relocate", kind: "checkbox" },
        { path: "preferences.openToRemote", label: "Open to Remote", kind: "checkbox" },
        { path: "preferences.willingToWorkNightShifts", label: "Willing Night Shifts", kind: "checkbox" },
        { path: "preferences.willingToTravel", label: "Willing to Travel", kind: "checkbox" },
        { path: "workAuthorizationDetails.authorizedToWork", label: "Authorized to Work", kind: "checkbox" },
        { path: "workAuthorizationDetails.requireVisaSponsorship", label: "Require Visa Sponsorship", kind: "checkbox" },
        { path: "workAuthorizationDetails.validPassport", label: "Valid Passport", kind: "checkbox" },
        { path: "workAuthorizationDetails.willingToUndergoBackgroundVerification", label: "Background Verification OK", kind: "checkbox" }
      ]
    },
    {
      tab: "questions",
      title: "Application & HR Questions",
      subtitle: "Pre-written answers matched to common screening prompts.",
      fields: [
        { path: "hrQuestions.tellMeAboutYourself", label: "Tell Me About Yourself", kind: "textarea" },
        { path: "hrQuestions.professionalSummary", label: "Professional Summary", kind: "textarea" },
        { path: "hrQuestions.careerObjective", label: "Career Objective", kind: "textarea" },
        { path: "hrQuestions.whyShouldWeHireYou", label: "Why Should We Hire You?", kind: "textarea" },
        { path: "hrQuestions.whyInterestedInRole", label: "Why Interested in This Role?", kind: "textarea" },
        { path: "hrQuestions.whyJoinCompany", label: "Why Join Our Company?", kind: "textarea" },
        { path: "hrQuestions.whyLookingForChange", label: "Why Looking for a Job Change?", kind: "textarea" },
        { path: "hrQuestions.strengths", label: "Strengths", kind: "textarea" },
        { path: "hrQuestions.weaknesses", label: "Weaknesses", kind: "textarea" },
        { path: "hrQuestions.careerGoals", label: "Career Goals", kind: "textarea" },
        { path: "hrQuestions.greatestAchievement", label: "Greatest Achievement", kind: "textarea" },
        { path: "hrQuestions.relevantProjectExperience", label: "Relevant Project Experience", kind: "textarea" },
        { path: "hrQuestions.problemSolvingExperience", label: "Problem-Solving Experience", kind: "textarea" },
        { path: "hrQuestions.additionalInformation", label: "Additional Information", kind: "textarea" },
        { path: "hrQuestions.coverLetter", label: "Cover Letter", kind: "textarea" },
        { path: "hrQuestions.recruiterMessage", label: "Message to Recruiter", kind: "textarea" }
      ]
    },
    {
      tab: "questions",
      title: "Documents Checklist",
      subtitle: "Document reference links/notes (PDF binaries live in Dashboard IndexedDB).",
      fields: [
        { path: "documents.resume", label: "Resume Reference / Link" },
        { path: "documents.coverLetter", label: "Cover Letter Note / Link" },
        { path: "documents.profilePhoto", label: "Profile Photo URL" },
        { path: "documents.portfolio", label: "Portfolio Document" },
        { path: "documents.certificates", label: "Certificates" },
        { path: "documents.academicTranscript", label: "Academic Transcript" },
        { path: "documents.experienceLetter", label: "Experience Letter" },
        { path: "documents.payslip", label: "Payslip Note" },
        { path: "documents.otherDocuments", label: "Other Documents" }
      ]
    }
  ];
  function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function renderCompletionAndMissing() {
    const pct = computeProfileCompletion(profile);
    compBar.style.width = `${pct}%`;
    compPct.textContent = `${pct}%`;
    const missing = getMissingRecommendedFields(profile);
    if (missing.length > 0) {
      missingBanner.classList.remove("hidden");
      missingCountEl.textContent = String(missing.length);
      missingChipsEl.innerHTML = missing.map(
        (m) => `<button class="chip" type="button" data-jump="${escapeHtml(m.section)}">${escapeHtml(m.section)}: ${escapeHtml(m.label)}</button>`
      ).join("");
    } else {
      missingBanner.classList.add("hidden");
      missingChipsEl.innerHTML = "";
    }
  }
  function renderForm() {
    editBtn.classList.toggle("hidden", isEditing);
    saveBtn.classList.toggle("hidden", !isEditing);
    const visibleSections = SECTIONS.filter((s) => s.tab === currentTab);
    const parts = [];
    for (const sec of visibleSections) {
      const regularFields = sec.fields.filter((f) => f.kind !== "checkbox");
      const checkFields = sec.fields.filter((f) => f.kind === "checkbox");
      const regularHtml = regularFields.map((f) => {
        const raw = getPathValue(profile, f.path);
        const val = f.kind === "list" ? Array.isArray(raw) ? raw.join(", ") : "" : typeof raw === "string" ? raw : "";
        const disabledAttr = isEditing ? "" : "disabled";
        const cls = f.full ? "field full" : "field";
        if (f.kind === "textarea") {
          return `<div class="${cls}"><label>${escapeHtml(f.label)}</label><textarea data-path="${escapeHtml(f.path)}" data-kind="textarea" rows="3" ${disabledAttr}>${escapeHtml(val)}</textarea></div>`;
        }
        const typeAttr = f.kind === "date" ? "date" : f.kind === "number" ? "number" : "text";
        return `<div class="${cls}"><label>${escapeHtml(f.label)}</label><input type="${typeAttr}" data-path="${escapeHtml(f.path)}" data-kind="${f.kind ?? "text"}" value="${escapeHtml(val)}" placeholder="${escapeHtml(f.placeholder ?? "")}" ${disabledAttr} /></div>`;
      }).join("");
      const checkHtml = checkFields.length > 0 ? `<div class="check-row">${checkFields.map((f) => {
        const checked = Boolean(getPathValue(profile, f.path));
        return `<label class="check-item"><input type="checkbox" data-path="${escapeHtml(f.path)}" data-kind="checkbox" ${checked ? "checked" : ""} ${isEditing ? "" : "disabled"} /> ${escapeHtml(f.label)}</label>`;
      }).join("")}</div>` : "";
      parts.push(`
      <div class="section-card">
        <div class="section-title">${escapeHtml(sec.title)}</div>
        <div class="section-sub">${escapeHtml(sec.subtitle)}</div>
        <div class="grid">${regularHtml}</div>
        ${checkHtml}
      </div>
    `);
    }
    if (currentTab === "preferences") {
      parts.push(`
      <div class="section-card">
        <div class="section-title">Extension Privacy Toggle</div>
        <div class="section-sub">Control whether personal demographic fields (DOB, Gender, Nationality, Marital Status, Valid Passport) are autofilled.</div>
        <label class="check-item">
          <input type="checkbox" id="opt-allow-demographics" ${settings.allowPersonalDemographics ? "checked" : ""} />
          Allow autofilling personal demographic fields when present in profile
        </label>
      </div>
    `);
    }
    formEl.innerHTML = parts.join("");
    renderCompletionAndMissing();
  }
  function syncDraftFromDom() {
    const clone = structuredClone(profile);
    const controls = formEl.querySelectorAll("[data-path]");
    controls.forEach((ctrl) => {
      const path = ctrl.dataset.path;
      const kind = ctrl.dataset.kind;
      if (!path) return;
      if (kind === "checkbox") {
        setPathValue(clone, path, ctrl.checked);
      } else if (kind === "list") {
        const items = ctrl.value.split(",").map((s) => s.trim()).filter(Boolean);
        setPathValue(clone, path, items);
      } else {
        setPathValue(clone, path, ctrl.value);
      }
    });
    const next = sanitizeProfileData(clone).profile;
    if (next.preferences && next.workAuthorizationDetails) {
      next.preferences.workAuthorization = next.workAuthorizationDetails.workAuthorizationStatus || next.preferences.workAuthorization;
      next.preferences.requiresSponsorship = next.workAuthorizationDetails.requireVisaSponsorship;
    }
    if (next.preferences && next.compensation) {
      next.preferences.desiredSalary = next.compensation.expectedSalary || next.compensation.expectedCtc || next.preferences.desiredSalary;
      next.preferences.currency = next.compensation.salaryCurrency || next.preferences.currency;
    }
    if (next.preferences && next.professional) {
      next.preferences.noticePeriod = next.professional.noticePeriod || next.preferences.noticePeriod;
    }
    profile = next;
  }
  async function persistProfile() {
    profile.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    try {
      const res = await ext.runtime.sendMessage({
        type: "SAVE_PROFILE",
        payload: profile
      });
      if (res?.type === "SAVE_PROFILE_RES" && res.payload?.success) {
        showBanner("Profile saved to extension storage \u2713");
        renderCompletionAndMissing();
        return;
      }
    } catch {
    }
    await ext.storage?.local?.set({ applymate_profile: profile });
    showBanner("Profile saved locally \u2713");
    renderCompletionAndMissing();
  }
  async function boot() {
    try {
      const [pRes, sRes] = await Promise.all([
        ext.runtime.sendMessage({ type: "GET_PROFILE" }),
        ext.runtime.sendMessage({ type: "GET_SETTINGS" })
      ]);
      if (pRes?.payload) {
        profile = sanitizeProfileData(pRes.payload).profile;
      }
      if (sRes?.payload) {
        settings = normalizeExtensionSettings(sRes.payload);
      }
    } catch {
    }
    renderForm();
  }
  tabsWrap.addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (!btn?.dataset.tab) return;
    if (isEditing) syncDraftFromDom();
    currentTab = btn.dataset.tab;
    tabsWrap.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderForm();
  });
  missingChipsEl.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-jump]");
    if (!chip?.dataset.jump) return;
    const sec = chip.dataset.jump;
    const target = sec === "Personal" || sec === "Address" || sec === "Online Profiles" ? "personal" : sec === "Professional" || sec === "Compensation" ? "professional" : sec === "Education" || sec === "Skills" ? "education" : sec === "Work Auth" ? "preferences" : "questions";
    if (isEditing) syncDraftFromDom();
    currentTab = target;
    tabsWrap.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === target);
    });
    renderForm();
  });
  editBtn.addEventListener("click", () => {
    isEditing = true;
    renderForm();
  });
  saveBtn.addEventListener("click", async () => {
    syncDraftFromDom();
    isEditing = false;
    await persistProfile();
    renderForm();
  });
  exportBtn.addEventListener("click", () => {
    if (isEditing) syncDraftFromDom();
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `applymate-profile-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
    showBanner("Exported profile JSON \u2713");
  });
  resetBtn.addEventListener("click", async () => {
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.textContent = "Confirm Reset?";
      setTimeout(() => {
        resetArmed = false;
        resetBtn.textContent = "Reset";
      }, 3500);
      return;
    }
    resetArmed = false;
    resetBtn.textContent = "Reset";
    profile = structuredClone(EMPTY_PROFILE);
    isEditing = false;
    await persistProfile();
    renderForm();
  });
  importResumeBtn.addEventListener("click", () => resumeFileInput.click());
  resumeFileInput.addEventListener("change", async () => {
    const file = resumeFileInput.files?.[0];
    resumeFileInput.value = "";
    if (!file) return;
    const check = validatePdfFile(file);
    if (!check.valid) {
      showBanner(check.error ?? "Only valid PDF files under 10 MB are supported.");
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      if (!hasPdfMagicBytes(buffer)) {
        showBanner("Selected file does not contain a valid PDF header.");
        return;
      }
      const text = await extractTextFromPdfBuffer(buffer);
      const parsed = parseResumeTextToProfile(text);
      const nonOverwrite = mergeParsedProfile(profile, parsed, false);
      const overwrite = mergeParsedProfile(profile, parsed, true);
      mergeBanner.classList.remove("hidden");
      mergeBanner.innerHTML = `
      <strong>Resume parsed (${escapeHtml(file.name)}):</strong>
      Found ${overwrite.updatedFields.length} field group(s).
      <button class="btn primary" type="button" id="opt-merge-safe" style="margin-left:8px">Fill Blank Fields Only</button>
      <button class="btn" type="button" id="opt-merge-all" style="margin-left:4px">Overwrite Existing</button>
      <button class="btn" type="button" id="opt-merge-cancel" style="margin-left:4px">Cancel</button>
    `;
      $("opt-merge-safe").addEventListener("click", async () => {
        profile = nonOverwrite.profile;
        mergeBanner.classList.add("hidden");
        await persistProfile();
        renderForm();
      });
      $("opt-merge-all").addEventListener("click", async () => {
        profile = overwrite.profile;
        mergeBanner.classList.add("hidden");
        await persistProfile();
        renderForm();
      });
      $("opt-merge-cancel").addEventListener("click", () => {
        mergeBanner.classList.add("hidden");
      });
    } catch {
      showBanner("Could not parse the selected PDF file.");
    }
  });
  formEl.addEventListener("change", async (e) => {
    const target = e.target;
    if (target?.id === "opt-allow-demographics") {
      settings = {
        ...settings,
        allowPersonalDemographics: target.checked,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      try {
        await ext.runtime.sendMessage({
          type: "SETTINGS_SYNC_PUSH",
          payload: settings
        });
      } catch {
        await ext.storage?.local?.set({ [EXTERNAL_SETTINGS_KEY]: settings });
      }
      showBanner("Extension demographic autofill preference saved \u2713");
    }
  });
  void boot();
})();

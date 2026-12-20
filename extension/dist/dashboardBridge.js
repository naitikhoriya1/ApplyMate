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

  // src/lib/security/origins.ts
  var DEV_DASHBOARD_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000"
  ];
  var DEFAULT_PROD_DASHBOARD_ORIGIN = "https://applymate.app";
  function normalizeOrigin(raw) {
    return raw.trim().replace(/\/+$/, "");
  }
  function getAllowedDashboardOrigins(extraOrigins = []) {
    const combined = [
      ...DEV_DASHBOARD_ORIGINS,
      DEFAULT_PROD_DASHBOARD_ORIGIN,
      ...extraOrigins
    ].map(normalizeOrigin).filter(Boolean);
    return Array.from(new Set(combined));
  }

  // extension/src/externalBridge.ts
  var DASHBOARD_BRIDGE_CHANNEL = "APPLYMATE_DASHBOARD_BRIDGE";
  function isAllowedBridgeForwardType(type) {
    return type === "PROFILE_SYNC_PUSH" || type === "SETTINGS_SYNC_PUSH" || type === "GET_EVENT_LOG" || type === "PING";
  }
  function isAllowedExternalOrigin(origin, extraOrigins = []) {
    if (!origin) return false;
    const allowlist = getAllowedDashboardOrigins(extraOrigins);
    return allowlist.includes(origin.replace(/\/+$/, ""));
  }

  // extension/src/dashboardBridge.ts
  function createDashboardBridgeHandler(forwardToExtension, postToWindow, expectedWindow, extraOrigins = []) {
    return async (event) => {
      if (expectedWindow !== void 0 && event.source !== expectedWindow) {
        return false;
      }
      const origin = (event.origin ?? "").trim().replace(/\/+$/, "");
      if (!isAllowedExternalOrigin(origin, extraOrigins)) {
        return false;
      }
      const raw = event.data;
      if (!raw || typeof raw !== "object" || raw.channel !== DASHBOARD_BRIDGE_CHANNEL || raw.direction !== "to_extension" || typeof raw.requestId !== "string" || !raw.requestId) {
        return false;
      }
      const inner = raw.payload;
      if (!inner || typeof inner !== "object" || !isAllowedBridgeForwardType(inner.type)) {
        postToWindow(
          {
            channel: DASHBOARD_BRIDGE_CHANNEL,
            direction: "to_dashboard",
            requestId: raw.requestId,
            response: {
              type: "PROFILE_SYNC_RES",
              payload: {
                success: false,
                reason: `Message type '${String(inner?.type)}' is not permitted on dashboard bridge.`
              }
            }
          },
          origin
        );
        return true;
      }
      try {
        const response = await forwardToExtension(raw.payload);
        postToWindow(
          {
            channel: DASHBOARD_BRIDGE_CHANNEL,
            direction: "to_dashboard",
            requestId: raw.requestId,
            response
          },
          origin
        );
      } catch {
        postToWindow(
          {
            channel: DASHBOARD_BRIDGE_CHANNEL,
            direction: "to_dashboard",
            requestId: raw.requestId,
            response: {
              type: "PROFILE_SYNC_RES",
              payload: {
                success: false,
                reason: "Extension background service worker is unavailable."
              }
            }
          },
          origin
        );
      }
      return true;
    };
  }
  if (typeof window !== "undefined") {
    const ext = typeof browser !== "undefined" ? browser : chrome;
    const usesPromiseApi = typeof browser !== "undefined";
    const forwardToBackground = (payload) => new Promise((resolve, reject) => {
      try {
        if (usesPromiseApi) {
          const p = ext.runtime.sendMessage(
            payload
          );
          Promise.resolve(p).then(resolve, reject);
          return;
        }
        ext.runtime.sendMessage(payload, (res) => {
          if (ext.runtime?.lastError) {
            reject(new Error(ext.runtime.lastError.message));
          } else {
            resolve(res);
          }
        });
      } catch (err) {
        reject(err);
      }
    });
    const handleWindowMessage = createDashboardBridgeHandler(
      forwardToBackground,
      (msg, targetOrigin) => window.postMessage(msg, targetOrigin),
      window
    );
    window.addEventListener("message", (event) => {
      void handleWindowMessage(event);
    });
    if (isAllowedExternalOrigin(window.location.origin)) {
      window.postMessage(
        {
          channel: DASHBOARD_BRIDGE_CHANNEL,
          direction: "to_dashboard",
          type: "BRIDGE_READY",
          version: "1.0.0"
        },
        window.location.origin
      );
    }
  }
})();

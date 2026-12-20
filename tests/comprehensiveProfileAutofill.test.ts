import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { MemoryStorageAdapter } from "../src/lib/storage/adapters/index.ts";
import { ProfileStorageService } from "../src/lib/storage/ProfileStorageService.ts";
import { sanitizeProfileData } from "../src/lib/storage/sanitizer.ts";
import { EMPTY_PROFILE } from "../src/lib/profile/defaultProfile.ts";
import {
  computeProfileCompletion,
  getMissingRecommendedFields,
} from "../src/lib/profile/completion.ts";
import {
  parseResumeTextToProfile,
  mergeParsedProfile,
} from "../src/lib/resume/resumeParser.ts";
import { classifyFormField } from "../extension/autofill/fieldClassifier.ts";
import {
  executeAutofill,
  undoLastAutofill,
  resetAutofillState,
} from "../extension/autofill/autofillEngine.ts";
import { routeInternalMessage } from "../extension/src/backgroundRouter.ts";
import { EventLogQueue } from "../extension/src/externalBridge.ts";
import type { CandidateProfile } from "../src/types/profile.ts";

class SimControl {
  tagName: string;
  type: string;
  name: string;
  id: string;
  placeholder: string;
  value: string;
  checked: boolean;
  disabled = false;
  readOnly = false;
  tabIndex = 0;
  selectedIndex: number;
  options: Array<{ text: string; value: string; disabled?: boolean }>;
  ariaLabel: string;
  style: Record<string, string> = {};
  events: string[] = [];
  nativeSetterCalls = 0;

  constructor(opts: {
    tagName?: string;
    type?: string;
    name?: string;
    id?: string;
    placeholder?: string;
    ariaLabel?: string;
    value?: string;
    checked?: boolean;
    selectedIndex?: number;
    options?: Array<{ text: string; value: string; disabled?: boolean }>;
    trackPrototypeSetter?: boolean;
  }) {
    this.tagName = (opts.tagName ?? "INPUT").toUpperCase();
    this.type = opts.type ?? "text";
    this.name = opts.name ?? "";
    this.id = opts.id ?? "";
    this.placeholder = opts.placeholder ?? "";
    this.ariaLabel = opts.ariaLabel ?? "";
    this.value = opts.value ?? "";
    this.checked = Boolean(opts.checked);
    this.selectedIndex = opts.selectedIndex ?? 0;
    this.options = opts.options ?? [];

    if (opts.trackPrototypeSetter) {
      const proto = Object.create(Object.prototype);
      Object.defineProperty(proto, "value", {
        get: () => this.value,
        set: (v: string) => {
          this.nativeSetterCalls++;
          this.value = v;
        },
        configurable: true,
      });
      Object.setPrototypeOf(this, proto);
      Object.defineProperty(this, "value", {
        get: () => this._rawValue ?? "",
        set: (v: string) => {
          this._rawValue = v;
        },
        configurable: true,
      });
      this._rawValue = opts.value ?? "";
    }
  }

  private _rawValue?: string;

  getAttribute(attr: string): string | null {
    if (attr === "type") return this.type;
    if (attr === "name") return this.name || null;
    if (attr === "id") return this.id || null;
    if (attr === "placeholder") return this.placeholder || null;
    if (attr === "aria-label") return this.ariaLabel || null;
    return null;
  }

  hasAttribute(): boolean {
    return false;
  }

  closest(): HTMLElement | null {
    return null;
  }

  dispatchEvent(ev: { type: string }): boolean {
    this.events.push(ev.type);
    return true;
  }
}

function buildComprehensiveProfile(): CandidateProfile {
  const p = structuredClone(EMPTY_PROFILE);
  p.personal = {
    ...p.personal,
    firstName: "Aarav",
    middleName: "Kumar",
    lastName: "Sharma",
    fullName: "Aarav Kumar Sharma",
    professionalTitle: "Senior QA Automation Engineer",
    email: "aarav@example.com",
    phone: "9876543210",
    countryCode: "+91",
    location: "Bengaluru, Karnataka, India",
    bio: "Automation engineer specializing in Playwright and TypeScript.",
    dateOfBirth: "1998-04-15",
    gender: "Male",
    nationality: "Indian",
    maritalStatus: "Single",
  };
  p.social = {
    linkedin: "https://linkedin.com/in/aarav",
    github: "https://github.com/aarav",
    portfolio: "https://aarav.dev",
    personalWebsite: "https://aaravsharma.dev",
  };
  p.address = {
    currentAddress: "42 MG Road, Bengaluru",
    permanentAddress: "42 MG Road, Bengaluru",
    houseNumber: "42",
    streetName: "MG Road",
    city: "Bengaluru",
    state: "Karnataka",
    country: "India",
    pinCode: "560001",
    sameAsPermanent: true,
  };
  p.professional = {
    ...p.professional!,
    currentCompany: "TechCorp",
    currentJobTitle: "Senior QA Automation Engineer",
    currentDesignation: "SDET II",
    currentEmploymentStatus: "Employed",
    totalExperience: "4 years",
    relevantExperience: "3.5 years",
    experienceYears: "4",
    experienceMonths: "2",
    previousCompany: "StartApp",
    previousJobTitle: "QA Engineer",
    noticePeriod: "30 days",
    noticePeriodDays: "30",
    servingNoticePeriod: false,
    immediateJoiner: false,
    availableToJoin: "30 days",
  };
  p.compensation = {
    ...p.compensation!,
    currentSalary: "1200000",
    currentCtc: "12 LPA",
    expectedSalary: "1800000",
    expectedCtc: "18 LPA",
    salaryCurrency: "INR",
    salaryNegotiable: true,
  };
  p.educationSummary = {
    ...p.educationSummary!,
    highestQualification: "B.Tech",
    degree: "B.Tech",
    fieldOfStudy: "Computer Science",
    collegeName: "NIT Surathkal",
    universityName: "NIT Surathkal",
    institutionName: "NIT Surathkal",
    graduationYear: "2020",
    yearOfPassing: "2020",
    cgpa: "8.8",
    percentage: "85",
  };
  p.skills = ["Playwright", "TypeScript", "Selenium WebDriver", "REST APIs", "SQL"];
  p.technicalSkills = {
    ...p.technicalSkills!,
    technicalSkills: ["Playwright", "TypeScript", "Selenium WebDriver"],
    primarySkills: ["Playwright", "TypeScript"],
    programmingLanguages: ["TypeScript", "JavaScript", "Python"],
    automationTestingTools: ["Playwright", "Selenium WebDriver"],
    playwrightExperience: "3 years",
  };
  p.preferences = {
    ...p.preferences,
    workAuthorization: "Authorized to work in India",
    requiresSponsorship: false,
    noticePeriod: "30 days",
    desiredSalary: "18 LPA",
    currency: "INR",
    openToRemote: true,
    preferredLocations: ["Bengaluru", "Remote"],
    jobTitles: ["SDET II", "QA Lead"],
    willingToRelocate: true,
    preferredWorkMode: "Hybrid",
    willingToWorkNightShifts: false,
    willingToTravel: true,
  };
  p.workAuthorizationDetails = {
    authorizedToWork: true,
    workAuthorizationStatus: "Authorized to work in India",
    visaStatus: "Citizen",
    requireVisaSponsorship: false,
    validPassport: true,
    willingToUndergoBackgroundVerification: true,
  };
  p.hrQuestions = {
    ...p.hrQuestions!,
    tellMeAboutYourself: "I am a QA Automation Engineer with 4 years of Playwright experience.",
    whyShouldWeHireYou: "I build fast, reliable CI-ready Playwright and API test suites.",
    strengths: "Debugging flaky tests and designing maintainable test architecture.",
  };
  return p;
}

test("ProfileStorageService supports partial section updates and preserves unrelated data", async () => {
  const adapter = new MemoryStorageAdapter();
  const service = new ProfileStorageService(adapter);

  await service.updatePersonal({ firstName: "Aarav", email: "aarav@example.com" });
  await service.updateSection("address", { city: "Bengaluru", pinCode: "560001" });
  await service.updateSection("compensation", { expectedCtc: "18 LPA", salaryNegotiable: true });

  const reloaded = await service.getProfile();
  assert.strictEqual(reloaded.personal.firstName, "Aarav");
  assert.strictEqual(reloaded.address?.city, "Bengaluru");
  assert.strictEqual(reloaded.address?.pinCode, "560001");
  assert.strictEqual(reloaded.compensation?.expectedCtc, "18 LPA");

  const missing = getMissingRecommendedFields(reloaded);
  assert.ok(missing.some((m) => m.key === "education"));
  assert.ok(computeProfileCompletion(reloaded) > 0);
});

test("sanitizeProfileData preserves legacy v1 profiles without flagging healed=true for absent v2 sections", () => {
  const legacy = {
    personal: {
      firstName: "Jane",
      lastName: "Doe",
      professionalTitle: "Developer",
      email: "jane@example.com",
      phone: "1234567890",
      location: "Delhi, India",
      bio: "Engineer",
    },
    social: { linkedin: "", github: "", portfolio: "" },
    experience: [],
    education: [],
    skills: ["TypeScript"],
    preferences: {
      workAuthorization: "Authorized",
      requiresSponsorship: false,
      noticePeriod: "Immediate",
      desiredSalary: "10 LPA",
      currency: "INR",
      openToRemote: true,
      preferredLocations: [],
      jobTitles: [],
      willingToRelocate: false,
    },
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  const res = sanitizeProfileData(legacy);
  assert.strictEqual(res.healed, false);
  assert.strictEqual(res.profile.address?.city, "");
  assert.strictEqual(res.profile.hrQuestions?.whyShouldWeHireYou, "");
});

test("Resume parser extracts extended fields and mergeParsedProfile avoids overwriting manual edits", () => {
  const resumeText = `
Aarav Kumar Sharma
Senior QA Automation Engineer
aarav@example.com | +91 9876543210 | Bengaluru, India 560001
https://linkedin.com/in/aarav | https://github.com/aarav

SUMMARY
4 years of experience in Playwright, TypeScript, and REST APIs.

EDUCATION
B.Tech in Computer Science at NIT Surathkal (2016 - 2020) CGPA: 8.8

PROJECTS
Automated E2E Framework for Banking Portal

CERTIFICATIONS
ISTQB Foundation Level
`;

  const parsed = parseResumeTextToProfile(resumeText);
  assert.strictEqual(parsed.personal.middleName, "Kumar");
  assert.strictEqual(parsed.personal.countryCode, "+91");
  assert.strictEqual(parsed.address?.pinCode, "560001");
  assert.strictEqual(parsed.educationSummary?.cgpa, "8.8");
  assert.ok(parsed.educationSummary?.academicProjects.includes("Automated E2E Framework"));
  assert.ok(parsed.educationSummary?.certifications.includes("ISTQB"));
  assert.ok(parsed.technicalSkills?.automationTestingTools.includes("Playwright"));

  const manual = structuredClone(EMPTY_PROFILE);
  manual.personal.email = "manual-override@example.com";

  const safeMerge = mergeParsedProfile(manual, parsed, false);
  assert.strictEqual(safeMerge.profile.personal.email, "manual-override@example.com");
  assert.ok(safeMerge.skippedFields.includes("personal.email"));
  assert.strictEqual(safeMerge.profile.personal.firstName, "Aarav");

  const overwriteMerge = mergeParsedProfile(manual, parsed, true);
  assert.strictEqual(overwriteMerge.profile.personal.email, "aarav@example.com");
});

test("Smart field matching handles aliases, semantic HR questions, and opt-in demographics", () => {
  const expectedPkg = classifyFormField(
    new SimControl({ placeholder: "Expected Package" }) as unknown as HTMLElement
  );
  assert.strictEqual(expectedPkg?.type, "expectedSalary");

  const overallExp = classifyFormField(
    new SimControl({ ariaLabel: "Overall Experience" }) as unknown as HTMLElement
  );
  assert.strictEqual(overallExp?.type, "experience");

  const gradYear = classifyFormField(
    new SimControl({ placeholder: "Year of Passing" }) as unknown as HTMLElement
  );
  assert.strictEqual(gradYear?.type, "educationGradYear");

  const goodFit = classifyFormField(
    new SimControl({ tagName: "TEXTAREA", ariaLabel: "Why Are You a Good Fit?" }) as unknown as HTMLElement
  );
  assert.strictEqual(goodFit?.type, "whyShouldWeHireYou");

  // Demographics blocked by default, enabled via opt-in, EEO always blocked
  const dobEl = new SimControl({ type: "date", ariaLabel: "Date of Birth" }) as unknown as HTMLElement;
  assert.strictEqual(classifyFormField(dobEl), null);
  assert.strictEqual(
    classifyFormField(dobEl, { allowPersonalDemographics: true })?.type,
    "dateOfBirth"
  );

  const raceEl = new SimControl({ ariaLabel: "Race / Ethnicity" }) as unknown as HTMLElement;
  assert.strictEqual(
    classifyFormField(raceEl, { allowPersonalDemographics: true }),
    null
  );
});

test("One-click autofill handles text, React inputs, number, date, select, radio, checkbox, partial profile, undo, and summary counts", () => {
  resetAutofillState();
  const profile = buildComprehensiveProfile();

  const reactFirstName = new SimControl({
    placeholder: "First Name",
    trackPrototypeSetter: true,
  });
  const expYearsNum = new SimControl({
    type: "number",
    ariaLabel: "Experience in Years",
  });
  const dobDate = new SimControl({
    type: "date",
    ariaLabel: "Date of Birth",
  });
  const workModeSelect = new SimControl({
    tagName: "SELECT",
    ariaLabel: "Preferred Work Mode",
    options: [
      { text: "Select", value: "" },
      { text: "Remote", value: "remote" },
      { text: "Hybrid", value: "hybrid" },
      { text: "On-site", value: "onsite" },
    ],
  });
  const sponsorYes = new SimControl({
    type: "radio",
    name: "sponsorship",
    value: "yes",
    ariaLabel: "Yes",
  });
  const sponsorNo = new SimControl({
    type: "radio",
    name: "sponsorship",
    value: "no",
    ariaLabel: "No",
  });
  const relocateCheckbox = new SimControl({
    type: "checkbox",
    ariaLabel: "Willing to Relocate",
    checked: false,
  });
  const whyHireTextarea = new SimControl({
    tagName: "TEXTAREA",
    ariaLabel: "What makes you the right candidate?",
  });
  const unavailableField = new SimControl({
    ariaLabel: "Expected Joining Date",
  });
  const unmatchedField = new SimControl({
    ariaLabel: "Favorite Lunch Dish",
  });

  const mockDoc = {
    querySelectorAll() {
      return [
        reactFirstName,
        expYearsNum,
        dobDate,
        workModeSelect,
        sponsorYes,
        sponsorNo,
        relocateCheckbox,
        whyHireTextarea,
        unavailableField,
        unmatchedField,
      ];
    },
  } as unknown as Document;

  const result = executeAutofill(profile, {
    root: mockDoc,
    allowPersonalDemographics: true,
    allowRadioCheckbox: true,
  });

  assert.strictEqual(reactFirstName.value, "Aarav");
  assert.ok(reactFirstName.nativeSetterCalls >= 1, "Should invoke prototype setter for React");
  assert.strictEqual(expYearsNum.value, "4");
  assert.strictEqual(dobDate.value, "1998-04-15");
  assert.strictEqual(workModeSelect.selectedIndex, 2); // Hybrid
  assert.strictEqual(sponsorNo.checked, true);
  assert.strictEqual(sponsorYes.checked, false);
  assert.strictEqual(relocateCheckbox.checked, true);
  assert.strictEqual(
    whyHireTextarea.value,
    "I build fast, reliable CI-ready Playwright and API test suites."
  );

  assert.strictEqual(result.filledCount, 7);
  assert.strictEqual(result.unmatchedCount, 1);
  assert.strictEqual(result.unavailableCount, 1);
  assert.strictEqual(result.unmatchedFields?.[0]?.label, "Favorite Lunch Dish");
  assert.strictEqual(result.canUndo, true);

  const undoRes = undoLastAutofill();
  assert.strictEqual(undoRes.success, true);
  assert.strictEqual(reactFirstName.value, "");
  assert.strictEqual(sponsorNo.checked, false);
  assert.strictEqual(relocateCheckbox.checked, false);
  assert.strictEqual(workModeSelect.selectedIndex, 0);
});

test("Background router persists SAVE_PROFILE and manifest configures options_ui", async () => {
  const storage: Record<string, unknown> = {};
  const deps = {
    extensionVersion: "1.0.0",
    runtimeId: "applymate-test",
    tabPageInfo: new Map(),
    eventLogQueue: new EventLogQueue(() => {}),
    ensureEventLogHydrated: async () => {},
    readStorage: async (k: string) => ({ [k]: storage[k] }),
    writeStorage: async (items: Record<string, unknown>) => {
      Object.assign(storage, items);
    },
    queryActiveTab: async () => null,
    sendMessageToTab: async () => null,
  };

  const prof = buildComprehensiveProfile();
  const res = await routeInternalMessage(
    { type: "SAVE_PROFILE", payload: prof },
    { id: "applymate-test" },
    deps
  );

  assert.ok(res);
  assert.strictEqual(res.type, "SAVE_PROFILE_RES");
  assert.strictEqual((storage.applymate_profile as CandidateProfile).address?.pinCode, "560001");
  assert.strictEqual(storage.applymate_setup_completed, true);

  const manifest = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "extension", "manifest.json"), "utf8")
  ) as { options_ui?: { page?: string } };
  assert.strictEqual(manifest.options_ui?.page, "dist/options.html");
});

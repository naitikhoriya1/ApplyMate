"use client";

/**
 * ComprehensiveProfileSections — Modular editable sections for all extended
 * ApplyMate job application profile categories:
 *  - Address Information
 *  - Professional Summary & Availability
 *  - Salary & Compensation
 *  - Education Summary, Projects & Certifications
 *  - Technical Skills Breakdown & Tool Experience
 *  - Work Authorization & Verification
 *  - Application & HR Questions
 *  - Documents Checklist (metadata/notes only; PDFs stay in IndexedDB)
 */

import React, { useState } from "react";
import {
  MapPin,
  Briefcase,
  DollarSign,
  GraduationCap,
  Code2,
  ShieldCheck,
  MessageSquareText,
  FolderOpen,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type {
  AddressInfo,
  CompensationInfo,
  DocumentNotesProfile,
  EducationSummary,
  HRQuestionsProfile,
  ProfessionalInfo,
  TechnicalSkillsProfile,
  WorkAuthorizationDetails,
} from "@/types/profile";
import {
  EMPTY_ADDRESS,
  EMPTY_COMPENSATION,
  EMPTY_DOCUMENTS,
  EMPTY_EDUCATION_SUMMARY,
  EMPTY_HR_QUESTIONS,
  EMPTY_PROFESSIONAL,
  EMPTY_TECHNICAL_SKILLS,
  EMPTY_WORK_AUTHORIZATION_DETAILS,
} from "@/lib/profile/defaultProfile";

function EditSaveActions({
  editing,
  onEdit,
  onSave,
  onCancel,
}: {
  editing: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return editing ? (
    <div className="flex gap-2">
      <Button size="sm" variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      <Button size="sm" onClick={onSave}>
        Save changes
      </Button>
    </div>
  ) : (
    <Button size="sm" variant="secondary" onClick={onEdit}>
      Edit
    </Button>
  );
}

// ─── 1. Address Information ──────────────────────────────────────────────────

export function AddressInfoForm({
  address,
  onSave,
}: {
  address?: AddressInfo;
  onSave: (next: AddressInfo) => void;
}) {
  const initial: AddressInfo = { ...EMPTY_ADDRESS, ...(address ?? {}) };
  const [draft, setDraft] = useState<AddressInfo>(initial);
  const [editing, setEditing] = useState(false);

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<MapPin size={18} />}
          title="Address Information"
          description="Current and permanent residential details for career portals."
          action={
            <EditSaveActions
              editing={editing}
              onEdit={() => setEditing(true)}
              onCancel={() => {
                setDraft(initial);
                setEditing(false);
              }}
              onSave={() => {
                const finalDraft = draft.sameAsPermanent
                  ? { ...draft, permanentAddress: draft.currentAddress }
                  : draft;
                onSave(finalDraft);
                setEditing(false);
              }}
            />
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <FormField label="House / Flat Number">
            <Input
              value={draft.houseNumber}
              onChange={(e) => setDraft({ ...draft, houseNumber: e.target.value })}
              disabled={!editing}
              placeholder="e.g. A-42"
            />
          </FormField>
          <FormField label="Street Name" className="lg:col-span-2">
            <Input
              value={draft.streetName}
              onChange={(e) => setDraft({ ...draft, streetName: e.target.value })}
              disabled={!editing}
              placeholder="Street / Locality"
            />
          </FormField>
          <FormField label="City">
            <Input
              value={draft.city}
              onChange={(e) => setDraft({ ...draft, city: e.target.value })}
              disabled={!editing}
              placeholder="New Delhi"
            />
          </FormField>
          <FormField label="State / Province">
            <Input
              value={draft.state}
              onChange={(e) => setDraft({ ...draft, state: e.target.value })}
              disabled={!editing}
              placeholder="Delhi"
            />
          </FormField>
          <FormField label="Country">
            <Input
              value={draft.country}
              onChange={(e) => setDraft({ ...draft, country: e.target.value })}
              disabled={!editing}
              placeholder="India"
            />
          </FormField>
          <FormField label="PIN / Postal Code">
            <Input
              value={draft.pinCode}
              onChange={(e) => setDraft({ ...draft, pinCode: e.target.value })}
              disabled={!editing}
              placeholder="110001"
            />
          </FormField>
          <FormField label="Current Address" className="sm:col-span-2">
            <Input
              value={draft.currentAddress}
              onChange={(e) => setDraft({ ...draft, currentAddress: e.target.value })}
              disabled={!editing}
              placeholder="Full current address"
            />
          </FormField>
          <FormField label="Permanent Address" className="sm:col-span-2">
            <Input
              value={draft.sameAsPermanent ? draft.currentAddress : draft.permanentAddress}
              onChange={(e) => setDraft({ ...draft, permanentAddress: e.target.value })}
              disabled={!editing || draft.sameAsPermanent}
              placeholder="Full permanent address"
            />
          </FormField>
        </div>

        <label className="mt-4 inline-flex items-center gap-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.sameAsPermanent}
            onChange={(e) =>
              setDraft({
                ...draft,
                sameAsPermanent: e.target.checked,
                permanentAddress: e.target.checked ? draft.currentAddress : draft.permanentAddress,
              })
            }
            disabled={!editing}
            className="rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
          />
          Current address is the same as permanent address
        </label>
      </CardContent>
    </Card>
  );
}

// ─── 2. Professional & Notice Period Summary ─────────────────────────────────

export function ProfessionalInfoForm({
  professional,
  onSave,
}: {
  professional?: ProfessionalInfo;
  onSave: (next: ProfessionalInfo) => void;
}) {
  const initial: ProfessionalInfo = { ...EMPTY_PROFESSIONAL, ...(professional ?? {}) };
  const [draft, setDraft] = useState<ProfessionalInfo>(initial);
  const [editing, setEditing] = useState(false);

  const strField = (
    key: keyof ProfessionalInfo,
    label: string,
    opts?: { placeholder?: string; type?: string; span?: string }
  ) => (
    <FormField label={label} className={opts?.span}>
      <Input
        type={opts?.type ?? "text"}
        value={String(draft[key] ?? "")}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        disabled={!editing}
        placeholder={opts?.placeholder}
      />
    </FormField>
  );

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<Briefcase size={18} />}
          title="Professional Summary & Availability"
          description="Experience breakdown, current/previous roles, notice period, and joining dates."
          action={
            <EditSaveActions
              editing={editing}
              onEdit={() => setEditing(true)}
              onCancel={() => {
                setDraft(initial);
                setEditing(false);
              }}
              onSave={() => {
                onSave(draft);
                setEditing(false);
              }}
            />
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {strField("currentCompany", "Current Company", { placeholder: "Company name" })}
          {strField("currentJobTitle", "Current Job Title", { placeholder: "QA Automation Engineer" })}
          {strField("currentDesignation", "Current Designation", { placeholder: "SDET I" })}
          {strField("currentEmploymentStatus", "Employment Status", { placeholder: "Employed / Serving Notice / Immediate" })}
          {strField("totalExperience", "Total Experience", { placeholder: "e.g. 2.5 years" })}
          {strField("relevantExperience", "Relevant Experience", { placeholder: "e.g. 2 years" })}
          {strField("experienceYears", "Experience (Years)", { type: "number", placeholder: "2" })}
          {strField("experienceMonths", "Experience (Months)", { type: "number", placeholder: "6" })}
          {strField("internshipExperience", "Internship Experience", { placeholder: "e.g. 6 months" })}
          {strField("previousCompany", "Previous Company", { placeholder: "Previous employer" })}
          {strField("previousJobTitle", "Previous Job Title", { placeholder: "Frontend Developer" })}
          {strField("noticePeriod", "Notice Period", { placeholder: "e.g. 30 days / Immediate" })}
          {strField("noticePeriodDays", "Notice Period (Days)", { type: "number", placeholder: "30" })}
          {strField("availableToJoin", "Available to Join", { placeholder: "e.g. Immediately / Within 15 days" })}
          {strField("expectedJoiningDate", "Expected Joining Date", { type: "date" })}
          {strField("lastWorkingDate", "Last Working Date", { type: "date" })}
        </div>

        <div className="mt-4">
          <FormField label="Previous Employment Description">
            <Textarea
              value={draft.previousEmploymentDescription}
              onChange={(e) => setDraft({ ...draft, previousEmploymentDescription: e.target.value })}
              disabled={!editing}
              rows={2}
              placeholder="Summary of responsibilities in your previous role..."
            />
          </FormField>
        </div>

        <div className="mt-4 flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.servingNoticePeriod}
              onChange={(e) => setDraft({ ...draft, servingNoticePeriod: e.target.checked })}
              disabled={!editing}
              className="rounded border-zinc-300 text-blue-600"
            />
            Currently Serving Notice Period
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.immediateJoiner}
              onChange={(e) => setDraft({ ...draft, immediateJoiner: e.target.checked })}
              disabled={!editing}
              className="rounded border-zinc-300 text-blue-600"
            />
            Immediate Joiner
          </label>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── 3. Salary & Compensation ────────────────────────────────────────────────

export function CompensationForm({
  compensation,
  onSave,
}: {
  compensation?: CompensationInfo;
  onSave: (next: CompensationInfo) => void;
}) {
  const initial: CompensationInfo = { ...EMPTY_COMPENSATION, ...(compensation ?? {}) };
  const [draft, setDraft] = useState<CompensationInfo>(initial);
  const [editing, setEditing] = useState(false);

  const compField = (key: keyof CompensationInfo, label: string, placeholder: string) => (
    <FormField label={label}>
      <Input
        value={String(draft[key] ?? "")}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        disabled={!editing}
        placeholder={placeholder}
      />
    </FormField>
  );

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<DollarSign size={18} />}
          title="Salary & Compensation"
          description="Current and expected CTC / monthly / annual figures for portal forms."
          action={
            <EditSaveActions
              editing={editing}
              onEdit={() => setEditing(true)}
              onCancel={() => {
                setDraft(initial);
                setEditing(false);
              }}
              onSave={() => {
                onSave(draft);
                setEditing(false);
              }}
            />
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {compField("currentSalary", "Current Salary", "e.g. 600000")}
          {compField("currentCtc", "Current CTC", "e.g. 6 LPA")}
          {compField("currentAnnualCtc", "Current Annual CTC", "e.g. 600000")}
          {compField("currentMonthlySalary", "Current Monthly Salary", "e.g. 50000")}
          {compField("expectedSalary", "Expected Salary", "e.g. 900000")}
          {compField("expectedCtc", "Expected CTC", "e.g. 9 LPA")}
          {compField("expectedAnnualCtc", "Expected Annual CTC", "e.g. 900000")}
          {compField("expectedMonthlySalary", "Expected Monthly Salary", "e.g. 75000")}
          {compField("salaryCurrency", "Salary Currency", "INR / USD / EUR")}
        </div>

        <label className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.salaryNegotiable}
            onChange={(e) => setDraft({ ...draft, salaryNegotiable: e.target.checked })}
            disabled={!editing}
            className="rounded border-zinc-300 text-blue-600"
          />
          Salary is Negotiable
        </label>
      </CardContent>
    </Card>
  );
}

// ─── 4. Education Summary, Projects & Certifications ─────────────────────────

export function EducationSummaryForm({
  educationSummary,
  onSave,
}: {
  educationSummary?: EducationSummary;
  onSave: (next: EducationSummary) => void;
}) {
  const initial: EducationSummary = { ...EMPTY_EDUCATION_SUMMARY, ...(educationSummary ?? {}) };
  const [draft, setDraft] = useState<EducationSummary>(initial);
  const [editing, setEditing] = useState(false);

  const eduField = (key: keyof EducationSummary, label: string, placeholder = "") => (
    <FormField label={label}>
      <Input
        value={draft[key]}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        disabled={!editing}
        placeholder={placeholder}
      />
    </FormField>
  );

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<GraduationCap size={18} />}
          title="Education Summary, Projects & Certifications"
          description="Quick-fill academic fields, passing year, CGPA/percentage, projects, and certifications."
          action={
            <EditSaveActions
              editing={editing}
              onEdit={() => setEditing(true)}
              onCancel={() => {
                setDraft(initial);
                setEditing(false);
              }}
              onSave={() => {
                onSave(draft);
                setEditing(false);
              }}
            />
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {eduField("highestQualification", "Highest Qualification", "e.g. B.Tech")}
          {eduField("degree", "Degree", "B.Tech / B.E. / MCA")}
          {eduField("educationLevel", "Education Level", "Bachelor's / Master's")}
          {eduField("fieldOfStudy", "Field of Study", "Computer Science")}
          {eduField("specialization", "Specialization", "Software Engineering")}
          {eduField("collegeName", "College Name", "College Name")}
          {eduField("universityName", "University Name", "University Name")}
          {eduField("institutionName", "Institution Name", "Institution Name")}
          {eduField("graduationYear", "Graduation Year", "2025")}
          {eduField("yearOfPassing", "Year of Passing", "2025")}
          {eduField("educationStartYear", "Education Start Year", "2021")}
          {eduField("educationEndYear", "Education End Year", "2025")}
          {eduField("cgpa", "CGPA", "8.6")}
          {eduField("percentage", "Percentage (%)", "84.5")}
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Academic Projects">
            <Textarea
              value={draft.academicProjects}
              onChange={(e) => setDraft({ ...draft, academicProjects: e.target.value })}
              disabled={!editing}
              rows={3}
              placeholder="Key academic or capstone projects..."
            />
          </FormField>
          <FormField label="Certifications">
            <Textarea
              value={draft.certifications}
              onChange={(e) => setDraft({ ...draft, certifications: e.target.value })}
              disabled={!editing}
              rows={3}
              placeholder="ISTQB Foundation, AWS Certified, etc."
            />
          </FormField>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── 5. Technical Skills Breakdown ───────────────────────────────────────────

export function TechnicalSkillsDetailForm({
  technicalSkills,
  onSave,
}: {
  technicalSkills?: TechnicalSkillsProfile;
  onSave: (next: TechnicalSkillsProfile) => void;
}) {
  const initial: TechnicalSkillsProfile = {
    ...EMPTY_TECHNICAL_SKILLS,
    ...(technicalSkills ?? {}),
  };
  const [draft, setDraft] = useState<TechnicalSkillsProfile>(initial);
  const [editing, setEditing] = useState(false);

  const listField = (
    key:
      | "technicalSkills"
      | "primarySkills"
      | "secondarySkills"
      | "programmingLanguages"
      | "frameworks"
      | "testingTools"
      | "automationTestingTools"
      | "apiTestingTools"
      | "databaseSkills"
      | "toolsAndTechnologies",
    label: string,
    placeholder: string
  ) => (
    <FormField label={label} hint="Comma-separated">
      <Input
        value={(draft[key] ?? []).join(", ")}
        onChange={(e) =>
          setDraft({
            ...draft,
            [key]: e.target.value
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          })
        }
        disabled={!editing}
        placeholder={placeholder}
      />
    </FormField>
  );

  const expField = (
    key:
      | "manualTestingExperience"
      | "automationTestingExperience"
      | "apiTestingExperience"
      | "seleniumExperience"
      | "playwrightExperience"
      | "cypressExperience"
      | "sqlExperience",
    label: string
  ) => (
    <FormField label={label}>
      <Input
        value={draft[key]}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        disabled={!editing}
        placeholder="e.g. 2 years"
      />
    </FormField>
  );

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<Code2 size={18} />}
          title="Categorized Technical Skills & Tool Experience"
          description="Structured stacks and per-tool experience years for technical screening forms."
          action={
            <EditSaveActions
              editing={editing}
              onEdit={() => setEditing(true)}
              onCancel={() => {
                setDraft(initial);
                setEditing(false);
              }}
              onSave={() => {
                onSave(draft);
                setEditing(false);
              }}
            />
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {listField("primarySkills", "Primary Skills", "Playwright, TypeScript, REST APIs")}
          {listField("secondarySkills", "Secondary Skills", "Docker, CI/CD, Git")}
          {listField("programmingLanguages", "Programming Languages", "TypeScript, JavaScript, Python")}
          {listField("frameworks", "Frameworks", "React.js, Next.js, Node.js")}
          {listField("testingTools", "Testing Tools", "Jest, React Testing Library, Postman")}
          {listField("automationTestingTools", "Automation Testing Tools", "Playwright, Selenium, Cypress")}
          {listField("apiTestingTools", "API Testing Tools", "Postman, REST Assured, Supertest")}
          {listField("databaseSkills", "Database Skills", "PostgreSQL, MySQL, MongoDB")}
          {listField("toolsAndTechnologies", "Tools & Technologies", "Git, GitHub Actions, Docker")}
          {listField("technicalSkills", "All Technical Skills", "Combined skill list")}
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {expField("manualTestingExperience", "Manual Testing Exp")}
          {expField("automationTestingExperience", "Automation Testing Exp")}
          {expField("apiTestingExperience", "API Testing Exp")}
          {expField("seleniumExperience", "Selenium Experience")}
          {expField("playwrightExperience", "Playwright Experience")}
          {expField("cypressExperience", "Cypress Experience")}
          {expField("sqlExperience", "SQL Experience")}
        </div>

        <div className="mt-4">
          <FormField label="Skill Summary">
            <Textarea
              value={draft.skillSummary}
              onChange={(e) => setDraft({ ...draft, skillSummary: e.target.value })}
              disabled={!editing}
              rows={2}
              placeholder="Concise summary of your technical strengths..."
            />
          </FormField>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── 6. Work Authorization & Background Verification ─────────────────────────

export function WorkAuthorizationForm({
  details,
  onSave,
}: {
  details?: WorkAuthorizationDetails;
  onSave: (next: WorkAuthorizationDetails) => void;
}) {
  const initial: WorkAuthorizationDetails = {
    ...EMPTY_WORK_AUTHORIZATION_DETAILS,
    ...(details ?? {}),
  };
  const [draft, setDraft] = useState<WorkAuthorizationDetails>(initial);
  const [editing, setEditing] = useState(false);

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<ShieldCheck size={18} />}
          title="Work Authorization & Verification"
          description="Visa, work eligibility, passport availability, and background verification."
          action={
            <EditSaveActions
              editing={editing}
              onEdit={() => setEditing(true)}
              onCancel={() => {
                setDraft(initial);
                setEditing(false);
              }}
              onSave={() => {
                onSave(draft);
                setEditing(false);
              }}
            />
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Work Authorization Status">
            <Input
              value={draft.workAuthorizationStatus}
              onChange={(e) => setDraft({ ...draft, workAuthorizationStatus: e.target.value })}
              disabled={!editing}
              placeholder="Authorized to work in India"
            />
          </FormField>
          <FormField label="Visa Status">
            <Input
              value={draft.visaStatus}
              onChange={(e) => setDraft({ ...draft, visaStatus: e.target.value })}
              disabled={!editing}
              placeholder="Citizen / Permanent Resident / H-1B / N/A"
            />
          </FormField>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              ["authorizedToWork", "Authorized to Work"],
              ["requireVisaSponsorship", "Require Visa Sponsorship"],
              ["validPassport", "Valid Passport"],
              ["willingToUndergoBackgroundVerification", "Willing to Undergo Background Verification"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center gap-2.5 p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
                disabled={!editing}
                className="rounded border-zinc-300 text-blue-600"
              />
              {label}
            </label>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── 7. Application & HR Questions ───────────────────────────────────────────

const HR_QUESTION_FIELDS: Array<{ key: keyof HRQuestionsProfile; label: string; placeholder: string }> = [
  { key: "tellMeAboutYourself", label: "Tell Me About Yourself", placeholder: "Your concise elevator pitch..." },
  { key: "professionalSummary", label: "Professional Summary", placeholder: "High-level career overview..." },
  { key: "careerObjective", label: "Career Objective", placeholder: "What role/impact you are targeting..." },
  { key: "whyShouldWeHireYou", label: "Why Should We Hire You?", placeholder: "Value you bring to the team..." },
  { key: "whyInterestedInRole", label: "Why Are You Interested in This Role?", placeholder: "Why this role fits your background..." },
  { key: "whyJoinCompany", label: "Why Do You Want to Join Our Company?", placeholder: "Company-adaptable motivation..." },
  { key: "whyLookingForChange", label: "Why Are You Looking for a Job Change?", placeholder: "Growth, learning, new challenges..." },
  { key: "strengths", label: "Strengths", placeholder: "Core professional strengths..." },
  { key: "weaknesses", label: "Weaknesses", placeholder: "Area of improvement & mitigation..." },
  { key: "careerGoals", label: "Career Goals", placeholder: "Short & long-term career goals..." },
  { key: "greatestAchievement", label: "Greatest Achievement", placeholder: "Impactful milestone or project..." },
  { key: "relevantProjectExperience", label: "Relevant Project Experience", placeholder: "Key project details..." },
  { key: "problemSolvingExperience", label: "Problem-Solving Experience", placeholder: "Example of resolving a tough bug/issue..." },
  { key: "additionalInformation", label: "Additional Information", placeholder: "Anything else recruiters should know..." },
  { key: "coverLetter", label: "Default Cover Letter", placeholder: "Saved reusable cover letter body..." },
  { key: "recruiterMessage", label: "Application Message to Recruiter", placeholder: "Short note for hiring managers..." },
];

export function HRQuestionsForm({
  hrQuestions,
  onSave,
}: {
  hrQuestions?: HRQuestionsProfile;
  onSave: (next: HRQuestionsProfile) => void;
}) {
  const initial: HRQuestionsProfile = { ...EMPTY_HR_QUESTIONS, ...(hrQuestions ?? {}) };
  const [draft, setDraft] = useState<HRQuestionsProfile>(initial);
  const [editing, setEditing] = useState(false);

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<MessageSquareText size={18} />}
          title="Application & HR Screening Questions"
          description="Pre-written grounded answers matched automatically to common screening textareas."
          action={
            <EditSaveActions
              editing={editing}
              onEdit={() => setEditing(true)}
              onCancel={() => {
                setDraft(initial);
                setEditing(false);
              }}
              onSave={() => {
                onSave(draft);
                setEditing(false);
              }}
            />
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {HR_QUESTION_FIELDS.map(({ key, label, placeholder }) => (
            <FormField key={key} label={label}>
              <Textarea
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                disabled={!editing}
                rows={3}
                placeholder={placeholder}
              />
            </FormField>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── 8. Documents Metadata Checklist ─────────────────────────────────────────

const DOCUMENT_FIELDS: Array<{ key: keyof DocumentNotesProfile; label: string; placeholder: string }> = [
  { key: "resume", label: "Resume (Reference / Link)", placeholder: "Stored locally in Resume Manager (IndexedDB) or Drive URL" },
  { key: "coverLetter", label: "Cover Letter Link / Note", placeholder: "Link or filename reference" },
  { key: "profilePhoto", label: "Profile Photo URL / Note", placeholder: "Optional headshot link" },
  { key: "portfolio", label: "Portfolio Document / Link", placeholder: "Portfolio PDF or URL" },
  { key: "certificates", label: "Certificates", placeholder: "Links or notes for certifications" },
  { key: "academicTranscript", label: "Academic Transcript", placeholder: "Link or readiness note" },
  { key: "experienceLetter", label: "Experience Letter", placeholder: "Link or readiness note" },
  { key: "payslip", label: "Payslip Reference", placeholder: "Readiness note (never auto-uploaded)" },
  { key: "otherDocuments", label: "Other Documents", placeholder: "Any additional document links/notes" },
];

export function DocumentsChecklistForm({
  documents,
  onSave,
}: {
  documents?: DocumentNotesProfile;
  onSave: (next: DocumentNotesProfile) => void;
}) {
  const initial: DocumentNotesProfile = { ...EMPTY_DOCUMENTS, ...(documents ?? {}) };
  const [draft, setDraft] = useState<DocumentNotesProfile>(initial);
  const [editing, setEditing] = useState(false);

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<FolderOpen size={18} />}
          title="Documents Reference Checklist"
          description="Track document links and readiness notes. PDF binaries remain strictly in IndexedDB and are never auto-uploaded."
          action={
            <EditSaveActions
              editing={editing}
              onEdit={() => setEditing(true)}
              onCancel={() => {
                setDraft(initial);
                setEditing(false);
              }}
              onSave={() => {
                onSave(draft);
                setEditing(false);
              }}
            />
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DOCUMENT_FIELDS.map(({ key, label, placeholder }) => (
            <FormField key={key} label={label}>
              <Input
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                disabled={!editing}
                placeholder={placeholder}
              />
            </FormField>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

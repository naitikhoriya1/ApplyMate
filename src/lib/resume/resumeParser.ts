/**
 * ApplyMate — Deterministic PDF Text & Resume-to-Profile Parser
 *
 * Extracts structured candidate details from an uploaded PDF resume locally
 * in the browser without external dependencies or network uploads.
 */

import type { CandidateProfile, Education, Experience } from "../../types/profile.ts";
import { EMPTY_PROFILE } from "../profile/defaultProfile.ts";

const KNOWN_SKILLS: Array<{ name: string; pattern: RegExp }> = [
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
  { name: "Component Testing", pattern: /\bcomponent\s*testing\b/i },
];

function unescapePdfString(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, " ")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

function extractTextOperators(content: string): string {
  const chunks: string[] = [];
  // Match literal strings in ( ... ) Tj or inside [ ( ... ) ] TJ
  const stringRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = stringRegex.exec(content)) !== null) {
    const decoded = unescapePdfString(match[1]).trim();
    if (decoded && /[a-zA-Z0-9@.+]/.test(decoded)) {
      chunks.push(decoded);
    }
  }
  return chunks.join(" ");
}

async function tryInflateBytes(bytes: Uint8Array): Promise<string | null> {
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

/**
 * Extracts readable text from a PDF ArrayBuffer using native stream parsing
 * and Web DecompressionStream (supported in Safari 16.4+, Chrome, Node 18+).
 */
export async function extractTextFromPdfBuffer(
  buffer: ArrayBuffer
): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const rawText = new TextDecoder("latin1").decode(bytes);

  const extractedParts: string[] = [];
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

    let decodedStream: string | null = null;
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

  // Fallback for plain-text PDFs / text-operator-free test fixtures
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

function splitSections(lines: string[]): Record<string, string[]> {
  const sections: Record<string, string[]> = { header: [] };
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

const SKILL_CATEGORIES: Record<
  string,
  | "programmingLanguages"
  | "frameworks"
  | "automationTestingTools"
  | "apiTestingTools"
  | "testingTools"
  | "databaseSkills"
  | "toolsAndTechnologies"
> = {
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
  AWS: "toolsAndTechnologies",
};

/**
 * Parses extracted resume text into a structured CandidateProfile starting
 * from EMPTY_PROFILE.
 */
export function parseResumeTextToProfile(text: string): CandidateProfile {
  const base = structuredClone(EMPTY_PROFILE);
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return base;

  const lines = normalized
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const sections = splitSections(lines);

  // 1. Contact details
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

  // 2. Name, Title, Location from header lines
  const headerLines = sections.header ?? lines.slice(0, 6);
  for (const line of headerLines) {
    if (
      !base.personal.firstName &&
      !line.includes("@") &&
      !/https?:\/\//i.test(line) &&
      !/\d{5,}/.test(line) &&
      /^[A-Za-z][A-Za-z.'-]{1,25}(\s+[A-Za-z][A-Za-z.'-]{1,25}){1,2}$/.test(line)
    ) {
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

    if (
      base.personal.firstName &&
      !base.personal.professionalTitle &&
      !line.includes("@") &&
      !/https?:\/\//i.test(line) &&
      /\b(engineer|developer|sdet|qa|tester|designer|analyst|intern|architect|manager)\b/i.test(line)
    ) {
      base.personal.professionalTitle = line.slice(0, 100);
      continue;
    }

    if (
      !base.personal.location &&
      /\b([A-Za-z\s]+,\s*(India|USA|United States|UK|Canada|Remote|[A-Z]{2}))\b/i.test(line)
    ) {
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

  // PIN / postal code extraction from header
  const pinMatch = headerLines.join(" ").match(/\b(\d{6}|\d{5}(?:-\d{4})?)\b/);
  if (pinMatch && base.address) {
    base.address.pinCode = pinMatch[1];
  }

  // 3. Summary / Bio
  if (sections.summary?.length) {
    const bio = sections.summary.join(" ").slice(0, 600);
    base.personal.bio = bio;
    if (base.hrQuestions) {
      base.hrQuestions.professionalSummary = bio;
    }
  }

  // 4. Skills (flat + categorized)
  const matchedSkills: string[] = [];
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

  // 5. Education + Education Summary (CGPA / Percentage / Projects / Certifications)
  const eduLines = sections.education?.length ? sections.education : lines;
  const eduEntries: Education[] = [];
  const degreeRegex = /\b(B\.?Tech|M\.?Tech|B\.?E\.?|B\.?Sc|M\.?Sc|BCA|MCA|MBA|B\.?A\.?|Ph\.?D|Bachelor|Master)\b/i;

  for (let i = 0; i < eduLines.length; i++) {
    const line = eduLines[i].slice(0, 240);
    const degMatch = line.match(degreeRegex);
    if (!degMatch) continue;
    const context = `${line} ${(eduLines[i + 1] ?? "").slice(0, 240)}`;
    const yearMatch = context.match(/\b(20\d{2}|19\d{2})\b/g);
    const instMatch =
      context.match(
        /\b([A-Z][A-Za-z0-9 &.-]{0,60}?(?:University|Institute|College|School|Academy)(?:[A-Za-z0-9 &.-]{0,40}))/
      ) ??
      context.match(/\b(?:at|from)\s+([A-Z][A-Za-z0-9 &.-]{2,60}?)(?=\s*\(|\s*,|\s+\d{4}|$)/);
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
      percentage: pctMatch?.[1] ?? "",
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

  // 6. Experience & Professional Summary
  const expLines = sections.experience ?? [];
  const expEntries: Experience[] = [];
  for (let i = 0; i < expLines.length; i++) {
    const line = expLines[i];
    const dashMatch = line.match(
      /^(.{3,60}?)\s+(?:[-–|@]|\bat\b)\s+(.{2,60}?)(?:\s*\(([^)]+)\))?$/i
    );
    if (dashMatch && !/^[-•*]/.test(line)) {
      const desc =
        expLines[i + 1] && /^[a-zA-Z•*-]/.test(expLines[i + 1])
          ? expLines[i + 1].replace(/^[•*-]\s*/, "")
          : "";
      expEntries.push({
        id: `exp-${expEntries.length + 1}`,
        role: dashMatch[1].trim(),
        company: dashMatch[2].trim(),
        startDate: "",
        endDate: "",
        current: /present|current/i.test(line),
        description: desc,
        skills: [],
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

  base.updatedAt = new Date().toISOString();
  return base;
}

export interface MergeProfileResult {
  profile: CandidateProfile;
  updatedFields: string[];
  skippedFields: string[];
}

function mergeObjectFields(
  target: Record<string, unknown>,
  incoming: Record<string, unknown>,
  prefix: string,
  overwriteExisting: boolean,
  updatedFields: string[],
  skippedFields: string[]
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...target };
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
      const merged = Array.from(new Set([...currArr, ...nextVal]));
      if (merged.length > currArr.length) {
        result[key] = merged;
        updatedFields.push(`${prefix}.${key}`);
      }
    }
  }
  return result;
}

/**
 * Safely merges a resume-parsed profile into an existing CandidateProfile.
 * Never overwrites manually entered fields unless `overwriteExisting` is true.
 */
export function mergeParsedProfile(
  existing: CandidateProfile,
  parsed: CandidateProfile,
  overwriteExisting = false
): MergeProfileResult {
  const updatedFields: string[] = [];
  const skippedFields: string[] = [];

  const personal = mergeObjectFields(
    existing.personal as unknown as Record<string, unknown>,
    parsed.personal as unknown as Record<string, unknown>,
    "personal",
    overwriteExisting,
    updatedFields,
    skippedFields
  ) as unknown as CandidateProfile["personal"];

  const social = mergeObjectFields(
    existing.social as unknown as Record<string, unknown>,
    parsed.social as unknown as Record<string, unknown>,
    "social",
    overwriteExisting,
    updatedFields,
    skippedFields
  ) as unknown as CandidateProfile["social"];

  const skills = Array.from(new Set([...(existing.skills ?? []), ...(parsed.skills ?? [])]));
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

  const mergeOptionalSection = <K extends keyof CandidateProfile>(
    key: K
  ): CandidateProfile[K] => {
    const curr = (existing[key] ?? {}) as Record<string, unknown>;
    const next = (parsed[key] ?? {}) as Record<string, unknown>;
    return mergeObjectFields(
      curr,
      next,
      String(key),
      overwriteExisting,
      updatedFields,
      skippedFields
    ) as unknown as CandidateProfile[K];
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
      updatedAt: new Date().toISOString(),
    },
    updatedFields,
    skippedFields,
  };
}

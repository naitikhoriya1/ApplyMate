/**
 * ApplyMate — Job Application Form Detection Engine (v2)
 *
 * Modular TypeScript field detection system:
 *  1. extractFieldMetadata()  – extracts & normalizes name, id, placeholder,
 *                               label, ARIA label, input type, autocomplete,
 *                               and parent form/fieldset context.
 *  2. DETECTION_RULES[]       – keyword & regex rules with per-signal weights.
 *  3. scoreRule()             – weighted multi-signal scoring + confidence [0..1].
 *  4. classifyFormField()     – classifies a single control, flags ambiguity,
 *                               and filters unsupported / sensitive fields.
 *  5. classifyAllFields()     – scans a document/subtree with deduplication.
 *  6. observeDynamicForms()   – MutationObserver for SPA / dynamically rendered inputs.
 */

import type {
  SemanticFieldType,
  ClassifiedFieldInfo,
  FieldMetadata,
} from "../src/types.ts";

// ─────────────────────────────────────────────────────────────────────────────
// 1. Normalization & Metadata Extraction
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalizes a label, placeholder, name, or id string:
 *  - Splits camelCase / PascalCase ("firstName" -> "first name")
 *  - Lowercases
 *  - Replaces underscores, hyphens, slashes, and dots with spaces
 *  - Collapses extra whitespace
 */
export function normalizeFieldText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[_\-/\\.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Safely reads an attribute or DOM property from an element (works in both
 * browser DOM and lightweight Node test mocks).
 */
function readAttr(el: HTMLElement, attr: string, propName?: string): string {
  const fromAttr = typeof el.getAttribute === "function" ? el.getAttribute(attr) : null;
  if (fromAttr && fromAttr.trim()) return fromAttr;
  const key = propName ?? attr;
  const fromProp = (el as unknown as Record<string, unknown>)[key];
  return typeof fromProp === "string" ? fromProp : "";
}

/**
 * Resolves the visible label text associated with an element.
 * Checks (in order): aria-labelledby -> aria-label -> <label for="id"> ->
 * wrapping <label> -> preceding sibling label/header.
 */
function resolveLabelText(el: HTMLElement): string {
  const labelledBy = readAttr(el, "aria-labelledby");
  if (labelledBy && typeof document !== "undefined") {
    const text = labelledBy
      .trim()
      .split(/\s+/)
      .map((id) => document.getElementById?.(id)?.textContent ?? "")
      .join(" ")
      .trim();
    if (text) return text;
  }

  const ariaLabel = readAttr(el, "aria-label");
  if (ariaLabel.trim()) return ariaLabel.trim();

  const id = readAttr(el, "id");
  if (id && typeof document !== "undefined" && typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    try {
      const associated = document.querySelector?.<HTMLLabelElement>(`label[for="${CSS.escape(id)}"]`);
      if (associated?.textContent?.trim()) return associated.textContent.trim();
    } catch {
      // Ignore selector errors on malformed IDs
    }
  }

  if (typeof el.closest === "function") {
    const wrapping = el.closest("label");
    if (wrapping) {
      if (typeof wrapping.cloneNode === "function") {
        const clone = wrapping.cloneNode(true) as HTMLElement;
        clone.querySelectorAll?.("input,select,textarea").forEach((n) => n.parentNode?.removeChild(n));
        const text = clone.textContent?.trim() ?? "";
        if (text) return text;
      } else if (wrapping.textContent?.trim()) {
        return wrapping.textContent.trim();
      }
    }
  }

  const prev = (el as { previousElementSibling?: { tagName?: string; textContent?: string | null } | null })
    .previousElementSibling;
  if (
    prev &&
    prev.tagName &&
    /^(LABEL|LEGEND|P|SPAN|DIV|H[1-6]|LI)$/.test(prev.tagName) &&
    (prev.textContent?.trim() ?? "").length < 120
  ) {
    return prev.textContent?.trim() ?? "";
  }

  return "";
}

/**
 * Collects parent form, fieldset legend, and nearby container context text.
 */
function resolveContextText(el: HTMLElement): string {
  const parts: string[] = [];

  const parent = (el as { parentElement?: HTMLElement | null }).parentElement;
  if (parent) {
    if (typeof parent.cloneNode === "function") {
      const clone = parent.cloneNode(true) as HTMLElement;
      clone.querySelectorAll?.("input,select,textarea,script,style").forEach((n) =>
        n.parentNode?.removeChild(n)
      );
      const text = clone.textContent?.replace(/\s+/g, " ").trim() ?? "";
      if (text) parts.push(text.slice(0, 300));
    } else if (parent.textContent?.trim()) {
      parts.push(parent.textContent.trim().slice(0, 300));
    }
  }

  if (typeof el.closest === "function") {
    const fieldset = el.closest("fieldset");
    const legend = fieldset?.querySelector?.("legend");
    if (legend?.textContent?.trim()) {
      parts.push(legend.textContent.trim());
    }

    const form = el.closest("form");
    if (form) {
      const formHints = [
        form.getAttribute?.("aria-label") ?? "",
        form.getAttribute?.("name") ?? "",
        form.id ?? "",
      ]
        .filter(Boolean)
        .join(" ");
      if (formHints) parts.push(formHints);
    }
  }

  return normalizeFieldText(parts.join(" "));
}

/**
 * Extracts and normalizes all detection metadata from a form control.
 */
export function extractFieldMetadata(el: HTMLElement): FieldMetadata {
  const labelText = normalizeFieldText(resolveLabelText(el));
  const placeholderText = normalizeFieldText(readAttr(el, "placeholder"));
  const nameAttr = normalizeFieldText(readAttr(el, "name"));
  const idAttr = normalizeFieldText(readAttr(el, "id"));
  // Keep autocomplete token intact (e.g., "given-name", "address-level2")
  const autocompleteToken = readAttr(el, "autocomplete").toLowerCase().trim();
  const rawType = readAttr(el, "type") || "text";
  const inputType = rawType.toLowerCase().trim();
  const contextText = resolveContextText(el);

  const combined = [
    labelText,
    placeholderText,
    nameAttr,
    idAttr,
    autocompleteToken.replace(/-/g, " "),
    contextText,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    element: el,
    labelText,
    placeholderText,
    nameAttr,
    idAttr,
    autocompleteToken,
    inputType,
    contextText,
    combined,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Detection Rules & Weights
// ─────────────────────────────────────────────────────────────────────────────

export interface ClassifyFieldOptions {
  allowRadioCheckbox?: boolean;
  allowPersonalDemographics?: boolean;
}

interface SignalWeights {
  inputType?: number;
  autocomplete?: number;
  label?: number;
  placeholder?: number;
  name?: number;
  id?: number;
  context?: number;
}

interface DetectionRule {
  type: SemanticFieldType;
  displayLabel: string;
  priority: number;
  patterns: Partial<Record<keyof SignalWeights, RegExp>>;
  weights: SignalWeights;
  blocklist?: RegExp;
  fuzzyAliases?: string[];
  requiresPersonalDemographics?: boolean;
}

const DETECTION_RULES: DetectionRule[] = [
  // ── 1. Email ────────────────────────────────────────────────────────────
  {
    type: "email",
    displayLabel: "Email Address",
    priority: 10,
    patterns: {
      inputType: /^email$/,
      autocomplete: /^email$/,
      label: /\b(e[\s-]?mail(\s*address)?|work\s*e[\s-]?mail|your\s*e[\s-]?mail)\b/i,
      placeholder: /\b(e[\s-]?mail(\s*address)?|work\s*e[\s-]?mail|your\s*e[\s-]?mail)\b/i,
      name: /\b(e\s*mail|email\s*address|candidate\s*email)\b/i,
      id: /\b(e\s*mail|email\s*address)\b/i,
    },
    weights: {
      inputType: 0.99,
      autocomplete: 0.97,
      label: 0.94,
      placeholder: 0.92,
      name: 0.86,
      id: 0.80,
    },
  },

  // ── 2. Phone / Mobile Number ────────────────────────────────────────────
  {
    type: "phone",
    displayLabel: "Phone / Mobile Number",
    priority: 10,
    patterns: {
      inputType: /^tel$/,
      autocomplete: /^(tel|tel-national|mobile)$/,
      label: /\b(mobile(\s*number|\s*no)?|phone(\s*number|\s*no)?|contact(\s*number|\s*no)?|telephone|cell(\s*phone)?|whatsapp(\s*number|\s*no)?)\b/i,
      placeholder: /\b(mobile(\s*number|\s*no)?|phone(\s*number|\s*no)?|contact(\s*number|\s*no)?|cell(\s*phone)?|telephone|whatsapp(\s*number|\s*no)?)\b/i,
      name: /\b(mobile(\s*number|\s*no)?|phone(\s*number|\s*no)?|tel|contact\s*no|cellphone)\b/i,
      id: /\b(mobile(\s*number|\s*no)?|phone(\s*number|\s*no)?|tel)\b/i,
    },
    weights: {
      inputType: 0.99,
      autocomplete: 0.97,
      label: 0.94,
      placeholder: 0.92,
      name: 0.86,
      id: 0.80,
    },
  },

  // ── 3. CV / Resume Link (before LinkedIn so "Link to CV (Drive, LinkedIn)" maps here)
  {
    type: "resumeLink",
    displayLabel: "CV / Resume Link",
    priority: 10,
    patterns: {
      label: /\b(cv\s*(link|url)|resume\s*(link|url)|link\s*to\s*(your\s*)?(cv|resume))\b/i,
      placeholder: /\b(link\s*to\s*(your\s*)?(cv|resume)|cv\s*(link|url)|resume\s*(link|url)|drive\s*link|google\s*drive|resume\s*cv|upload\s*(cv|resume)\s*(link|url)?|paste\s*(cv|resume)|(your\s*)?cv)\b/i,
      name: /\b(cv\s*(link|url)|resume\s*(link|url))\b/i,
      id: /\b(cv\s*(link|url)|resume\s*(link|url))\b/i,
    },
    weights: {
      label: 0.95,
      placeholder: 0.95,
      name: 0.88,
      id: 0.82,
    },
    blocklist: /\b(upload\s*file|choose\s*file|browse)\b/i,
  },

  // ── 4. LinkedIn URL ─────────────────────────────────────────────────────
  {
    type: "linkedin",
    displayLabel: "LinkedIn Profile URL",
    priority: 9,
    patterns: {
      label: /\blinked\s*in(\s*(url|profile|link))?\b/i,
      placeholder: /\blinked\s*in(\s*com)?(\s*(url|profile|link))?\b/i,
      name: /\blinked\s*in(\s*(url|profile|link))?\b/i,
      id: /\blinked\s*in(\s*(url|profile|link))?\b/i,
      context: /\blinked\s*in\s*(url|profile|link)\b/i,
    },
    weights: {
      label: 0.95,
      placeholder: 0.94,
      name: 0.90,
      id: 0.84,
      context: 0.60,
    },
    blocklist: /\b(cv|resume|git\s*hub|portfolio)\b/i,
  },

  // ── 5. GitHub URL ───────────────────────────────────────────────────────
  {
    type: "github",
    displayLabel: "GitHub Profile URL",
    priority: 9,
    patterns: {
      label: /\bgit\s*hub(\s*(url|profile|link))?\b/i,
      placeholder: /\bgit\s*hub(\s*com)?(\s*(url|profile|link))?\b/i,
      name: /\bgit\s*hub(\s*(url|profile|link))?\b/i,
      id: /\bgit\s*hub(\s*(url|profile|link))?\b/i,
      context: /\bgit\s*hub\s*(url|profile|link)\b/i,
    },
    weights: {
      label: 0.95,
      placeholder: 0.94,
      name: 0.90,
      id: 0.84,
      context: 0.60,
    },
    blocklist: /\b(cv|resume|linked\s*in|portfolio)\b/i,
  },

  // ── 6. Portfolio URL ────────────────────────────────────────────────────
  {
    type: "portfolio",
    displayLabel: "Portfolio / Website",
    priority: 8,
    patterns: {
      label: /\b(portfolio(\s*(url|link|site|website))?|personal\s*(site|website|url)|website\s*(url|link))\b/i,
      placeholder: /\b(portfolio(\s*(url|link|site|website))?|personal\s*(site|website|url)|your\s*website|website\s*(url|link)|blog\s*(url|link))\b/i,
      name: /\b(portfolio(\s*(url|link|site))?|personal\s*site|website\s*url)\b/i,
      id: /\b(portfolio|personal\s*site|website\s*url)\b/i,
    },
    weights: {
      label: 0.93,
      placeholder: 0.92,
      name: 0.86,
      id: 0.80,
    },
    blocklist: /\blinked\s*in\b/i,
  },

  // ── 7. First Name ───────────────────────────────────────────────────────
  {
    type: "firstName",
    displayLabel: "First Name",
    priority: 9,
    patterns: {
      autocomplete: /^given-name$/,
      label: /\b(first\s*name|given\s*name|forename|f\s*name)\b/i,
      placeholder: /\b(first\s*name|given\s*name|forename|f\s*name)\b/i,
      name: /\b(first\s*name|given\s*name|fname|forename)\b/i,
      id: /\b(first\s*name|given\s*name|fname|forename)\b/i,
    },
    weights: {
      autocomplete: 0.97,
      label: 0.95,
      placeholder: 0.94,
      name: 0.90,
      id: 0.85,
    },
  },

  // ── 8. Last Name ────────────────────────────────────────────────────────
  {
    type: "lastName",
    displayLabel: "Last Name",
    priority: 9,
    patterns: {
      autocomplete: /^family-name$/,
      label: /\b(last\s*name|family\s*name|surname|l\s*name)\b/i,
      placeholder: /\b(last\s*name|family\s*name|surname|l\s*name)\b/i,
      name: /\b(last\s*name|family\s*name|surname|lname)\b/i,
      id: /\b(last\s*name|family\s*name|surname|lname)\b/i,
    },
    weights: {
      autocomplete: 0.97,
      label: 0.95,
      placeholder: 0.94,
      name: 0.90,
      id: 0.85,
    },
  },

  // ── 9. Full Name ────────────────────────────────────────────────────────
  {
    type: "fullName",
    displayLabel: "Full Name",
    priority: 8,
    patterns: {
      autocomplete: /^name$/,
      label: /\b(full\s*name|your\s*name|candidate\s*name|applicant\s*name|complete\s*name|legal\s*name)\b/i,
      placeholder: /\b(full\s*name|your\s*name|candidate\s*name|applicant\s*name|complete\s*name|legal\s*name)\b/i,
      name: /^(full\s*name|fullname|candidate\s*name|applicant\s*name|your\s*name)$/i,
      id: /^(full\s*name|fullname|candidate\s*name|applicant\s*name)$/i,
    },
    weights: {
      autocomplete: 0.96,
      label: 0.94,
      placeholder: 0.93,
      name: 0.88,
      id: 0.84,
    },
    blocklist:
      /\b(first|middle|last|given|family|sur|company|employer|org|organization|school|university|college|user|nick|project|file|city|country|state|street|bank|card|account|mother|father|spouse|emergency|reference)\s*name\b|\busername\b/i,
  },

  // ── 10. Current Location ────────────────────────────────────────────────
  {
    type: "location",
    displayLabel: "Current Location",
    priority: 8,
    patterns: {
      autocomplete: /^(street-address|address-line1)$/,
      label: /\b(current\s*location|your\s*location|location|home\s*address)\b/i,
      placeholder: /\b(current\s*location|your\s*location|location)\b/i,
      name: /\b(current\s*location|location)\b/i,
      id: /\b(current\s*location|location)\b/i,
    },
    weights: {
      autocomplete: 0.88,
      label: 0.90,
      placeholder: 0.88,
      name: 0.84,
      id: 0.78,
    },
    blocklist: /\b(city|state|country|zip|pin|postal|preferred|address|permanent|street|house)\b/i,
  },

  // ── 11. City ────────────────────────────────────────────────────────────
  {
    type: "city",
    displayLabel: "City",
    priority: 8,
    patterns: {
      autocomplete: /^address-level2$/,
      label: /\b(current\s*city|city|town|metro\s*area)\b/i,
      placeholder: /\b(current\s*city|city|town|metro\s*area)\b/i,
      name: /\b(current\s*city|city|town)\b/i,
      id: /\b(current\s*city|city|town)\b/i,
    },
    weights: {
      autocomplete: 0.95,
      label: 0.93,
      placeholder: 0.92,
      name: 0.86,
      id: 0.80,
    },
  },

  // ── 12. State / Province ────────────────────────────────────────────────
  {
    type: "state",
    displayLabel: "State / Province",
    priority: 7,
    patterns: {
      autocomplete: /^address-level1$/,
      label: /\b(state|province|region)\b/i,
      placeholder: /\b(state|province|region)\b/i,
      name: /\b(state|province|region)\b/i,
      id: /\b(state|province)\b/i,
    },
    weights: {
      autocomplete: 0.94,
      label: 0.88,
      placeholder: 0.86,
      name: 0.82,
      id: 0.76,
    },
  },

  // ── 13. Country ─────────────────────────────────────────────────────────
  {
    type: "country",
    displayLabel: "Country",
    priority: 7,
    patterns: {
      autocomplete: /^country(-name)?$/,
      label: /\b(country|nation)\b/i,
      placeholder: /\b(country)\b/i,
      name: /\b(country)\b/i,
      id: /\b(country)\b/i,
    },
    weights: {
      autocomplete: 0.95,
      label: 0.91,
      placeholder: 0.90,
      name: 0.85,
      id: 0.80,
    },
    blocklist: /\b(country\s*code|nationality)\b/i,
  },

  // ── 14. Postal / Pin Code ───────────────────────────────────────────────
  {
    type: "postalCode",
    displayLabel: "Postal / Pin Code",
    priority: 8,
    patterns: {
      autocomplete: /^postal-code$/,
      label: /\b(pin\s*code|pincode|postal\s*code|zip(\s*code)?)\b/i,
      placeholder: /\b(pin\s*code|pincode|postal\s*code|zip(\s*code)?)\b/i,
      name: /\b(pin\s*code|pincode|postal\s*code|zip\s*code|zip)\b/i,
      id: /\b(pin\s*code|postal\s*code|zip\s*code|zip)\b/i,
    },
    weights: {
      autocomplete: 0.96,
      label: 0.92,
      placeholder: 0.91,
      name: 0.86,
      id: 0.80,
    },
  },

  // ── 15. Previous Company (before Current Company so "previous" is never caught by "company")
  {
    type: "previousCompany",
    displayLabel: "Previous Company",
    priority: 9,
    patterns: {
      label: /\b(previous|last|former|past)\s*(company|employer|organization|org)\b/i,
      placeholder: /\b(previous|last|former|past)\s*(company|employer|organization|org)\b/i,
      name: /\b(prev|previous|last|former|past)\s*(company|employer|org)\b/i,
      id: /\b(prev|previous|last|former)\s*(company|employer)\b/i,
    },
    weights: {
      label: 0.95,
      placeholder: 0.94,
      name: 0.88,
      id: 0.82,
    },
  },

  // ── 16. Current Company ─────────────────────────────────────────────────
  {
    type: "currentCompany",
    displayLabel: "Current Company",
    priority: 8,
    patterns: {
      autocomplete: /^organization$/,
      label: /\b(current\s*(company|employer|organization|org)|company(\s*name)?|employer(\s*name)?)\b/i,
      placeholder: /\b(current\s*(company|employer|organization|org)|company\s*name|employer\s*name)\b/i,
      name: /\b(current\s*(company|employer|org)|company(\s*name)?|employer)\b/i,
      id: /\b(current\s*(company|employer)|company\s*name|employer)\b/i,
    },
    weights: {
      autocomplete: 0.72,
      label: 0.92,
      placeholder: 0.91,
      name: 0.85,
      id: 0.80,
    },
    blocklist: /\b(previous|last|former|past|school|university|college)\b/i,
  },

  // ── 17. Current Job Title ───────────────────────────────────────────────
  {
    type: "currentTitle",
    displayLabel: "Current Job Title",
    priority: 7,
    patterns: {
      autocomplete: /^organization-title$/,
      label: /\b(current\s*(role|title|position|job\s*title)|designation|job\s*title|headline|position(\s*applied(\s*for)?)?)\b/i,
      placeholder: /\b(current\s*(role|title|position|job\s*title)|designation|job\s*title|headline|position(\s*applied(\s*for)?)?)\b/i,
      name: /\b(current\s*(role|title|position)|designation|job\s*title|headline)\b/i,
      id: /\b(current\s*(role|title)|designation|job\s*title)\b/i,
    },
    weights: {
      autocomplete: 0.95,
      label: 0.91,
      placeholder: 0.90,
      name: 0.85,
      id: 0.78,
    },
    blocklist: /\b(previous|last|former|past)\b/i,
  },

  // ── 18. Work Experience ─────────────────────────────────────────────────
  {
    type: "experience",
    displayLabel: "Work Experience",
    priority: 9,
    patterns: {
      label: /\b(work\s*experience|years\s*of\s*(work\s*)?experience|total\s*(work\s*)?experience|overall\s*experience|professional\s*experience|experience(\s*level)?)\b/i,
      placeholder: /\b(work\s*experience|years\s*of\s*(work\s*)?experience|total\s*(work\s*)?experience|overall\s*experience|professional\s*experience|experience(\s*level)?)\b/i,
      name: /\b(work\s*exp(erience)?|years\s*of\s*exp(erience)?|total\s*exp(erience)?|overall\s*exp(erience)?|experience)\b/i,
      id: /\b(work\s*exp(erience)?|years\s*of\s*exp(erience)?|experience)\b/i,
      context: /\b(years\s*of\s*experience)\b/i,
    },
    weights: {
      label: 0.93,
      placeholder: 0.92,
      name: 0.86,
      id: 0.80,
      context: 0.60,
    },
    blocklist: /\b(experience\s*in\s*years|exp\s*years|experience\s*years|years\s*exp|months|manual|automation|api|selenium|playwright|cypress|sql|relevant|internship|project|problem)\b/i,
    fuzzyAliases: ["total work experience", "years of experience", "professional experience", "overall experience"],
  },

  // ── 19. Bio / Summary ───────────────────────────────────────────────────
  {
    type: "bio",
    displayLabel: "Bio / About Yourself",
    priority: 8,
    patterns: {
      label: /\b(bio|about\s*(you(rself)?|me)|candidate\s*statement|self\s*introduction)\b/i,
      placeholder: /\b(tell\s*us\s*(a\s*little\s*)?about\s*yourself|about\s*you(rself)?|bio|candidate\s*note|statement|your\s*story)\b/i,
      name: /\b(bio|about\s*me|candidate\s*note|self\s*intro)\b/i,
      id: /\b(bio|about)\b/i,
    },
    weights: {
      label: 0.91,
      placeholder: 0.93,
      name: 0.85,
      id: 0.78,
    },
  },

  // ── 20. Skills ──────────────────────────────────────────────────────────
  {
    type: "skills",
    displayLabel: "Skills / Technologies",
    priority: 8,
    patterns: {
      label: /\b(technical\s*skills|key\s*skills|skills|technologies|competencies)\b/i,
      placeholder: /\b(technical\s*skills|key\s*skills|skills|technologies|tools|competencies|expertise)\b/i,
      name: /\b(tech\s*skills|key\s*skills|skills|competencies)\b/i,
      id: /\b(tech\s*skills|skills|competencies)\b/i,
    },
    weights: {
      label: 0.92,
      placeholder: 0.91,
      name: 0.86,
      id: 0.80,
    },
  },

  // ── 21. Degree / Qualification ──────────────────────────────────────────
  {
    type: "educationDegree",
    displayLabel: "Degree / Qualification",
    priority: 7,
    patterns: {
      label: /\b(degree|highest\s*(qualification|education)|qualification|major|field\s*of\s*study)\b/i,
      placeholder: /\b(degree(\s*earned)?|highest\s*(education|qualification)|education\s*level|major|field\s*of\s*study|qualification)\b/i,
      name: /\b(degree|qualification|major|education\s*level|highest\s*qualification)\b/i,
      id: /\b(degree|qualification|major)\b/i,
    },
    weights: {
      label: 0.91,
      placeholder: 0.90,
      name: 0.85,
      id: 0.78,
    },
    blocklist: /\b(university|college|school|institution)\b/i,
  },

  // ── 22. University / College ────────────────────────────────────────────
  {
    type: "educationSchool",
    displayLabel: "University / College",
    priority: 7,
    patterns: {
      autocomplete: /^organization$/,
      label: /\b(university|college|school|institution|alma\s*mater)\b/i,
      placeholder: /\b(university|college|school|institution|alma\s*mater)\b/i,
      name: /\b(university|college|school|institution|alma\s*mater)\b/i,
      id: /\b(university|college|school|institution)\b/i,
    },
    weights: {
      autocomplete: 0.68,
      label: 0.92,
      placeholder: 0.91,
      name: 0.86,
      id: 0.80,
    },
    blocklist: /\b(company|employer)\b/i,
  },

  // ── 23. Graduation Year ─────────────────────────────────────────────────
  {
    type: "educationGradYear",
    displayLabel: "Graduation Year",
    priority: 7,
    patterns: {
      label: /\b(graduation\s*(year|date)|pass(ing|out)\s*(year|date)|year\s*of\s*(graduation|passing)|grad\s*year)\b/i,
      placeholder: /\b(graduation\s*(year|date)|pass(ing|out)\s*(year|date)|year\s*of\s*(graduation|passing)|grad\s*year)\b/i,
      name: /\b(grad(uation)?\s*year|passing\s*year|year\s*of\s*grad)\b/i,
      id: /\b(grad(uation)?\s*year|passing\s*year)\b/i,
    },
    weights: {
      label: 0.93,
      placeholder: 0.92,
      name: 0.86,
      id: 0.82,
    },
  },

  // ── 24. Work Authorization ──────────────────────────────────────────────
  {
    type: "workAuth",
    displayLabel: "Work Authorization",
    priority: 6,
    patterns: {
      label: /\b(work\s*auth(orization)?|visa\s*status|right\s*to\s*work|sponsorship)\b/i,
      placeholder: /\b(work\s*auth(orization)?|visa\s*status|right\s*to\s*work|work\s*permit|authorized\s*to\s*work)\b/i,
      name: /\b(work\s*auth(orization)?|visa\s*status|right\s*to\s*work)\b/i,
      id: /\b(work\s*auth|visa\s*status)\b/i,
    },
    weights: {
      label: 0.90,
      placeholder: 0.89,
      name: 0.85,
      id: 0.78,
    },
  },

  // ── 25. Notice Period ───────────────────────────────────────────────────
  {
    type: "noticePeriod",
    displayLabel: "Notice Period",
    priority: 7,
    patterns: {
      label: /\b(notice\s*period|joining\s*(date|time)|availability|join\s*date)\b/i,
      placeholder: /\b(notice\s*period|joining\s*(date|time)|availability|when\s*(can\s*you\s*join|are\s*you\s*available))\b/i,
      name: /\b(notice\s*period|joining\s*date|availability)\b/i,
      id: /\b(notice\s*period|joining\s*date)\b/i,
    },
    weights: {
      label: 0.93,
      placeholder: 0.92,
      name: 0.86,
      id: 0.80,
    },
    blocklist: /\b(notice\s*period\s*(in\s*)?days|notice\s*days|serving\s*notice|expected\s*joining\s*date|last\s*working)\b/i,
  },

  // ── 26. Expected Salary / CTC ───────────────────────────────────────────
  {
    type: "expectedSalary",
    displayLabel: "Expected Salary / CTC",
    priority: 8,
    patterns: {
      label: /\b(expected\s*(salary|ctc|annual\s*ctc|compensation|package)|desired\s*(salary|ctc|compensation)|salary\s*expectations?|compensation\s*expectations?)\b/i,
      placeholder: /\b(expected\s*(salary|ctc|annual\s*ctc|compensation|pay|package)|desired\s*(salary|ctc|pay|compensation)|salary\s*expectations?|expected\s*package)\b/i,
      name: /\b(expected\s*(salary|ctc|annual\s*ctc)|desired\s*(salary|ctc)|salary\s*expectation)\b/i,
      id: /\b(expected\s*(salary|ctc)|desired\s*salary)\b/i,
    },
    weights: {
      label: 0.92,
      placeholder: 0.91,
      name: 0.87,
      id: 0.81,
    },
    blocklist: /\b(current|monthly|currency|negotiable)\b/i,
    fuzzyAliases: [
      "expected ctc",
      "desired salary",
      "salary expectation",
      "expected compensation",
      "expected package",
      "expected annual ctc",
    ],
  },

  // ── 27. Extended Personal & Address Rules ───────────────────────────────
  {
    type: "middleName",
    displayLabel: "Middle Name",
    priority: 9,
    patterns: {
      autocomplete: /^additional-name$/,
      label: /\b(middle\s*name|m\s*name)\b/i,
      placeholder: /\b(middle\s*name)\b/i,
      name: /\b(middle\s*name|mname)\b/i,
      id: /\b(middle\s*name|mname)\b/i,
    },
    weights: { autocomplete: 0.96, label: 0.94, placeholder: 0.93, name: 0.89, id: 0.84 },
  },
  {
    type: "countryCode",
    displayLabel: "Country Code",
    priority: 9,
    patterns: {
      autocomplete: /^tel-country-code$/,
      label: /\b(country\s*code|dial\s*code|isd\s*code|phone\s*code)\b/i,
      placeholder: /\b(country\s*code|dial\s*code|\+\d{1,3})\b/i,
      name: /\b(country\s*code|dial\s*code|isd)\b/i,
      id: /\b(country\s*code|dial\s*code)\b/i,
    },
    weights: { autocomplete: 0.95, label: 0.92, placeholder: 0.90, name: 0.86, id: 0.80 },
  },
  {
    type: "dateOfBirth",
    displayLabel: "Date of Birth",
    priority: 9,
    requiresPersonalDemographics: true,
    patterns: {
      autocomplete: /^bday$/,
      label: /\b(date\s*of\s*birth|birth\s*date|dob)\b/i,
      placeholder: /\b(date\s*of\s*birth|birth\s*date|dob)\b/i,
      name: /\b(date\s*of\s*birth|birth\s*date|dob)\b/i,
      id: /\b(date\s*of\s*birth|birth\s*date|dob)\b/i,
    },
    weights: { autocomplete: 0.96, label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 },
  },
  {
    type: "gender",
    displayLabel: "Gender",
    priority: 9,
    requiresPersonalDemographics: true,
    patterns: {
      autocomplete: /^sex$/,
      label: /\b(gender|sex)\b/i,
      placeholder: /\b(gender)\b/i,
      name: /\b(gender)\b/i,
      id: /\b(gender)\b/i,
    },
    weights: { autocomplete: 0.94, label: 0.93, placeholder: 0.91, name: 0.88, id: 0.84 },
  },
  {
    type: "nationality",
    displayLabel: "Nationality",
    priority: 9,
    requiresPersonalDemographics: true,
    patterns: {
      label: /\b(nationality|citizenship)\b/i,
      placeholder: /\b(nationality|citizenship)\b/i,
      name: /\b(nationality|citizenship)\b/i,
      id: /\b(nationality|citizenship)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 },
  },
  {
    type: "maritalStatus",
    displayLabel: "Marital Status",
    priority: 9,
    requiresPersonalDemographics: true,
    patterns: {
      label: /\b(marital\s*status)\b/i,
      placeholder: /\b(marital\s*status)\b/i,
      name: /\b(marital\s*status)\b/i,
      id: /\b(marital\s*status)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 },
  },
  {
    type: "currentAddress",
    displayLabel: "Current Address",
    priority: 9,
    patterns: {
      label: /\b(current\s*address|present\s*address|residential\s*address|mailing\s*address|street\s*address)\b/i,
      placeholder: /\b(current\s*address|present\s*address|residential\s*address)\b/i,
      name: /\b(current\s*address|present\s*address|street\s*address)\b/i,
      id: /\b(current\s*address|present\s*address)\b/i,
    },
    weights: { label: 0.93, placeholder: 0.92, name: 0.88, id: 0.82 },
    blocklist: /\b(permanent|same\s*as|email|ip)\b/i,
  },
  {
    type: "permanentAddress",
    displayLabel: "Permanent Address",
    priority: 9,
    patterns: {
      label: /\b(permanent\s*address|home\s*town\s*address)\b/i,
      placeholder: /\b(permanent\s*address)\b/i,
      name: /\b(permanent\s*address)\b/i,
      id: /\b(permanent\s*address)\b/i,
    },
    weights: { label: 0.93, placeholder: 0.92, name: 0.88, id: 0.82 },
    blocklist: /\bsame\s*as\b/i,
  },
  {
    type: "houseNumber",
    displayLabel: "House Number",
    priority: 8,
    patterns: {
      label: /\b(house\s*(no|number)|flat\s*(no|number)|apartment|door\s*no)\b/i,
      placeholder: /\b(house\s*(no|number)|flat\s*(no|number)|apt)\b/i,
      name: /\b(house\s*(no|number)|flat\s*no)\b/i,
      id: /\b(house\s*(no|number))\b/i,
    },
    weights: { label: 0.91, placeholder: 0.90, name: 0.85, id: 0.80 },
  },
  {
    type: "streetName",
    displayLabel: "Street Name",
    priority: 8,
    patterns: {
      label: /\b(street\s*name|street|locality|address\s*line\s*1)\b/i,
      placeholder: /\b(street\s*name|street|locality)\b/i,
      name: /\b(street\s*name|street|address\s*line\s*1)\b/i,
      id: /\b(street\s*name|street)\b/i,
    },
    weights: { label: 0.90, placeholder: 0.89, name: 0.84, id: 0.79 },
  },
  {
    type: "sameAsPermanent",
    displayLabel: "Same as Permanent Address",
    priority: 9,
    patterns: {
      label: /\b(same\s*as\s*permanent(\s*address)?|same\s*as\s*current(\s*address)?)\b/i,
      name: /\b(same\s*as\s*permanent)\b/i,
      id: /\b(same\s*as\s*permanent)\b/i,
    },
    weights: { label: 0.93, name: 0.88, id: 0.84 },
  },

  // ── 28. Extended Professional, Availability & Compensation Rules ─────────
  {
    type: "currentDesignation",
    displayLabel: "Current Designation",
    priority: 8,
    patterns: {
      label: /\b(current\s*designation|present\s*designation)\b/i,
      placeholder: /\b(current\s*designation)\b/i,
      name: /\b(current\s*designation|designation)\b/i,
      id: /\b(current\s*designation)\b/i,
    },
    weights: { label: 0.92, placeholder: 0.91, name: 0.86, id: 0.82 },
  },
  {
    type: "currentEmploymentStatus",
    displayLabel: "Current Employment Status",
    priority: 8,
    patterns: {
      label: /\b(current\s*employment\s*status|employment\s*status|currently\s*employed|working\s*status)\b/i,
      placeholder: /\b(employment\s*status|currently\s*employed)\b/i,
      name: /\b(employment\s*status)\b/i,
      id: /\b(employment\s*status)\b/i,
    },
    weights: { label: 0.92, placeholder: 0.90, name: 0.86, id: 0.82 },
  },
  {
    type: "relevantExperience",
    displayLabel: "Relevant Experience",
    priority: 10,
    patterns: {
      label: /\b(relevant(\s*work)?\s*experience|relevant\s*exp)\b/i,
      placeholder: /\b(relevant(\s*work)?\s*experience)\b/i,
      name: /\b(relevant\s*exp(erience)?)\b/i,
      id: /\b(relevant\s*exp(erience)?)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.93, name: 0.88, id: 0.84 },
  },
  {
    type: "experienceYears",
    displayLabel: "Experience (Years)",
    priority: 10,
    patterns: {
      label: /\b(experience\s*in\s*years|total\s*experience\s*\(?years\)?|overall\s*experience\s*years)\b/i,
      placeholder: /\b(experience\s*in\s*years)\b/i,
      name: /\b(exp\s*years|experience\s*years|years\s*exp)\b/i,
      id: /\b(exp\s*years|experience\s*years)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 },
  },
  {
    type: "experienceMonths",
    displayLabel: "Experience (Months)",
    priority: 10,
    patterns: {
      label: /\b(experience\s*in\s*months|additional\s*months|months\s*of\s*experience)\b/i,
      name: /\b(exp\s*months|experience\s*months)\b/i,
      id: /\b(exp\s*months|experience\s*months)\b/i,
    },
    weights: { label: 0.93, name: 0.88, id: 0.84 },
  },
  {
    type: "internshipExperience",
    displayLabel: "Internship Experience",
    priority: 9,
    patterns: {
      label: /\b(internship\s*experience|internships?)\b/i,
      placeholder: /\b(internship\s*experience)\b/i,
      name: /\b(internship\s*exp(erience)?)\b/i,
      id: /\b(internship\s*exp(erience)?)\b/i,
    },
    weights: { label: 0.92, placeholder: 0.90, name: 0.86, id: 0.82 },
  },
  {
    type: "previousJobTitle",
    displayLabel: "Previous Job Title",
    priority: 9,
    patterns: {
      label: /\b(previous|last|former|past)\s*(job\s*title|role|designation|position)\b/i,
      placeholder: /\b(previous|last|former)\s*(job\s*title|role|designation)\b/i,
      name: /\b(prev|previous|last)\s*(title|role|designation)\b/i,
      id: /\b(prev|previous)\s*(title|role)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.82 },
  },
  {
    type: "previousEmploymentDescription",
    displayLabel: "Previous Employment Description",
    priority: 9,
    patterns: {
      label: /\b(previous\s*employment\s*description|previous\s*role\s*(description|responsibilities))\b/i,
      name: /\b(prev\s*job\s*desc|previous\s*description)\b/i,
    },
    weights: { label: 0.92, name: 0.86 },
  },
  {
    type: "noticePeriodDays",
    displayLabel: "Notice Period (Days)",
    priority: 9,
    patterns: {
      label: /\b(notice\s*period\s*(in\s*)?days|days\s*notice)\b/i,
      placeholder: /\b(notice\s*period\s*(in\s*)?days)\b/i,
      name: /\b(notice\s*days|notice\s*period\s*days)\b/i,
      id: /\b(notice\s*days)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 },
  },
  {
    type: "servingNoticePeriod",
    displayLabel: "Serving Notice Period",
    priority: 9,
    patterns: {
      label: /\b(serving\s*notice(\s*period)?|currently\s*on\s*notice)\b/i,
      name: /\b(serving\s*notice)\b/i,
      id: /\b(serving\s*notice)\b/i,
    },
    weights: { label: 0.93, name: 0.88, id: 0.84 },
  },
  {
    type: "availableToJoin",
    displayLabel: "Available to Join",
    priority: 8,
    patterns: {
      label: /\b(available\s*to\s*join|how\s*soon\s*can\s*you\s*join)\b/i,
      name: /\b(available\s*to\s*join)\b/i,
    },
    weights: { label: 0.91, name: 0.86 },
  },
  {
    type: "immediateJoiner",
    displayLabel: "Immediate Joiner",
    priority: 9,
    patterns: {
      label: /\b(immediate\s*joiner|can\s*you\s*join\s*immediately|available\s*immediately)\b/i,
      name: /\b(immediate\s*joiner)\b/i,
      id: /\b(immediate\s*joiner)\b/i,
    },
    weights: { label: 0.93, name: 0.88, id: 0.84 },
  },
  {
    type: "expectedJoiningDate",
    displayLabel: "Expected Joining Date",
    priority: 9,
    patterns: {
      label: /\b(expected\s*joining\s*date|earliest\s*start\s*date|available\s*start\s*date)\b/i,
      name: /\b(expected\s*joining\s*date|start\s*date)\b/i,
      id: /\b(expected\s*joining\s*date)\b/i,
    },
    weights: { label: 0.93, name: 0.86, id: 0.84 },
  },
  {
    type: "lastWorkingDate",
    displayLabel: "Last Working Date",
    priority: 9,
    patterns: {
      label: /\b(last\s*working\s*(day|date)|lwd)\b/i,
      name: /\b(last\s*working\s*date|lwd)\b/i,
      id: /\b(last\s*working\s*date|lwd)\b/i,
    },
    weights: { label: 0.93, name: 0.88, id: 0.84 },
  },
  {
    type: "currentSalary",
    displayLabel: "Current Salary",
    priority: 9,
    patterns: {
      label: /\b(current\s*(salary|compensation|pay)|present\s*salary)\b/i,
      placeholder: /\b(current\s*(salary|compensation|pay))\b/i,
      name: /\b(current\s*salary|present\s*salary)\b/i,
      id: /\b(current\s*salary)\b/i,
    },
    weights: { label: 0.93, placeholder: 0.91, name: 0.88, id: 0.84 },
    blocklist: /\b(monthly|ctc)\b/i,
  },
  {
    type: "currentCtc",
    displayLabel: "Current CTC",
    priority: 9,
    patterns: {
      label: /\b(current\s*(annual\s*)?ctc|present\s*ctc|current\s*package)\b/i,
      placeholder: /\b(current\s*(annual\s*)?ctc|present\s*ctc)\b/i,
      name: /\b(current\s*(annual\s*)?ctc)\b/i,
      id: /\b(current\s*(annual\s*)?ctc)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 },
  },
  {
    type: "currentMonthlySalary",
    displayLabel: "Current Monthly Salary",
    priority: 10,
    patterns: {
      label: /\b(current\s*monthly\s*(salary|pay|ctc)|monthly\s*take\s*home)\b/i,
      name: /\b(current\s*monthly\s*salary)\b/i,
    },
    weights: { label: 0.94, name: 0.88 },
  },
  {
    type: "expectedMonthlySalary",
    displayLabel: "Expected Monthly Salary",
    priority: 10,
    patterns: {
      label: /\b(expected\s*monthly\s*(salary|pay)|desired\s*monthly\s*salary)\b/i,
      name: /\b(expected\s*monthly\s*salary)\b/i,
    },
    weights: { label: 0.94, name: 0.88 },
  },
  {
    type: "salaryCurrency",
    displayLabel: "Salary Currency",
    priority: 9,
    patterns: {
      label: /\b(salary\s*currency|currency)\b/i,
      name: /\b(salary\s*currency|currency)\b/i,
      id: /\b(salary\s*currency|currency)\b/i,
    },
    weights: { label: 0.92, name: 0.87, id: 0.82 },
  },
  {
    type: "salaryNegotiable",
    displayLabel: "Salary Negotiable",
    priority: 9,
    patterns: {
      label: /\b(salary\s*negotiable|is\s*salary\s*negotiable|open\s*to\s*negotiation)\b/i,
      name: /\b(salary\s*negotiable|negotiable)\b/i,
    },
    weights: { label: 0.92, name: 0.86 },
  },

  // ── 29. Extended Education & Technical Skill Rules ──────────────────────
  {
    type: "highestQualification",
    displayLabel: "Highest Qualification",
    priority: 8,
    patterns: {
      label: /\b(highest\s*qualification|highest\s*degree)\b/i,
      name: /\b(highest\s*qualification)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "educationLevel",
    displayLabel: "Education Level",
    priority: 8,
    patterns: {
      label: /\b(education\s*level|level\s*of\s*education)\b/i,
      name: /\b(education\s*level)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "fieldOfStudy",
    displayLabel: "Field of Study",
    priority: 8,
    patterns: {
      label: /\b(field\s*of\s*study|major|discipline|branch)\b/i,
      placeholder: /\b(field\s*of\s*study|major|branch)\b/i,
      name: /\b(field\s*of\s*study|major|branch)\b/i,
    },
    weights: { label: 0.92, placeholder: 0.91, name: 0.87 },
  },
  {
    type: "specialization",
    displayLabel: "Specialization",
    priority: 8,
    patterns: {
      label: /\b(specialization|specialisation|concentration|stream)\b/i,
      name: /\b(specialization|stream)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "collegeName",
    displayLabel: "College Name",
    priority: 8,
    patterns: {
      label: /\b(college\s*name|institute\s*name)\b/i,
      name: /\b(college\s*name)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "universityName",
    displayLabel: "University Name",
    priority: 8,
    patterns: {
      label: /\b(university\s*name)\b/i,
      name: /\b(university\s*name)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "educationStartYear",
    displayLabel: "Education Start Year",
    priority: 8,
    patterns: {
      label: /\b(education\s*start\s*year|enrollment\s*year|admission\s*year)\b/i,
      name: /\b(edu\s*start\s*year|education\s*start\s*year)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "cgpa",
    displayLabel: "CGPA / GPA",
    priority: 9,
    patterns: {
      label: /\b(cgpa|gpa|grade\s*point\s*average)\b/i,
      placeholder: /\b(cgpa|gpa)\b/i,
      name: /\b(cgpa|gpa)\b/i,
      id: /\b(cgpa|gpa)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.89, id: 0.85 },
  },
  {
    type: "percentage",
    displayLabel: "Percentage",
    priority: 9,
    patterns: {
      label: /\b(percentage|marks\s*%|aggregate\s*%)\b/i,
      name: /\b(percentage|marks\s*percentage)\b/i,
      id: /\b(percentage)\b/i,
    },
    weights: { label: 0.92, name: 0.88, id: 0.84 },
  },
  {
    type: "academicProjects",
    displayLabel: "Academic Projects",
    priority: 9,
    patterns: {
      label: /\b(academic\s*projects?|capstone\s*project)\b/i,
      name: /\b(academic\s*projects)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "certifications",
    displayLabel: "Certifications",
    priority: 9,
    patterns: {
      label: /\b(certifications?|certificates?|licenses?)\b/i,
      name: /\b(certifications?|certificates?)\b/i,
      id: /\b(certifications?)\b/i,
    },
    weights: { label: 0.92, name: 0.88, id: 0.84 },
  },
  {
    type: "primarySkills",
    displayLabel: "Primary Skills",
    priority: 9,
    patterns: {
      label: /\b(primary\s*skills?|core\s*skills?)\b/i,
      name: /\b(primary\s*skills?)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "secondarySkills",
    displayLabel: "Secondary Skills",
    priority: 9,
    patterns: {
      label: /\b(secondary\s*skills?)\b/i,
      name: /\b(secondary\s*skills?)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "programmingLanguages",
    displayLabel: "Programming Languages",
    priority: 9,
    patterns: {
      label: /\b(programming\s*languages?|coding\s*languages?)\b/i,
      name: /\b(programming\s*languages?)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "frameworks",
    displayLabel: "Frameworks",
    priority: 9,
    patterns: {
      label: /\b(frameworks?|libraries)\b/i,
      name: /\b(frameworks?)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "testingTools",
    displayLabel: "Testing Tools",
    priority: 9,
    patterns: {
      label: /\b(testing\s*tools?|qa\s*tools?)\b/i,
      name: /\b(testing\s*tools?)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
    blocklist: /\b(automation|api)\b/i,
  },
  {
    type: "automationTestingTools",
    displayLabel: "Automation Testing Tools",
    priority: 10,
    patterns: {
      label: /\b(automation\s*testing\s*tools?|test\s*automation\s*tools?)\b/i,
      name: /\b(automation\s*testing\s*tools?)\b/i,
    },
    weights: { label: 0.94, name: 0.89 },
  },
  {
    type: "apiTestingTools",
    displayLabel: "API Testing Tools",
    priority: 10,
    patterns: {
      label: /\b(api\s*testing\s*tools?)\b/i,
      name: /\b(api\s*testing\s*tools?)\b/i,
    },
    weights: { label: 0.94, name: 0.89 },
  },
  {
    type: "databaseSkills",
    displayLabel: "Database Skills",
    priority: 9,
    patterns: {
      label: /\b(database\s*skills?|databases?)\b/i,
      name: /\b(database\s*skills?)\b/i,
    },
    weights: { label: 0.92, name: 0.88 },
  },
  {
    type: "manualTestingExperience",
    displayLabel: "Manual Testing Experience",
    priority: 10,
    patterns: { label: /\b(manual\s*testing\s*experience)\b/i, name: /\b(manual\s*testing\s*exp)\b/i },
    weights: { label: 0.94, name: 0.89 },
  },
  {
    type: "automationTestingExperience",
    displayLabel: "Automation Testing Experience",
    priority: 10,
    patterns: { label: /\b(automation\s*testing\s*experience)\b/i, name: /\b(automation\s*testing\s*exp)\b/i },
    weights: { label: 0.94, name: 0.89 },
  },
  {
    type: "apiTestingExperience",
    displayLabel: "API Testing Experience",
    priority: 10,
    patterns: { label: /\b(api\s*testing\s*experience)\b/i, name: /\b(api\s*testing\s*exp)\b/i },
    weights: { label: 0.94, name: 0.89 },
  },
  {
    type: "seleniumExperience",
    displayLabel: "Selenium Experience",
    priority: 10,
    patterns: { label: /\b(selenium\s*experience|years.*selenium)\b/i, name: /\b(selenium\s*exp)\b/i },
    weights: { label: 0.94, name: 0.89 },
  },
  {
    type: "playwrightExperience",
    displayLabel: "Playwright Experience",
    priority: 10,
    patterns: { label: /\b(playwright\s*experience|years.*playwright)\b/i, name: /\b(playwright\s*exp)\b/i },
    weights: { label: 0.94, name: 0.89 },
  },
  {
    type: "cypressExperience",
    displayLabel: "Cypress Experience",
    priority: 10,
    patterns: { label: /\b(cypress\s*experience|years.*cypress)\b/i, name: /\b(cypress\s*exp)\b/i },
    weights: { label: 0.94, name: 0.89 },
  },
  {
    type: "sqlExperience",
    displayLabel: "SQL Experience",
    priority: 10,
    patterns: { label: /\b(sql\s*experience|years.*sql)\b/i, name: /\b(sql\s*exp)\b/i },
    weights: { label: 0.94, name: 0.89 },
  },
  {
    type: "skillSummary",
    displayLabel: "Skill Summary",
    priority: 9,
    patterns: { label: /\b(skill\s*summary|skills\s*summary)\b/i, name: /\b(skill\s*summary)\b/i },
    weights: { label: 0.92, name: 0.87 },
  },

  // ── 30. Online, Preferences & Work Authorization Rules ──────────────────
  {
    type: "personalWebsite",
    displayLabel: "Personal Website",
    priority: 9,
    patterns: {
      label: /\b(personal\s*website)\b/i,
      placeholder: /\b(personal\s*website)\b/i,
      name: /\b(personal\s*website)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.88 },
  },
  {
    type: "preferredJobRole",
    displayLabel: "Preferred Job Role",
    priority: 9,
    patterns: {
      label: /\b(preferred\s*(job\s*)?(role|title)|desired\s*(job\s*)?(role|title))\b/i,
      name: /\b(preferred\s*(role|title))\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "preferredLocation",
    displayLabel: "Preferred Job Location",
    priority: 9,
    patterns: {
      label: /\b(preferred\s*(job\s*)?locations?)\b/i,
      name: /\b(preferred\s*locations?)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "willingToRelocate",
    displayLabel: "Willing to Relocate",
    priority: 9,
    patterns: {
      label: /\b(willing\s*to\s*relocate|open\s*to\s*relocation|relocate)\b/i,
      name: /\b(willing\s*to\s*relocate|relocate)\b/i,
      id: /\b(willing\s*to\s*relocate|relocate)\b/i,
    },
    weights: { label: 0.93, name: 0.89, id: 0.85 },
  },
  {
    type: "openToRemote",
    displayLabel: "Open to Remote",
    priority: 9,
    patterns: {
      label: /\b(open\s*to\s*remote|remote\s*work\s*preference)\b/i,
      name: /\b(open\s*to\s*remote)\b/i,
    },
    weights: { label: 0.92, name: 0.88 },
  },
  {
    type: "preferredWorkMode",
    displayLabel: "Preferred Work Mode",
    priority: 9,
    patterns: {
      label: /\b(preferred\s*work\s*mode|work\s*mode|remote\s*\/?\s*hybrid|work\s*arrangement)\b/i,
      name: /\b(preferred\s*work\s*mode|work\s*mode)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "preferredShift",
    displayLabel: "Preferred Shift",
    priority: 9,
    patterns: {
      label: /\b(preferred\s*shift|shift\s*preference|work\s*shift)\b/i,
      name: /\b(preferred\s*shift|shift)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
    blocklist: /\bnight\b/i,
  },
  {
    type: "willingToWorkNightShifts",
    displayLabel: "Willing to Work Night Shifts",
    priority: 10,
    patterns: {
      label: /\b(willing\s*to\s*work\s*night\s*shifts?|night\s*shifts?|rotational\s*shifts?)\b/i,
      name: /\b(night\s*shifts?)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "willingToTravel",
    displayLabel: "Willing to Travel",
    priority: 9,
    patterns: {
      label: /\b(willing\s*to\s*travel|travel\s*requirement)\b/i,
      name: /\b(willing\s*to\s*travel)\b/i,
    },
    weights: { label: 0.92, name: 0.88 },
  },
  {
    type: "interviewAvailability",
    displayLabel: "Interview Availability",
    priority: 9,
    patterns: {
      label: /\b(interview\s*availability|available\s*for\s*interview)\b/i,
      name: /\b(interview\s*availability)\b/i,
    },
    weights: { label: 0.92, name: 0.88 },
  },
  {
    type: "authorizedToWork",
    displayLabel: "Authorized to Work",
    priority: 9,
    patterns: {
      label: /\b(legally\s*authorized\s*to\s*work|are\s*you\s*authorized\s*to\s*work)\b/i,
      name: /\b(authorized\s*to\s*work)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "visaStatus",
    displayLabel: "Visa Status",
    priority: 9,
    patterns: {
      label: /\b(visa\s*status|current\s*visa|immigration\s*status)\b/i,
      name: /\b(visa\s*status)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "requiresSponsorship",
    displayLabel: "Require Visa Sponsorship",
    priority: 10,
    patterns: {
      label: /\b(require\s*(visa\s*)?sponsorship|need\s*(visa\s*)?sponsorship|will\s*you\s*(now\s*or\s*in\s*the\s*future\s*)?require\s*sponsorship)\b/i,
      name: /\b(requires?\s*sponsorship|visa\s*sponsorship|sponsorship)\b/i,
      id: /\b(requires?\s*sponsorship|sponsorship)\b/i,
    },
    weights: { label: 0.94, name: 0.89, id: 0.84 },
  },
  {
    type: "validPassport",
    displayLabel: "Valid Passport",
    priority: 9,
    requiresPersonalDemographics: true,
    patterns: {
      label: /\b(valid\s*passport|do\s*you\s*have\s*a\s*passport)\b/i,
      name: /\b(valid\s*passport|has\s*passport)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
  {
    type: "backgroundVerification",
    displayLabel: "Background Verification",
    priority: 9,
    patterns: {
      label: /\b(background\s*(verification|check)|willing\s*to\s*undergo\s*background)\b/i,
      name: /\b(background\s*(verification|check))\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },

  // ── 31. Application & HR Screening Questions ────────────────────────────
  {
    type: "tellMeAboutYourself",
    displayLabel: "Tell Me About Yourself",
    priority: 9,
    patterns: {
      label: /\b(tell\s*me\s*about\s*yourself|introduce\s*yourself)\b/i,
      placeholder: /\b(tell\s*me\s*about\s*yourself|introduce\s*yourself)\b/i,
      name: /\b(tell\s*me\s*about\s*yourself)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.88 },
    blocklist: /\bwhy\s*(you'?d|do\s*you)\s*(like\s*to\s*join|want\s*to\s*work)\b/i,
  },
  {
    type: "professionalSummary",
    displayLabel: "Professional Summary",
    priority: 9,
    patterns: {
      label: /\b(professional\s*summary|executive\s*summary|career\s*summary)\b/i,
      placeholder: /\b(professional\s*summary)\b/i,
      name: /\b(professional\s*summary)\b/i,
    },
    weights: { label: 0.93, placeholder: 0.91, name: 0.87 },
  },
  {
    type: "careerObjective",
    displayLabel: "Career Objective",
    priority: 9,
    patterns: {
      label: /\b(career\s*objective|objective)\b/i,
      name: /\b(career\s*objective|objective)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "whyShouldWeHireYou",
    displayLabel: "Why Should We Hire You?",
    priority: 10,
    patterns: {
      label: /\b(why\s*should\s*we\s*hire\s*you|why\s*are\s*you\s*a\s*good\s*fit|why\s*should\s*we\s*select\s*you|what\s*makes\s*you\s*(the\s*)?right\s*candidate|why\s*are\s*you\s*suitable)\b/i,
      placeholder: /\b(why\s*should\s*we\s*hire\s*you|why\s*are\s*you\s*a\s*good\s*fit|right\s*candidate)\b/i,
      name: /\b(why\s*hire\s*you|why\s*good\s*fit)\b/i,
    },
    weights: { label: 0.95, placeholder: 0.93, name: 0.88 },
    fuzzyAliases: [
      "why are you a good fit",
      "why should we select you",
      "what makes you the right candidate",
      "why are you suitable for this position",
    ],
  },
  {
    type: "whyInterestedInRole",
    displayLabel: "Why Interested in This Role?",
    priority: 10,
    patterns: {
      label: /\b(why\s*are\s*you\s*interested\s*in\s*this\s*(role|position|job)|interest\s*in\s*this\s*role)\b/i,
      name: /\b(why\s*interested)\b/i,
    },
    weights: { label: 0.94, name: 0.87 },
  },
  {
    type: "whyJoinCompany",
    displayLabel: "Why Join Our Company?",
    priority: 10,
    patterns: {
      label: /\b(why\s*do\s*you\s*want\s*to\s*join\s*(our|this|the)?\s*company|why\s*this\s*company)\b/i,
      name: /\b(why\s*join\s*company|why\s*our\s*company)\b/i,
    },
    weights: { label: 0.94, name: 0.87 },
  },
  {
    type: "whyLookingForChange",
    displayLabel: "Why Looking for a Job Change?",
    priority: 10,
    patterns: {
      label: /\b(why\s*(are\s*you\s*)?(looking\s*for|seeking)\s*a?\s*(job\s*)?change|reason\s*for\s*(job\s*)?(change|leaving))\b/i,
      name: /\b(reason\s*for\s*change|why\s*job\s*change)\b/i,
    },
    weights: { label: 0.94, name: 0.88 },
  },
  {
    type: "strengths",
    displayLabel: "Strengths",
    priority: 9,
    patterns: {
      label: /\b(what\s*are\s*your\s*strengths|key\s*strengths|your\s*strengths)\b/i,
      name: /\b(strengths)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "weaknesses",
    displayLabel: "Weaknesses",
    priority: 9,
    patterns: {
      label: /\b(what\s*are\s*your\s*weaknesses|areas?\s*(of|for)\s*improvement|your\s*weaknesses)\b/i,
      name: /\b(weaknesses)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "careerGoals",
    displayLabel: "Career Goals",
    priority: 9,
    patterns: {
      label: /\b(career\s*goals|future\s*goals|where\s*do\s*you\s*see\s*yourself)\b/i,
      name: /\b(career\s*goals)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "greatestAchievement",
    displayLabel: "Greatest Achievement",
    priority: 9,
    patterns: {
      label: /\b(greatest\s*achievement|proudest\s*achievement|key\s*achievements?)\b/i,
      name: /\b(greatest\s*achievement)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "relevantProjectExperience",
    displayLabel: "Relevant Project Experience",
    priority: 9,
    patterns: {
      label: /\b(relevant\s*project\s*experience|describe\s*a\s*project|key\s*projects?)\b/i,
      name: /\b(project\s*experience)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "problemSolvingExperience",
    displayLabel: "Problem-Solving Experience",
    priority: 9,
    patterns: {
      label: /\b(problem[\s-]*solving\s*experience|challenging\s*problem|difficult\s*bug)\b/i,
      name: /\b(problem\s*solving)\b/i,
    },
    weights: { label: 0.92, name: 0.87 },
  },
  {
    type: "additionalInformation",
    displayLabel: "Additional Information",
    priority: 8,
    patterns: {
      label: /\b(additional\s*information|anything\s*else|other\s*comments|additional\s*notes)\b/i,
      name: /\b(additional\s*info(rmation)?|comments)\b/i,
    },
    weights: { label: 0.90, name: 0.84 },
  },
  {
    type: "coverLetter",
    displayLabel: "Cover Letter",
    priority: 9,
    patterns: {
      label: /\b(cover\s*letter)\b/i,
      placeholder: /\b(cover\s*letter)\b/i,
      name: /\b(cover\s*letter)\b/i,
      id: /\b(cover\s*letter)\b/i,
    },
    weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 },
  },
  {
    type: "recruiterMessage",
    displayLabel: "Message to Recruiter",
    priority: 9,
    patterns: {
      label: /\b(message\s*to\s*(the\s*)?(recruiter|hiring\s*manager)|note\s*to\s*hiring\s*team)\b/i,
      name: /\b(recruiter\s*message|hiring\s*manager\s*note)\b/i,
    },
    weights: { label: 0.93, name: 0.88 },
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// 3. Weighted Scoring Engine
// ─────────────────────────────────────────────────────────────────────────────

/** Minimum confidence score required to return a classification (0..1) */
const MIN_CONFIDENCE_THRESHOLD = 0.55;

/** Gap below which top-2 competing rules flag the field as ambiguous */
const AMBIGUITY_DELTA = 0.08;

interface RuleScore {
  rule: DetectionRule;
  score: number;
  matchedSignal: ClassifiedFieldInfo["matchedSignal"];
}

const STOP_WORDS = new Set(["a", "an", "the", "your", "for", "to", "in", "of", "is", "are", "you", "do", "please", "enter"]);

function tokenizeForFuzzy(text: string): string[] {
  return normalizeFieldText(text)
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function computeTokenSimilarity(a: string, b: string): number {
  const tokensA = new Set(tokenizeForFuzzy(a));
  const tokensB = new Set(tokenizeForFuzzy(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap++;
  }
  return (2 * overlap) / (tokensA.size + tokensB.size);
}

/**
 * Evaluates a single detection rule against extracted field metadata.
 * Uses the strongest matching signal as the base confidence, plus a small
 * additive bonus for corroborating signals (capped at 0.99).
 * Falls back to fuzzy alias token similarity when exact patterns don't match.
 */
function scoreRule(rule: DetectionRule, meta: FieldMetadata): RuleScore | null {
  if (rule.blocklist && rule.blocklist.test(meta.combined)) return null;

  const signals: Array<[keyof SignalWeights, string]> = [
    ["inputType", meta.inputType],
    ["autocomplete", meta.autocompleteToken],
    ["label", meta.labelText],
    ["placeholder", meta.placeholderText],
    ["name", meta.nameAttr],
    ["id", meta.idAttr],
    ["context", meta.contextText],
  ];

  let maxWeight = 0;
  let extraWeightSum = 0;
  let matchCount = 0;
  let bestSignal: ClassifiedFieldInfo["matchedSignal"] = "combined";

  for (const [signalKey, signalValue] of signals) {
    const pattern = rule.patterns[signalKey];
    const weight = rule.weights[signalKey] ?? 0;
    if (!pattern || !signalValue) continue;

    if (pattern.test(signalValue)) {
      matchCount++;
      if (weight > maxWeight) {
        if (maxWeight > 0) extraWeightSum += maxWeight;
        maxWeight = weight;
        bestSignal = signalKey as ClassifiedFieldInfo["matchedSignal"];
      } else {
        extraWeightSum += weight;
      }
    }
  }

  if (matchCount === 0 && rule.fuzzyAliases?.length) {
    const candidateTexts = [meta.labelText, meta.placeholderText].filter(Boolean);
    let bestSim = 0;
    let bestSig: ClassifiedFieldInfo["matchedSignal"] = "label";
    for (const candidate of candidateTexts) {
      for (const alias of rule.fuzzyAliases) {
        const sim = computeTokenSimilarity(candidate, alias);
        if (sim > bestSim) {
          bestSim = sim;
          bestSig = candidate === meta.labelText ? "label" : "placeholder";
        }
      }
    }
    if (bestSim >= 0.72) {
      return {
        rule,
        score: Number(Math.min(0.78, 0.58 + (bestSim - 0.72) * 0.65).toFixed(3)),
        matchedSignal: bestSig,
      };
    }
  }

  if (matchCount === 0) return null;

  // Multi-signal corroboration bonus (each extra matching signal adds up to +0.04, capped at 0.99)
  const confidence = Math.min(0.99, Number((maxWeight + extraWeightSum * 0.04).toFixed(3)));

  return { rule, score: confidence, matchedSignal: bestSignal };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Unsupported & Sensitive Field Exclusions
// ─────────────────────────────────────────────────────────────────────────────

const BASE_UNSUPPORTED_INPUT_TYPES = new Set([
  "hidden",
  "submit",
  "reset",
  "button",
  "file",
  "image",
  "range",
  "color",
  "password",
]);

const HARD_BLOCKED_DEMOGRAPHIC_PATTERN =
  /\b(sexual\s*orientation|pronouns|race|ethnicity|hispanic|latino|veteran|military\s*status|religion|disability|handicap|caste|eeo|equal\s*opportunity|national\s*id|aadhaar|pan\s*number|ssn|social\s*security)\b/i;

const OPT_IN_DEMOGRAPHIC_PATTERN =
  /\b(age|gender|sex|marital\s*status|dob|date\s*of\s*birth|birth\s*date|nationality|citizenship|passport)\b/i;

const NON_CANDIDATE_PERSON_PATTERN =
  /\b(reference|emergency\s*contact|referee|guardian|nominee|manager\s*name|supervisor)\b/i;

const CAPTCHA_OR_BOT_PATTERN =
  /\b(captcha|recaptcha|hcaptcha|turnstile|bot\s*check|verification\s*code)\b/i;

/**
 * Returns true if the element is unsupported, a password field, or a sensitive
 * demographic / non-candidate / CAPTCHA field that must never be autofilled.
 */
export function shouldSkipElement(
  meta: FieldMetadata,
  options: ClassifyFieldOptions = {}
): boolean {
  if (BASE_UNSUPPORTED_INPUT_TYPES.has(meta.inputType)) return true;
  if (
    !options.allowRadioCheckbox &&
    (meta.inputType === "checkbox" || meta.inputType === "radio")
  ) {
    return true;
  }
  if (HARD_BLOCKED_DEMOGRAPHIC_PATTERN.test(meta.combined)) return true;
  if (!options.allowPersonalDemographics && OPT_IN_DEMOGRAPHIC_PATTERN.test(meta.combined)) {
    return true;
  }
  if (NON_CANDIDATE_PERSON_PATTERN.test(meta.combined)) return true;
  if (CAPTCHA_OR_BOT_PATTERN.test(meta.combined)) return true;
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Public Classifier API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Classifies a single form control (input, textarea, select).
 * Returns null if the field is unsupported, sensitive, or cannot be
 * confidently matched without guessing.
 */
export function classifyFormField(
  el: HTMLElement,
  options: ClassifyFieldOptions = {}
): ClassifiedFieldInfo | null {
  const meta = extractFieldMetadata(el);

  if (shouldSkipElement(meta, options)) return null;

  const scores: RuleScore[] = [];
  for (const rule of DETECTION_RULES) {
    if (rule.requiresPersonalDemographics && !options.allowPersonalDemographics) {
      continue;
    }
    const result = scoreRule(rule, meta);
    if (result) scores.push(result);
  }

  if (scores.length === 0) return null;

  scores.sort((a, b) =>
    b.score !== a.score ? b.score - a.score : b.rule.priority - a.rule.priority
  );

  const winner = scores[0];
  if (winner.score < MIN_CONFIDENCE_THRESHOLD) return null;

  const runnerUp = scores[1];
  const ambiguous =
    runnerUp !== undefined &&
    runnerUp.score >= MIN_CONFIDENCE_THRESHOLD &&
    winner.score - runnerUp.score < AMBIGUITY_DELTA;

  return {
    type: winner.rule.type,
    label: winner.rule.displayLabel,
    confidence: winner.score,
    ambiguous,
    matchedSignal: winner.matchedSignal,
  };
}

/**
 * Collects form controls from `root`, recursively traversing open Shadow DOM
 * roots when present while excluding ApplyMate's own injected UI.
 */
export function queryFormControlsIncludingShadowDom(
  root: Document | HTMLElement
): Array<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement> {
  const collected: Array<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement> = [];
  const seen = new Set<HTMLElement>();

  const collectFromRoot = (node: Document | HTMLElement | ShadowRoot) => {
    const direct = Array.from(
      (node as Document).querySelectorAll?.<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
        "input, textarea, select"
      ) ?? []
    );
    for (const el of direct) {
      if (typeof el.closest === "function" && el.closest("#applymate-extension-root")) continue;
      if (!seen.has(el)) {
        seen.add(el);
        collected.push(el);
      }
    }

    const allEls = Array.from((node as Document).querySelectorAll?.<HTMLElement>("*") ?? []);
    for (const host of allEls) {
      if (host.id === "applymate-extension-root") continue;
      const sr = (host as HTMLElement & { shadowRoot?: ShadowRoot | null }).shadowRoot;
      if (sr) {
        collectFromRoot(sr);
      }
    }
  };

  collectFromRoot(root);
  return collected;
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Batch Scanner & Dynamic Form Observer
// ─────────────────────────────────────────────────────────────────────────────

export interface ClassifiedField {
  element: HTMLElement;
  classification: ClassifiedFieldInfo;
}

/**
 * Scans a root document or element for all classifiable form controls.
 * Deduplicates by SemanticFieldType (retaining the highest-confidence match).
 */
export function classifyAllFields(
  root: Document | HTMLElement = typeof document !== "undefined" ? document : ({} as Document)
): ClassifiedField[] {
  const selector = "input, textarea, select";
  const elements = Array.from(
    (root as Document).querySelectorAll?.<HTMLElement>(selector) ?? []
  );

  const results: ClassifiedField[] = [];
  const seenTypes = new Map<SemanticFieldType, number>();

  for (const el of elements) {
    if (typeof el.closest === "function" && el.closest("#applymate-extension-root")) continue;

    const classification = classifyFormField(el);
    if (!classification) continue;

    const existingIdx = seenTypes.get(classification.type);
    if (existingIdx !== undefined) {
      if (classification.confidence > results[existingIdx].classification.confidence) {
        results[existingIdx] = { element: el, classification };
      }
    } else {
      seenTypes.set(classification.type, results.length);
      results.push({ element: el, classification });
    }
  }

  return results;
}

/**
 * Observes a DOM container for dynamically rendered form inputs (SPAs, multi-step
 * wizards) and invokes `onNewField` for each newly added classifiable field.
 */
export function observeDynamicForms(
  root: HTMLElement,
  onNewField: (field: ClassifiedField) => void
): MutationObserver {
  const seen = new WeakSet<HTMLElement>();

  const inspect = (el: HTMLElement) => {
    if (seen.has(el)) return;
    seen.add(el);
    if (!el.matches?.("input, textarea, select")) return;
    if (el.closest?.("#applymate-extension-root")) return;
    const classification = classifyFormField(el);
    if (classification) {
      onNewField({ element: el, classification });
    }
  };

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of Array.from(mutation.addedNodes)) {
        if (node.nodeType !== 1 /* ELEMENT_NODE */) continue;
        const el = node as HTMLElement;
        inspect(el);
        el.querySelectorAll?.("input, textarea, select").forEach((child) => {
          inspect(child as HTMLElement);
        });
      }
    }
  });

  observer.observe(root, { childList: true, subtree: true });
  return observer;
}

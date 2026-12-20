"use strict";
(() => {
  // extension/autofill/fieldClassifier.ts
  function normalizeFieldText(raw) {
    if (!raw) return "";
    return raw.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().replace(/[_\-/\\.]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function readAttr(el, attr2, propName) {
    const fromAttr = typeof el.getAttribute === "function" ? el.getAttribute(attr2) : null;
    if (fromAttr && fromAttr.trim()) return fromAttr;
    const key = propName ?? attr2;
    const fromProp = el[key];
    return typeof fromProp === "string" ? fromProp : "";
  }
  function resolveLabelText(el) {
    const labelledBy = readAttr(el, "aria-labelledby");
    if (labelledBy && typeof document !== "undefined") {
      const text = labelledBy.trim().split(/\s+/).map((id2) => document.getElementById?.(id2)?.textContent ?? "").join(" ").trim();
      if (text) return text;
    }
    const ariaLabel = readAttr(el, "aria-label");
    if (ariaLabel.trim()) return ariaLabel.trim();
    const id = readAttr(el, "id");
    if (id && typeof document !== "undefined" && typeof CSS !== "undefined" && typeof CSS.escape === "function") {
      try {
        const associated = document.querySelector?.(`label[for="${CSS.escape(id)}"]`);
        if (associated?.textContent?.trim()) return associated.textContent.trim();
      } catch {
      }
    }
    if (typeof el.closest === "function") {
      const wrapping = el.closest("label");
      if (wrapping) {
        if (typeof wrapping.cloneNode === "function") {
          const clone = wrapping.cloneNode(true);
          clone.querySelectorAll?.("input,select,textarea").forEach((n) => n.parentNode?.removeChild(n));
          const text = clone.textContent?.trim() ?? "";
          if (text) return text;
        } else if (wrapping.textContent?.trim()) {
          return wrapping.textContent.trim();
        }
      }
    }
    const prev = el.previousElementSibling;
    if (prev && prev.tagName && /^(LABEL|LEGEND|P|SPAN|DIV|H[1-6]|LI)$/.test(prev.tagName) && (prev.textContent?.trim() ?? "").length < 120) {
      return prev.textContent?.trim() ?? "";
    }
    return "";
  }
  function resolveContextText(el) {
    const parts = [];
    const parent = el.parentElement;
    if (parent) {
      if (typeof parent.cloneNode === "function") {
        const clone = parent.cloneNode(true);
        clone.querySelectorAll?.("input,select,textarea,script,style").forEach(
          (n) => n.parentNode?.removeChild(n)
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
          form.id ?? ""
        ].filter(Boolean).join(" ");
        if (formHints) parts.push(formHints);
      }
    }
    return normalizeFieldText(parts.join(" "));
  }
  function extractFieldMetadata(el) {
    const labelText = normalizeFieldText(resolveLabelText(el));
    const placeholderText = normalizeFieldText(readAttr(el, "placeholder"));
    const nameAttr = normalizeFieldText(readAttr(el, "name"));
    const idAttr = normalizeFieldText(readAttr(el, "id"));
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
      contextText
    ].filter(Boolean).join(" ");
    return {
      element: el,
      labelText,
      placeholderText,
      nameAttr,
      idAttr,
      autocompleteToken,
      inputType,
      contextText,
      combined
    };
  }
  var DETECTION_RULES = [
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
        id: /\b(e\s*mail|email\s*address)\b/i
      },
      weights: {
        inputType: 0.99,
        autocomplete: 0.97,
        label: 0.94,
        placeholder: 0.92,
        name: 0.86,
        id: 0.8
      }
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
        id: /\b(mobile(\s*number|\s*no)?|phone(\s*number|\s*no)?|tel)\b/i
      },
      weights: {
        inputType: 0.99,
        autocomplete: 0.97,
        label: 0.94,
        placeholder: 0.92,
        name: 0.86,
        id: 0.8
      }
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
        id: /\b(cv\s*(link|url)|resume\s*(link|url))\b/i
      },
      weights: {
        label: 0.95,
        placeholder: 0.95,
        name: 0.88,
        id: 0.82
      },
      blocklist: /\b(upload\s*file|choose\s*file|browse)\b/i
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
        context: /\blinked\s*in\s*(url|profile|link)\b/i
      },
      weights: {
        label: 0.95,
        placeholder: 0.94,
        name: 0.9,
        id: 0.84,
        context: 0.6
      },
      blocklist: /\b(cv|resume|git\s*hub|portfolio)\b/i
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
        context: /\bgit\s*hub\s*(url|profile|link)\b/i
      },
      weights: {
        label: 0.95,
        placeholder: 0.94,
        name: 0.9,
        id: 0.84,
        context: 0.6
      },
      blocklist: /\b(cv|resume|linked\s*in|portfolio)\b/i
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
        id: /\b(portfolio|personal\s*site|website\s*url)\b/i
      },
      weights: {
        label: 0.93,
        placeholder: 0.92,
        name: 0.86,
        id: 0.8
      },
      blocklist: /\blinked\s*in\b/i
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
        id: /\b(first\s*name|given\s*name|fname|forename)\b/i
      },
      weights: {
        autocomplete: 0.97,
        label: 0.95,
        placeholder: 0.94,
        name: 0.9,
        id: 0.85
      }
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
        id: /\b(last\s*name|family\s*name|surname|lname)\b/i
      },
      weights: {
        autocomplete: 0.97,
        label: 0.95,
        placeholder: 0.94,
        name: 0.9,
        id: 0.85
      }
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
        id: /^(full\s*name|fullname|candidate\s*name|applicant\s*name)$/i
      },
      weights: {
        autocomplete: 0.96,
        label: 0.94,
        placeholder: 0.93,
        name: 0.88,
        id: 0.84
      },
      blocklist: /\b(first|middle|last|given|family|sur|company|employer|org|organization|school|university|college|user|nick|project|file|city|country|state|street|bank|card|account|mother|father|spouse|emergency|reference)\s*name\b|\busername\b/i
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
        id: /\b(current\s*location|location)\b/i
      },
      weights: {
        autocomplete: 0.88,
        label: 0.9,
        placeholder: 0.88,
        name: 0.84,
        id: 0.78
      },
      blocklist: /\b(city|state|country|zip|pin|postal|preferred|address|permanent|street|house)\b/i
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
        id: /\b(current\s*city|city|town)\b/i
      },
      weights: {
        autocomplete: 0.95,
        label: 0.93,
        placeholder: 0.92,
        name: 0.86,
        id: 0.8
      }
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
        id: /\b(state|province)\b/i
      },
      weights: {
        autocomplete: 0.94,
        label: 0.88,
        placeholder: 0.86,
        name: 0.82,
        id: 0.76
      }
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
        id: /\b(country)\b/i
      },
      weights: {
        autocomplete: 0.95,
        label: 0.91,
        placeholder: 0.9,
        name: 0.85,
        id: 0.8
      },
      blocklist: /\b(country\s*code|nationality)\b/i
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
        id: /\b(pin\s*code|postal\s*code|zip\s*code|zip)\b/i
      },
      weights: {
        autocomplete: 0.96,
        label: 0.92,
        placeholder: 0.91,
        name: 0.86,
        id: 0.8
      }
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
        id: /\b(prev|previous|last|former)\s*(company|employer)\b/i
      },
      weights: {
        label: 0.95,
        placeholder: 0.94,
        name: 0.88,
        id: 0.82
      }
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
        id: /\b(current\s*(company|employer)|company\s*name|employer)\b/i
      },
      weights: {
        autocomplete: 0.72,
        label: 0.92,
        placeholder: 0.91,
        name: 0.85,
        id: 0.8
      },
      blocklist: /\b(previous|last|former|past|school|university|college)\b/i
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
        id: /\b(current\s*(role|title)|designation|job\s*title)\b/i
      },
      weights: {
        autocomplete: 0.95,
        label: 0.91,
        placeholder: 0.9,
        name: 0.85,
        id: 0.78
      },
      blocklist: /\b(previous|last|former|past)\b/i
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
        context: /\b(years\s*of\s*experience)\b/i
      },
      weights: {
        label: 0.93,
        placeholder: 0.92,
        name: 0.86,
        id: 0.8,
        context: 0.6
      },
      blocklist: /\b(experience\s*in\s*years|exp\s*years|experience\s*years|years\s*exp|months|manual|automation|api|selenium|playwright|cypress|sql|relevant|internship|project|problem)\b/i,
      fuzzyAliases: ["total work experience", "years of experience", "professional experience", "overall experience"]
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
        id: /\b(bio|about)\b/i
      },
      weights: {
        label: 0.91,
        placeholder: 0.93,
        name: 0.85,
        id: 0.78
      }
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
        id: /\b(tech\s*skills|skills|competencies)\b/i
      },
      weights: {
        label: 0.92,
        placeholder: 0.91,
        name: 0.86,
        id: 0.8
      }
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
        id: /\b(degree|qualification|major)\b/i
      },
      weights: {
        label: 0.91,
        placeholder: 0.9,
        name: 0.85,
        id: 0.78
      },
      blocklist: /\b(university|college|school|institution)\b/i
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
        id: /\b(university|college|school|institution)\b/i
      },
      weights: {
        autocomplete: 0.68,
        label: 0.92,
        placeholder: 0.91,
        name: 0.86,
        id: 0.8
      },
      blocklist: /\b(company|employer)\b/i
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
        id: /\b(grad(uation)?\s*year|passing\s*year)\b/i
      },
      weights: {
        label: 0.93,
        placeholder: 0.92,
        name: 0.86,
        id: 0.82
      }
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
        id: /\b(work\s*auth|visa\s*status)\b/i
      },
      weights: {
        label: 0.9,
        placeholder: 0.89,
        name: 0.85,
        id: 0.78
      }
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
        id: /\b(notice\s*period|joining\s*date)\b/i
      },
      weights: {
        label: 0.93,
        placeholder: 0.92,
        name: 0.86,
        id: 0.8
      },
      blocklist: /\b(notice\s*period\s*(in\s*)?days|notice\s*days|serving\s*notice|expected\s*joining\s*date|last\s*working)\b/i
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
        id: /\b(expected\s*(salary|ctc)|desired\s*salary)\b/i
      },
      weights: {
        label: 0.92,
        placeholder: 0.91,
        name: 0.87,
        id: 0.81
      },
      blocklist: /\b(current|monthly|currency|negotiable)\b/i,
      fuzzyAliases: [
        "expected ctc",
        "desired salary",
        "salary expectation",
        "expected compensation",
        "expected package",
        "expected annual ctc"
      ]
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
        id: /\b(middle\s*name|mname)\b/i
      },
      weights: { autocomplete: 0.96, label: 0.94, placeholder: 0.93, name: 0.89, id: 0.84 }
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
        id: /\b(country\s*code|dial\s*code)\b/i
      },
      weights: { autocomplete: 0.95, label: 0.92, placeholder: 0.9, name: 0.86, id: 0.8 }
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
        id: /\b(date\s*of\s*birth|birth\s*date|dob)\b/i
      },
      weights: { autocomplete: 0.96, label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 }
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
        id: /\b(gender)\b/i
      },
      weights: { autocomplete: 0.94, label: 0.93, placeholder: 0.91, name: 0.88, id: 0.84 }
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
        id: /\b(nationality|citizenship)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 }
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
        id: /\b(marital\s*status)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 }
    },
    {
      type: "currentAddress",
      displayLabel: "Current Address",
      priority: 9,
      patterns: {
        label: /\b(current\s*address|present\s*address|residential\s*address|mailing\s*address|street\s*address)\b/i,
        placeholder: /\b(current\s*address|present\s*address|residential\s*address)\b/i,
        name: /\b(current\s*address|present\s*address|street\s*address)\b/i,
        id: /\b(current\s*address|present\s*address)\b/i
      },
      weights: { label: 0.93, placeholder: 0.92, name: 0.88, id: 0.82 },
      blocklist: /\b(permanent|same\s*as|email|ip)\b/i
    },
    {
      type: "permanentAddress",
      displayLabel: "Permanent Address",
      priority: 9,
      patterns: {
        label: /\b(permanent\s*address|home\s*town\s*address)\b/i,
        placeholder: /\b(permanent\s*address)\b/i,
        name: /\b(permanent\s*address)\b/i,
        id: /\b(permanent\s*address)\b/i
      },
      weights: { label: 0.93, placeholder: 0.92, name: 0.88, id: 0.82 },
      blocklist: /\bsame\s*as\b/i
    },
    {
      type: "houseNumber",
      displayLabel: "House Number",
      priority: 8,
      patterns: {
        label: /\b(house\s*(no|number)|flat\s*(no|number)|apartment|door\s*no)\b/i,
        placeholder: /\b(house\s*(no|number)|flat\s*(no|number)|apt)\b/i,
        name: /\b(house\s*(no|number)|flat\s*no)\b/i,
        id: /\b(house\s*(no|number))\b/i
      },
      weights: { label: 0.91, placeholder: 0.9, name: 0.85, id: 0.8 }
    },
    {
      type: "streetName",
      displayLabel: "Street Name",
      priority: 8,
      patterns: {
        label: /\b(street\s*name|street|locality|address\s*line\s*1)\b/i,
        placeholder: /\b(street\s*name|street|locality)\b/i,
        name: /\b(street\s*name|street|address\s*line\s*1)\b/i,
        id: /\b(street\s*name|street)\b/i
      },
      weights: { label: 0.9, placeholder: 0.89, name: 0.84, id: 0.79 }
    },
    {
      type: "sameAsPermanent",
      displayLabel: "Same as Permanent Address",
      priority: 9,
      patterns: {
        label: /\b(same\s*as\s*permanent(\s*address)?|same\s*as\s*current(\s*address)?)\b/i,
        name: /\b(same\s*as\s*permanent)\b/i,
        id: /\b(same\s*as\s*permanent)\b/i
      },
      weights: { label: 0.93, name: 0.88, id: 0.84 }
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
        id: /\b(current\s*designation)\b/i
      },
      weights: { label: 0.92, placeholder: 0.91, name: 0.86, id: 0.82 }
    },
    {
      type: "currentEmploymentStatus",
      displayLabel: "Current Employment Status",
      priority: 8,
      patterns: {
        label: /\b(current\s*employment\s*status|employment\s*status|currently\s*employed|working\s*status)\b/i,
        placeholder: /\b(employment\s*status|currently\s*employed)\b/i,
        name: /\b(employment\s*status)\b/i,
        id: /\b(employment\s*status)\b/i
      },
      weights: { label: 0.92, placeholder: 0.9, name: 0.86, id: 0.82 }
    },
    {
      type: "relevantExperience",
      displayLabel: "Relevant Experience",
      priority: 10,
      patterns: {
        label: /\b(relevant(\s*work)?\s*experience|relevant\s*exp)\b/i,
        placeholder: /\b(relevant(\s*work)?\s*experience)\b/i,
        name: /\b(relevant\s*exp(erience)?)\b/i,
        id: /\b(relevant\s*exp(erience)?)\b/i
      },
      weights: { label: 0.94, placeholder: 0.93, name: 0.88, id: 0.84 }
    },
    {
      type: "experienceYears",
      displayLabel: "Experience (Years)",
      priority: 10,
      patterns: {
        label: /\b(experience\s*in\s*years|total\s*experience\s*\(?years\)?|overall\s*experience\s*years)\b/i,
        placeholder: /\b(experience\s*in\s*years)\b/i,
        name: /\b(exp\s*years|experience\s*years|years\s*exp)\b/i,
        id: /\b(exp\s*years|experience\s*years)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 }
    },
    {
      type: "experienceMonths",
      displayLabel: "Experience (Months)",
      priority: 10,
      patterns: {
        label: /\b(experience\s*in\s*months|additional\s*months|months\s*of\s*experience)\b/i,
        name: /\b(exp\s*months|experience\s*months)\b/i,
        id: /\b(exp\s*months|experience\s*months)\b/i
      },
      weights: { label: 0.93, name: 0.88, id: 0.84 }
    },
    {
      type: "internshipExperience",
      displayLabel: "Internship Experience",
      priority: 9,
      patterns: {
        label: /\b(internship\s*experience|internships?)\b/i,
        placeholder: /\b(internship\s*experience)\b/i,
        name: /\b(internship\s*exp(erience)?)\b/i,
        id: /\b(internship\s*exp(erience)?)\b/i
      },
      weights: { label: 0.92, placeholder: 0.9, name: 0.86, id: 0.82 }
    },
    {
      type: "previousJobTitle",
      displayLabel: "Previous Job Title",
      priority: 9,
      patterns: {
        label: /\b(previous|last|former|past)\s*(job\s*title|role|designation|position)\b/i,
        placeholder: /\b(previous|last|former)\s*(job\s*title|role|designation)\b/i,
        name: /\b(prev|previous|last)\s*(title|role|designation)\b/i,
        id: /\b(prev|previous)\s*(title|role)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.82 }
    },
    {
      type: "previousEmploymentDescription",
      displayLabel: "Previous Employment Description",
      priority: 9,
      patterns: {
        label: /\b(previous\s*employment\s*description|previous\s*role\s*(description|responsibilities))\b/i,
        name: /\b(prev\s*job\s*desc|previous\s*description)\b/i
      },
      weights: { label: 0.92, name: 0.86 }
    },
    {
      type: "noticePeriodDays",
      displayLabel: "Notice Period (Days)",
      priority: 9,
      patterns: {
        label: /\b(notice\s*period\s*(in\s*)?days|days\s*notice)\b/i,
        placeholder: /\b(notice\s*period\s*(in\s*)?days)\b/i,
        name: /\b(notice\s*days|notice\s*period\s*days)\b/i,
        id: /\b(notice\s*days)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 }
    },
    {
      type: "servingNoticePeriod",
      displayLabel: "Serving Notice Period",
      priority: 9,
      patterns: {
        label: /\b(serving\s*notice(\s*period)?|currently\s*on\s*notice)\b/i,
        name: /\b(serving\s*notice)\b/i,
        id: /\b(serving\s*notice)\b/i
      },
      weights: { label: 0.93, name: 0.88, id: 0.84 }
    },
    {
      type: "availableToJoin",
      displayLabel: "Available to Join",
      priority: 8,
      patterns: {
        label: /\b(available\s*to\s*join|how\s*soon\s*can\s*you\s*join)\b/i,
        name: /\b(available\s*to\s*join)\b/i
      },
      weights: { label: 0.91, name: 0.86 }
    },
    {
      type: "immediateJoiner",
      displayLabel: "Immediate Joiner",
      priority: 9,
      patterns: {
        label: /\b(immediate\s*joiner|can\s*you\s*join\s*immediately|available\s*immediately)\b/i,
        name: /\b(immediate\s*joiner)\b/i,
        id: /\b(immediate\s*joiner)\b/i
      },
      weights: { label: 0.93, name: 0.88, id: 0.84 }
    },
    {
      type: "expectedJoiningDate",
      displayLabel: "Expected Joining Date",
      priority: 9,
      patterns: {
        label: /\b(expected\s*joining\s*date|earliest\s*start\s*date|available\s*start\s*date)\b/i,
        name: /\b(expected\s*joining\s*date|start\s*date)\b/i,
        id: /\b(expected\s*joining\s*date)\b/i
      },
      weights: { label: 0.93, name: 0.86, id: 0.84 }
    },
    {
      type: "lastWorkingDate",
      displayLabel: "Last Working Date",
      priority: 9,
      patterns: {
        label: /\b(last\s*working\s*(day|date)|lwd)\b/i,
        name: /\b(last\s*working\s*date|lwd)\b/i,
        id: /\b(last\s*working\s*date|lwd)\b/i
      },
      weights: { label: 0.93, name: 0.88, id: 0.84 }
    },
    {
      type: "currentSalary",
      displayLabel: "Current Salary",
      priority: 9,
      patterns: {
        label: /\b(current\s*(salary|compensation|pay)|present\s*salary)\b/i,
        placeholder: /\b(current\s*(salary|compensation|pay))\b/i,
        name: /\b(current\s*salary|present\s*salary)\b/i,
        id: /\b(current\s*salary)\b/i
      },
      weights: { label: 0.93, placeholder: 0.91, name: 0.88, id: 0.84 },
      blocklist: /\b(monthly|ctc)\b/i
    },
    {
      type: "currentCtc",
      displayLabel: "Current CTC",
      priority: 9,
      patterns: {
        label: /\b(current\s*(annual\s*)?ctc|present\s*ctc|current\s*package)\b/i,
        placeholder: /\b(current\s*(annual\s*)?ctc|present\s*ctc)\b/i,
        name: /\b(current\s*(annual\s*)?ctc)\b/i,
        id: /\b(current\s*(annual\s*)?ctc)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 }
    },
    {
      type: "currentMonthlySalary",
      displayLabel: "Current Monthly Salary",
      priority: 10,
      patterns: {
        label: /\b(current\s*monthly\s*(salary|pay|ctc)|monthly\s*take\s*home)\b/i,
        name: /\b(current\s*monthly\s*salary)\b/i
      },
      weights: { label: 0.94, name: 0.88 }
    },
    {
      type: "expectedMonthlySalary",
      displayLabel: "Expected Monthly Salary",
      priority: 10,
      patterns: {
        label: /\b(expected\s*monthly\s*(salary|pay)|desired\s*monthly\s*salary)\b/i,
        name: /\b(expected\s*monthly\s*salary)\b/i
      },
      weights: { label: 0.94, name: 0.88 }
    },
    {
      type: "salaryCurrency",
      displayLabel: "Salary Currency",
      priority: 9,
      patterns: {
        label: /\b(salary\s*currency|currency)\b/i,
        name: /\b(salary\s*currency|currency)\b/i,
        id: /\b(salary\s*currency|currency)\b/i
      },
      weights: { label: 0.92, name: 0.87, id: 0.82 }
    },
    {
      type: "salaryNegotiable",
      displayLabel: "Salary Negotiable",
      priority: 9,
      patterns: {
        label: /\b(salary\s*negotiable|is\s*salary\s*negotiable|open\s*to\s*negotiation)\b/i,
        name: /\b(salary\s*negotiable|negotiable)\b/i
      },
      weights: { label: 0.92, name: 0.86 }
    },
    // ── 29. Extended Education & Technical Skill Rules ──────────────────────
    {
      type: "highestQualification",
      displayLabel: "Highest Qualification",
      priority: 8,
      patterns: {
        label: /\b(highest\s*qualification|highest\s*degree)\b/i,
        name: /\b(highest\s*qualification)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "educationLevel",
      displayLabel: "Education Level",
      priority: 8,
      patterns: {
        label: /\b(education\s*level|level\s*of\s*education)\b/i,
        name: /\b(education\s*level)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "fieldOfStudy",
      displayLabel: "Field of Study",
      priority: 8,
      patterns: {
        label: /\b(field\s*of\s*study|major|discipline|branch)\b/i,
        placeholder: /\b(field\s*of\s*study|major|branch)\b/i,
        name: /\b(field\s*of\s*study|major|branch)\b/i
      },
      weights: { label: 0.92, placeholder: 0.91, name: 0.87 }
    },
    {
      type: "specialization",
      displayLabel: "Specialization",
      priority: 8,
      patterns: {
        label: /\b(specialization|specialisation|concentration|stream)\b/i,
        name: /\b(specialization|stream)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "collegeName",
      displayLabel: "College Name",
      priority: 8,
      patterns: {
        label: /\b(college\s*name|institute\s*name)\b/i,
        name: /\b(college\s*name)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "universityName",
      displayLabel: "University Name",
      priority: 8,
      patterns: {
        label: /\b(university\s*name)\b/i,
        name: /\b(university\s*name)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "educationStartYear",
      displayLabel: "Education Start Year",
      priority: 8,
      patterns: {
        label: /\b(education\s*start\s*year|enrollment\s*year|admission\s*year)\b/i,
        name: /\b(edu\s*start\s*year|education\s*start\s*year)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "cgpa",
      displayLabel: "CGPA / GPA",
      priority: 9,
      patterns: {
        label: /\b(cgpa|gpa|grade\s*point\s*average)\b/i,
        placeholder: /\b(cgpa|gpa)\b/i,
        name: /\b(cgpa|gpa)\b/i,
        id: /\b(cgpa|gpa)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.89, id: 0.85 }
    },
    {
      type: "percentage",
      displayLabel: "Percentage",
      priority: 9,
      patterns: {
        label: /\b(percentage|marks\s*%|aggregate\s*%)\b/i,
        name: /\b(percentage|marks\s*percentage)\b/i,
        id: /\b(percentage)\b/i
      },
      weights: { label: 0.92, name: 0.88, id: 0.84 }
    },
    {
      type: "academicProjects",
      displayLabel: "Academic Projects",
      priority: 9,
      patterns: {
        label: /\b(academic\s*projects?|capstone\s*project)\b/i,
        name: /\b(academic\s*projects)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "certifications",
      displayLabel: "Certifications",
      priority: 9,
      patterns: {
        label: /\b(certifications?|certificates?|licenses?)\b/i,
        name: /\b(certifications?|certificates?)\b/i,
        id: /\b(certifications?)\b/i
      },
      weights: { label: 0.92, name: 0.88, id: 0.84 }
    },
    {
      type: "primarySkills",
      displayLabel: "Primary Skills",
      priority: 9,
      patterns: {
        label: /\b(primary\s*skills?|core\s*skills?)\b/i,
        name: /\b(primary\s*skills?)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "secondarySkills",
      displayLabel: "Secondary Skills",
      priority: 9,
      patterns: {
        label: /\b(secondary\s*skills?)\b/i,
        name: /\b(secondary\s*skills?)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "programmingLanguages",
      displayLabel: "Programming Languages",
      priority: 9,
      patterns: {
        label: /\b(programming\s*languages?|coding\s*languages?)\b/i,
        name: /\b(programming\s*languages?)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "frameworks",
      displayLabel: "Frameworks",
      priority: 9,
      patterns: {
        label: /\b(frameworks?|libraries)\b/i,
        name: /\b(frameworks?)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "testingTools",
      displayLabel: "Testing Tools",
      priority: 9,
      patterns: {
        label: /\b(testing\s*tools?|qa\s*tools?)\b/i,
        name: /\b(testing\s*tools?)\b/i
      },
      weights: { label: 0.93, name: 0.88 },
      blocklist: /\b(automation|api)\b/i
    },
    {
      type: "automationTestingTools",
      displayLabel: "Automation Testing Tools",
      priority: 10,
      patterns: {
        label: /\b(automation\s*testing\s*tools?|test\s*automation\s*tools?)\b/i,
        name: /\b(automation\s*testing\s*tools?)\b/i
      },
      weights: { label: 0.94, name: 0.89 }
    },
    {
      type: "apiTestingTools",
      displayLabel: "API Testing Tools",
      priority: 10,
      patterns: {
        label: /\b(api\s*testing\s*tools?)\b/i,
        name: /\b(api\s*testing\s*tools?)\b/i
      },
      weights: { label: 0.94, name: 0.89 }
    },
    {
      type: "databaseSkills",
      displayLabel: "Database Skills",
      priority: 9,
      patterns: {
        label: /\b(database\s*skills?|databases?)\b/i,
        name: /\b(database\s*skills?)\b/i
      },
      weights: { label: 0.92, name: 0.88 }
    },
    {
      type: "manualTestingExperience",
      displayLabel: "Manual Testing Experience",
      priority: 10,
      patterns: { label: /\b(manual\s*testing\s*experience)\b/i, name: /\b(manual\s*testing\s*exp)\b/i },
      weights: { label: 0.94, name: 0.89 }
    },
    {
      type: "automationTestingExperience",
      displayLabel: "Automation Testing Experience",
      priority: 10,
      patterns: { label: /\b(automation\s*testing\s*experience)\b/i, name: /\b(automation\s*testing\s*exp)\b/i },
      weights: { label: 0.94, name: 0.89 }
    },
    {
      type: "apiTestingExperience",
      displayLabel: "API Testing Experience",
      priority: 10,
      patterns: { label: /\b(api\s*testing\s*experience)\b/i, name: /\b(api\s*testing\s*exp)\b/i },
      weights: { label: 0.94, name: 0.89 }
    },
    {
      type: "seleniumExperience",
      displayLabel: "Selenium Experience",
      priority: 10,
      patterns: { label: /\b(selenium\s*experience|years.*selenium)\b/i, name: /\b(selenium\s*exp)\b/i },
      weights: { label: 0.94, name: 0.89 }
    },
    {
      type: "playwrightExperience",
      displayLabel: "Playwright Experience",
      priority: 10,
      patterns: { label: /\b(playwright\s*experience|years.*playwright)\b/i, name: /\b(playwright\s*exp)\b/i },
      weights: { label: 0.94, name: 0.89 }
    },
    {
      type: "cypressExperience",
      displayLabel: "Cypress Experience",
      priority: 10,
      patterns: { label: /\b(cypress\s*experience|years.*cypress)\b/i, name: /\b(cypress\s*exp)\b/i },
      weights: { label: 0.94, name: 0.89 }
    },
    {
      type: "sqlExperience",
      displayLabel: "SQL Experience",
      priority: 10,
      patterns: { label: /\b(sql\s*experience|years.*sql)\b/i, name: /\b(sql\s*exp)\b/i },
      weights: { label: 0.94, name: 0.89 }
    },
    {
      type: "skillSummary",
      displayLabel: "Skill Summary",
      priority: 9,
      patterns: { label: /\b(skill\s*summary|skills\s*summary)\b/i, name: /\b(skill\s*summary)\b/i },
      weights: { label: 0.92, name: 0.87 }
    },
    // ── 30. Online, Preferences & Work Authorization Rules ──────────────────
    {
      type: "personalWebsite",
      displayLabel: "Personal Website",
      priority: 9,
      patterns: {
        label: /\b(personal\s*website)\b/i,
        placeholder: /\b(personal\s*website)\b/i,
        name: /\b(personal\s*website)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.88 }
    },
    {
      type: "preferredJobRole",
      displayLabel: "Preferred Job Role",
      priority: 9,
      patterns: {
        label: /\b(preferred\s*(job\s*)?(role|title)|desired\s*(job\s*)?(role|title))\b/i,
        name: /\b(preferred\s*(role|title))\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "preferredLocation",
      displayLabel: "Preferred Job Location",
      priority: 9,
      patterns: {
        label: /\b(preferred\s*(job\s*)?locations?)\b/i,
        name: /\b(preferred\s*locations?)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "willingToRelocate",
      displayLabel: "Willing to Relocate",
      priority: 9,
      patterns: {
        label: /\b(willing\s*to\s*relocate|open\s*to\s*relocation|relocate)\b/i,
        name: /\b(willing\s*to\s*relocate|relocate)\b/i,
        id: /\b(willing\s*to\s*relocate|relocate)\b/i
      },
      weights: { label: 0.93, name: 0.89, id: 0.85 }
    },
    {
      type: "openToRemote",
      displayLabel: "Open to Remote",
      priority: 9,
      patterns: {
        label: /\b(open\s*to\s*remote|remote\s*work\s*preference)\b/i,
        name: /\b(open\s*to\s*remote)\b/i
      },
      weights: { label: 0.92, name: 0.88 }
    },
    {
      type: "preferredWorkMode",
      displayLabel: "Preferred Work Mode",
      priority: 9,
      patterns: {
        label: /\b(preferred\s*work\s*mode|work\s*mode|remote\s*\/?\s*hybrid|work\s*arrangement)\b/i,
        name: /\b(preferred\s*work\s*mode|work\s*mode)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "preferredShift",
      displayLabel: "Preferred Shift",
      priority: 9,
      patterns: {
        label: /\b(preferred\s*shift|shift\s*preference|work\s*shift)\b/i,
        name: /\b(preferred\s*shift|shift)\b/i
      },
      weights: { label: 0.92, name: 0.87 },
      blocklist: /\bnight\b/i
    },
    {
      type: "willingToWorkNightShifts",
      displayLabel: "Willing to Work Night Shifts",
      priority: 10,
      patterns: {
        label: /\b(willing\s*to\s*work\s*night\s*shifts?|night\s*shifts?|rotational\s*shifts?)\b/i,
        name: /\b(night\s*shifts?)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "willingToTravel",
      displayLabel: "Willing to Travel",
      priority: 9,
      patterns: {
        label: /\b(willing\s*to\s*travel|travel\s*requirement)\b/i,
        name: /\b(willing\s*to\s*travel)\b/i
      },
      weights: { label: 0.92, name: 0.88 }
    },
    {
      type: "interviewAvailability",
      displayLabel: "Interview Availability",
      priority: 9,
      patterns: {
        label: /\b(interview\s*availability|available\s*for\s*interview)\b/i,
        name: /\b(interview\s*availability)\b/i
      },
      weights: { label: 0.92, name: 0.88 }
    },
    {
      type: "authorizedToWork",
      displayLabel: "Authorized to Work",
      priority: 9,
      patterns: {
        label: /\b(legally\s*authorized\s*to\s*work|are\s*you\s*authorized\s*to\s*work)\b/i,
        name: /\b(authorized\s*to\s*work)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "visaStatus",
      displayLabel: "Visa Status",
      priority: 9,
      patterns: {
        label: /\b(visa\s*status|current\s*visa|immigration\s*status)\b/i,
        name: /\b(visa\s*status)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "requiresSponsorship",
      displayLabel: "Require Visa Sponsorship",
      priority: 10,
      patterns: {
        label: /\b(require\s*(visa\s*)?sponsorship|need\s*(visa\s*)?sponsorship|will\s*you\s*(now\s*or\s*in\s*the\s*future\s*)?require\s*sponsorship)\b/i,
        name: /\b(requires?\s*sponsorship|visa\s*sponsorship|sponsorship)\b/i,
        id: /\b(requires?\s*sponsorship|sponsorship)\b/i
      },
      weights: { label: 0.94, name: 0.89, id: 0.84 }
    },
    {
      type: "validPassport",
      displayLabel: "Valid Passport",
      priority: 9,
      requiresPersonalDemographics: true,
      patterns: {
        label: /\b(valid\s*passport|do\s*you\s*have\s*a\s*passport)\b/i,
        name: /\b(valid\s*passport|has\s*passport)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    {
      type: "backgroundVerification",
      displayLabel: "Background Verification",
      priority: 9,
      patterns: {
        label: /\b(background\s*(verification|check)|willing\s*to\s*undergo\s*background)\b/i,
        name: /\b(background\s*(verification|check))\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    },
    // ── 31. Application & HR Screening Questions ────────────────────────────
    {
      type: "tellMeAboutYourself",
      displayLabel: "Tell Me About Yourself",
      priority: 9,
      patterns: {
        label: /\b(tell\s*me\s*about\s*yourself|introduce\s*yourself)\b/i,
        placeholder: /\b(tell\s*me\s*about\s*yourself|introduce\s*yourself)\b/i,
        name: /\b(tell\s*me\s*about\s*yourself)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.88 },
      blocklist: /\bwhy\s*(you'?d|do\s*you)\s*(like\s*to\s*join|want\s*to\s*work)\b/i
    },
    {
      type: "professionalSummary",
      displayLabel: "Professional Summary",
      priority: 9,
      patterns: {
        label: /\b(professional\s*summary|executive\s*summary|career\s*summary)\b/i,
        placeholder: /\b(professional\s*summary)\b/i,
        name: /\b(professional\s*summary)\b/i
      },
      weights: { label: 0.93, placeholder: 0.91, name: 0.87 }
    },
    {
      type: "careerObjective",
      displayLabel: "Career Objective",
      priority: 9,
      patterns: {
        label: /\b(career\s*objective|objective)\b/i,
        name: /\b(career\s*objective|objective)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "whyShouldWeHireYou",
      displayLabel: "Why Should We Hire You?",
      priority: 10,
      patterns: {
        label: /\b(why\s*should\s*we\s*hire\s*you|why\s*are\s*you\s*a\s*good\s*fit|why\s*should\s*we\s*select\s*you|what\s*makes\s*you\s*(the\s*)?right\s*candidate|why\s*are\s*you\s*suitable)\b/i,
        placeholder: /\b(why\s*should\s*we\s*hire\s*you|why\s*are\s*you\s*a\s*good\s*fit|right\s*candidate)\b/i,
        name: /\b(why\s*hire\s*you|why\s*good\s*fit)\b/i
      },
      weights: { label: 0.95, placeholder: 0.93, name: 0.88 },
      fuzzyAliases: [
        "why are you a good fit",
        "why should we select you",
        "what makes you the right candidate",
        "why are you suitable for this position"
      ]
    },
    {
      type: "whyInterestedInRole",
      displayLabel: "Why Interested in This Role?",
      priority: 10,
      patterns: {
        label: /\b(why\s*are\s*you\s*interested\s*in\s*this\s*(role|position|job)|interest\s*in\s*this\s*role)\b/i,
        name: /\b(why\s*interested)\b/i
      },
      weights: { label: 0.94, name: 0.87 }
    },
    {
      type: "whyJoinCompany",
      displayLabel: "Why Join Our Company?",
      priority: 10,
      patterns: {
        label: /\b(why\s*do\s*you\s*want\s*to\s*join\s*(our|this|the)?\s*company|why\s*this\s*company)\b/i,
        name: /\b(why\s*join\s*company|why\s*our\s*company)\b/i
      },
      weights: { label: 0.94, name: 0.87 }
    },
    {
      type: "whyLookingForChange",
      displayLabel: "Why Looking for a Job Change?",
      priority: 10,
      patterns: {
        label: /\b(why\s*(are\s*you\s*)?(looking\s*for|seeking)\s*a?\s*(job\s*)?change|reason\s*for\s*(job\s*)?(change|leaving))\b/i,
        name: /\b(reason\s*for\s*change|why\s*job\s*change)\b/i
      },
      weights: { label: 0.94, name: 0.88 }
    },
    {
      type: "strengths",
      displayLabel: "Strengths",
      priority: 9,
      patterns: {
        label: /\b(what\s*are\s*your\s*strengths|key\s*strengths|your\s*strengths)\b/i,
        name: /\b(strengths)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "weaknesses",
      displayLabel: "Weaknesses",
      priority: 9,
      patterns: {
        label: /\b(what\s*are\s*your\s*weaknesses|areas?\s*(of|for)\s*improvement|your\s*weaknesses)\b/i,
        name: /\b(weaknesses)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "careerGoals",
      displayLabel: "Career Goals",
      priority: 9,
      patterns: {
        label: /\b(career\s*goals|future\s*goals|where\s*do\s*you\s*see\s*yourself)\b/i,
        name: /\b(career\s*goals)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "greatestAchievement",
      displayLabel: "Greatest Achievement",
      priority: 9,
      patterns: {
        label: /\b(greatest\s*achievement|proudest\s*achievement|key\s*achievements?)\b/i,
        name: /\b(greatest\s*achievement)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "relevantProjectExperience",
      displayLabel: "Relevant Project Experience",
      priority: 9,
      patterns: {
        label: /\b(relevant\s*project\s*experience|describe\s*a\s*project|key\s*projects?)\b/i,
        name: /\b(project\s*experience)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "problemSolvingExperience",
      displayLabel: "Problem-Solving Experience",
      priority: 9,
      patterns: {
        label: /\b(problem[\s-]*solving\s*experience|challenging\s*problem|difficult\s*bug)\b/i,
        name: /\b(problem\s*solving)\b/i
      },
      weights: { label: 0.92, name: 0.87 }
    },
    {
      type: "additionalInformation",
      displayLabel: "Additional Information",
      priority: 8,
      patterns: {
        label: /\b(additional\s*information|anything\s*else|other\s*comments|additional\s*notes)\b/i,
        name: /\b(additional\s*info(rmation)?|comments)\b/i
      },
      weights: { label: 0.9, name: 0.84 }
    },
    {
      type: "coverLetter",
      displayLabel: "Cover Letter",
      priority: 9,
      patterns: {
        label: /\b(cover\s*letter)\b/i,
        placeholder: /\b(cover\s*letter)\b/i,
        name: /\b(cover\s*letter)\b/i,
        id: /\b(cover\s*letter)\b/i
      },
      weights: { label: 0.94, placeholder: 0.92, name: 0.88, id: 0.84 }
    },
    {
      type: "recruiterMessage",
      displayLabel: "Message to Recruiter",
      priority: 9,
      patterns: {
        label: /\b(message\s*to\s*(the\s*)?(recruiter|hiring\s*manager)|note\s*to\s*hiring\s*team)\b/i,
        name: /\b(recruiter\s*message|hiring\s*manager\s*note)\b/i
      },
      weights: { label: 0.93, name: 0.88 }
    }
  ];
  var MIN_CONFIDENCE_THRESHOLD = 0.55;
  var AMBIGUITY_DELTA = 0.08;
  var STOP_WORDS = /* @__PURE__ */ new Set(["a", "an", "the", "your", "for", "to", "in", "of", "is", "are", "you", "do", "please", "enter"]);
  function tokenizeForFuzzy(text) {
    return normalizeFieldText(text).split(/\s+/).filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  }
  function computeTokenSimilarity(a, b) {
    const tokensA = new Set(tokenizeForFuzzy(a));
    const tokensB = new Set(tokenizeForFuzzy(b));
    if (tokensA.size === 0 || tokensB.size === 0) return 0;
    let overlap = 0;
    for (const t of tokensA) {
      if (tokensB.has(t)) overlap++;
    }
    return 2 * overlap / (tokensA.size + tokensB.size);
  }
  function scoreRule(rule, meta) {
    if (rule.blocklist && rule.blocklist.test(meta.combined)) return null;
    const signals = [
      ["inputType", meta.inputType],
      ["autocomplete", meta.autocompleteToken],
      ["label", meta.labelText],
      ["placeholder", meta.placeholderText],
      ["name", meta.nameAttr],
      ["id", meta.idAttr],
      ["context", meta.contextText]
    ];
    let maxWeight = 0;
    let extraWeightSum = 0;
    let matchCount = 0;
    let bestSignal = "combined";
    for (const [signalKey, signalValue] of signals) {
      const pattern = rule.patterns[signalKey];
      const weight = rule.weights[signalKey] ?? 0;
      if (!pattern || !signalValue) continue;
      if (pattern.test(signalValue)) {
        matchCount++;
        if (weight > maxWeight) {
          if (maxWeight > 0) extraWeightSum += maxWeight;
          maxWeight = weight;
          bestSignal = signalKey;
        } else {
          extraWeightSum += weight;
        }
      }
    }
    if (matchCount === 0 && rule.fuzzyAliases?.length) {
      const candidateTexts = [meta.labelText, meta.placeholderText].filter(Boolean);
      let bestSim = 0;
      let bestSig = "label";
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
          matchedSignal: bestSig
        };
      }
    }
    if (matchCount === 0) return null;
    const confidence = Math.min(0.99, Number((maxWeight + extraWeightSum * 0.04).toFixed(3)));
    return { rule, score: confidence, matchedSignal: bestSignal };
  }
  var BASE_UNSUPPORTED_INPUT_TYPES = /* @__PURE__ */ new Set([
    "hidden",
    "submit",
    "reset",
    "button",
    "file",
    "image",
    "range",
    "color",
    "password"
  ]);
  var HARD_BLOCKED_DEMOGRAPHIC_PATTERN = /\b(sexual\s*orientation|pronouns|race|ethnicity|hispanic|latino|veteran|military\s*status|religion|disability|handicap|caste|eeo|equal\s*opportunity|national\s*id|aadhaar|pan\s*number|ssn|social\s*security)\b/i;
  var OPT_IN_DEMOGRAPHIC_PATTERN = /\b(age|gender|sex|marital\s*status|dob|date\s*of\s*birth|birth\s*date|nationality|citizenship|passport)\b/i;
  var NON_CANDIDATE_PERSON_PATTERN = /\b(reference|emergency\s*contact|referee|guardian|nominee|manager\s*name|supervisor)\b/i;
  var CAPTCHA_OR_BOT_PATTERN = /\b(captcha|recaptcha|hcaptcha|turnstile|bot\s*check|verification\s*code)\b/i;
  function shouldSkipElement(meta, options = {}) {
    if (BASE_UNSUPPORTED_INPUT_TYPES.has(meta.inputType)) return true;
    if (!options.allowRadioCheckbox && (meta.inputType === "checkbox" || meta.inputType === "radio")) {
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
  function classifyFormField(el, options = {}) {
    const meta = extractFieldMetadata(el);
    if (shouldSkipElement(meta, options)) return null;
    const scores = [];
    for (const rule of DETECTION_RULES) {
      if (rule.requiresPersonalDemographics && !options.allowPersonalDemographics) {
        continue;
      }
      const result = scoreRule(rule, meta);
      if (result) scores.push(result);
    }
    if (scores.length === 0) return null;
    scores.sort(
      (a, b) => b.score !== a.score ? b.score - a.score : b.rule.priority - a.rule.priority
    );
    const winner = scores[0];
    if (winner.score < MIN_CONFIDENCE_THRESHOLD) return null;
    const runnerUp = scores[1];
    const ambiguous = runnerUp !== void 0 && runnerUp.score >= MIN_CONFIDENCE_THRESHOLD && winner.score - runnerUp.score < AMBIGUITY_DELTA;
    return {
      type: winner.rule.type,
      label: winner.rule.displayLabel,
      confidence: winner.score,
      ambiguous,
      matchedSignal: winner.matchedSignal
    };
  }
  function queryFormControlsIncludingShadowDom(root) {
    const collected = [];
    const seen = /* @__PURE__ */ new Set();
    const collectFromRoot = (node) => {
      const direct = Array.from(
        node.querySelectorAll?.(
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
      const allEls = Array.from(node.querySelectorAll?.("*") ?? []);
      for (const host of allEls) {
        if (host.id === "applymate-extension-root") continue;
        const sr = host.shadowRoot;
        if (sr) {
          collectFromRoot(sr);
        }
      }
    };
    collectFromRoot(root);
    return collected;
  }
  function classifyAllFields(root = typeof document !== "undefined" ? document : {}) {
    const selector = "input, textarea, select";
    const elements = Array.from(
      root.querySelectorAll?.(selector) ?? []
    );
    const results = [];
    const seenTypes = /* @__PURE__ */ new Map();
    for (const el of elements) {
      if (typeof el.closest === "function" && el.closest("#applymate-extension-root")) continue;
      const classification = classifyFormField(el);
      if (!classification) continue;
      const existingIdx = seenTypes.get(classification.type);
      if (existingIdx !== void 0) {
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

  // extension/src/detector.ts
  var PLATFORM_PATTERNS = [
    {
      platform: "Greenhouse",
      match: (url, host) => host.includes("greenhouse.io") || host.includes("grnh.se") || url.includes("gh_jid=") || Boolean(typeof document !== "undefined" && document.querySelector("#application_form, [data-qa='greenhouse-form']"))
    },
    {
      platform: "Lever",
      match: (url, host) => host.includes("lever.co") || url.includes("lever.co/") || Boolean(typeof document !== "undefined" && document.querySelector(".application-form, form[action*='lever.co']"))
    },
    {
      platform: "Workday",
      match: (url, host) => host.includes("myworkdayjobs.com") || host.includes("workday.com") || url.includes("/job/") || Boolean(typeof document !== "undefined" && document.querySelector("[data-automation-id='job-posting-details'], [data-automation-id='applyButton']"))
    },
    {
      platform: "Ashby",
      match: (url, host) => host.includes("ashbyhq.com") || url.includes("ashbyhq.com/") || Boolean(typeof document !== "undefined" && document.querySelector("[data-ashby-job-application-form]"))
    },
    {
      platform: "LinkedIn",
      match: (url, host) => host.includes("linkedin.com") && (url.includes("/jobs/") || typeof window !== "undefined" && window.location.pathname.includes("/jobs/"))
    },
    {
      platform: "Indeed",
      match: (_url, host) => host.includes("indeed.com")
    },
    {
      platform: "Naukri",
      match: (_url, host) => host.includes("naukri.com")
    },
    {
      platform: "SmartRecruiters",
      match: (url, host) => host.includes("smartrecruiters.com") || Boolean(typeof document !== "undefined" && document.querySelector("form[action*='smartrecruiters']"))
    },
    // ── Indian job portals & career sites ───────────────────────────────────
    {
      platform: "Generic Application",
      match: (_url, host) => host.includes("creditsamadhaan.com") || host.includes("internshala.com") || host.includes("unstop.com") || host.includes("cutshort.io") || host.includes("hirist.tech") || host.includes("foundit.in") || host.includes("apna.co") || (host.includes("angellist.com") || host.includes("wellfound.com")) || Boolean(
        typeof document !== "undefined" && document.querySelector(
          "form[action*='/apply'], form[action*='/careers'], form[action*='/jobs']"
        )
      )
    }
  ];
  function detectJobPlatform(urlStr = typeof location !== "undefined" ? location.href : "", host = typeof location !== "undefined" ? location.hostname : "") {
    for (const item of PLATFORM_PATTERNS) {
      if (item.match(urlStr, host)) {
        return item.platform;
      }
    }
    const lowerUrl = urlStr.toLowerCase();
    const lowerTitle = typeof document !== "undefined" ? document.title.toLowerCase() : "";
    const jobKeywords = ["/careers", "/jobs", "/apply", "job-application", "job_post", "openings", "positions"];
    if (jobKeywords.some((kw) => lowerUrl.includes(kw)) || lowerTitle.includes("apply") || lowerTitle.includes("career")) {
      return "Generic Application";
    }
    if (host === "localhost" || host === "127.0.0.1") {
      return "Generic Application";
    }
    return "None";
  }
  function detectApplicationForm() {
    const platform = typeof location !== "undefined" ? detectJobPlatform(location.href, location.hostname) : "None";
    if (typeof document === "undefined") {
      return {
        detected: false,
        platform,
        fieldsCount: 0,
        hasResumeUpload: false,
        detectedFields: [],
        classifiedTypes: [],
        confidence: "none"
      };
    }
    const detectedLabels = /* @__PURE__ */ new Set();
    const classifiedTypes = /* @__PURE__ */ new Set();
    let hasResumeUpload = false;
    const inputs = Array.from(
      document.querySelectorAll(
        "input, textarea, select"
      )
    );
    let fieldsCount = 0;
    for (const el of inputs) {
      if (el.type === "hidden" || el.type === "submit" || el.type === "button" || el.type === "reset" || el.disabled || el.closest("#applymate-extension-root")) {
        continue;
      }
      fieldsCount++;
      if (el.type === "file") {
        hasResumeUpload = true;
        detectedLabels.add("Resume / CV File");
        continue;
      }
      const classified = classifyFormField(el);
      if (classified) {
        detectedLabels.add(classified.label);
        classifiedTypes.add(classified.type);
        if (classified.type === "resumeLink") {
          hasResumeUpload = true;
        }
      }
    }
    const labelsArray = Array.from(detectedLabels);
    const typesArray = Array.from(classifiedTypes);
    const coreFieldsFound = typesArray.includes("email") || typesArray.includes("phone") || typesArray.includes("fullName") || typesArray.includes("firstName") || typesArray.includes("resumeLink") || hasResumeUpload;
    const isKnownJobPlatform = platform !== "None";
    const hasMultipleFields = typesArray.length >= 2 || typesArray.length >= 1 && hasResumeUpload;
    const detected = isKnownJobPlatform && fieldsCount > 0 || coreFieldsFound && hasMultipleFields;
    let confidence = "none";
    if (detected && typesArray.length >= 3) {
      confidence = "high";
    } else if (detected) {
      confidence = "medium";
    } else if (typesArray.length > 0) {
      confidence = "low";
    }
    return {
      detected,
      platform: detected && platform === "None" ? "Generic Application" : platform,
      fieldsCount,
      hasResumeUpload,
      detectedFields: labelsArray,
      classifiedTypes: typesArray,
      confidence
    };
  }
  function isSupportedJobSite(urlStr = typeof location !== "undefined" ? location.href : "", host = typeof location !== "undefined" ? location.hostname : "") {
    if (host === "localhost" || host === "127.0.0.1") return true;
    if (detectJobPlatform(urlStr, host) !== "None") return true;
    const form = detectApplicationForm();
    return form.detected;
  }

  // extension/analyzer/jobAnalyzer.ts
  function normalizeJobText(raw) {
    if (!raw) return "";
    return raw.replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\u00A0/g, " ").replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  var NOISE_SELECTOR = "nav, header, footer, aside, script, style, noscript, [role='navigation'], [aria-hidden='true'], .similar-jobs, .related-jobs, .cookie-banner";
  function extractCleanText(el) {
    if (!el) return "";
    if (typeof el.cloneNode === "function") {
      const clone = el.cloneNode(true);
      clone.querySelectorAll?.(NOISE_SELECTOR).forEach((n) => n.parentNode?.removeChild(n));
      return normalizeJobText(clone.textContent ?? "");
    }
    return normalizeJobText(el.textContent ?? "");
  }
  var JOB_EXTRACTION_ADAPTERS = {
    LinkedIn: {
      platform: "LinkedIn",
      titleSelectors: [
        ".job-details-jobs-unified-top-card__job-title h1",
        ".job-details-jobs-unified-top-card__job-title",
        ".jobs-unified-top-card__job-title",
        "h1"
      ],
      companySelectors: [
        ".job-details-jobs-unified-top-card__company-name a",
        ".job-details-jobs-unified-top-card__company-name",
        ".jobs-unified-top-card__company-name"
      ],
      locationSelectors: [
        ".job-details-jobs-unified-top-card__primary-description-container .tvm__text",
        ".jobs-unified-top-card__bullet"
      ],
      employmentTypeSelectors: [
        ".job-details-jobs-unified-top-card__job-insight",
        ".jobs-unified-top-card__job-insight"
      ],
      descriptionSelectors: [
        ".jobs-description__content",
        ".jobs-description-content__text",
        "#job-details"
      ]
    },
    Naukri: {
      platform: "Naukri",
      titleSelectors: [".jd-header-title", "h1.jd-header-title", "h1"],
      companySelectors: [".jd-header-comp-name a", ".jd-header-comp-name"],
      locationSelectors: [".location", ".loc a", "[class*='location']"],
      employmentTypeSelectors: [".employment-type", ".other-details"],
      descriptionSelectors: [".job-desc", ".dang-inner-html", "section.job-desc"]
    },
    Indeed: {
      platform: "Indeed",
      titleSelectors: [
        "[data-testid='jobsearch-JobInfoHeader-title']",
        "h1.jobsearch-JobInfoHeader-title",
        "h1"
      ],
      companySelectors: [
        "[data-testid='inlineHeader-companyName'] a",
        "[data-testid='inlineHeader-companyName']",
        "[data-company-name='true']"
      ],
      locationSelectors: [
        "[data-testid='inlineHeader-companyLocation']",
        "[data-testid='job-location']"
      ],
      employmentTypeSelectors: [
        "[data-testid='jobsearch-OtherJobDetailsContainer']",
        "#salaryInfoAndJobType"
      ],
      descriptionSelectors: ["#jobDescriptionText", ".jobsearch-jobDescriptionText"]
    },
    Greenhouse: {
      platform: "Greenhouse",
      titleSelectors: [".app-title", "h1.app-title", "h1"],
      companySelectors: [".company-name", "span.company-name"],
      locationSelectors: [".location", "div.location"],
      employmentTypeSelectors: [".employment-type"],
      descriptionSelectors: ["#content", "#main .body", ".job-post-content"]
    },
    Lever: {
      platform: "Lever",
      titleSelectors: [".posting-headline h2", ".posting-headline h1", "h1"],
      companySelectors: [".main-header-logo img[alt]", "meta[property='og:site_name']"],
      locationSelectors: [".posting-categories .location"],
      employmentTypeSelectors: [".posting-categories .commitment"],
      descriptionSelectors: [".section-wrapper.page-full-width", ".posting-requirements", "main"]
    },
    Workday: {
      platform: "Workday",
      titleSelectors: ["[data-automation-id='jobPostingHeader'] h2", "h2[data-automation-id='jobPostingTitle']", "h1"],
      companySelectors: ["meta[property='og:site_name']"],
      locationSelectors: ["[data-automation-id='locations'] dd", "[data-automation-id='locations']"],
      employmentTypeSelectors: ["[data-automation-id='time'] dd", "[data-automation-id='time']"],
      descriptionSelectors: ["[data-automation-id='jobPostingDescription']"]
    },
    SmartRecruiters: {
      platform: "SmartRecruiters",
      titleSelectors: ["h1.job-title", "[data-test='job-title']", "h1"],
      companySelectors: [".company-name", "[data-test='company-name']"],
      locationSelectors: [".job-location", "[data-test='job-location']"],
      employmentTypeSelectors: [".employment-type", "[data-test='employment-type']"],
      descriptionSelectors: [".job-sections", "[data-test='job-description']", "main"]
    }
  };
  function queryFirstText(doc, selectors) {
    for (const sel of selectors) {
      try {
        const el = doc.querySelector?.(sel);
        if (!el) continue;
        if (el.tagName?.toUpperCase() === "META") {
          const content = el.getAttribute("content") ?? "";
          if (content.trim()) return normalizeJobText(content);
        }
        if (el.tagName?.toUpperCase() === "IMG") {
          const alt = el.getAttribute("alt") ?? "";
          if (alt.trim()) return normalizeJobText(alt);
        }
        const txt = normalizeJobText(el.textContent ?? "");
        if (txt) return txt;
      } catch {
      }
    }
    return "";
  }
  var TECHNICAL_SKILLS = [
    { canonical: "TypeScript", pattern: /\btypescript\b/i },
    { canonical: "JavaScript", pattern: /\b(javascript|ecmascript)\b/i },
    { canonical: "React.js", pattern: /\breact(\.js|js)?\b/i },
    { canonical: "React Testing Library", pattern: /\breact\s*testing\s*library\b/i },
    { canonical: "Next.js", pattern: /\bnext(\.js|js)\b/i },
    { canonical: "Node.js", pattern: /\bnode(\.js|js)\b/i },
    { canonical: "Express.js", pattern: /\bexpress(\.js|js)?\b/i },
    { canonical: "Playwright", pattern: /\bplaywright\b/i },
    { canonical: "Selenium WebDriver", pattern: /\bselenium(\s*webdriver)?\b/i },
    { canonical: "Cypress", pattern: /\bcypress\b/i },
    { canonical: "Jest", pattern: /\bjest\b/i },
    { canonical: "C++", pattern: /\bc\+\+/i },
    { canonical: "Python", pattern: /\bpython\b/i },
    { canonical: "Java", pattern: /\bjava\b(?!script)/i },
    { canonical: "Go", pattern: /\bgolang\b/i },
    { canonical: "REST APIs", pattern: /\brest(\s*apis?|ful\s*apis?)\b/i },
    { canonical: "GraphQL", pattern: /\bgraphql\b/i },
    { canonical: "Postman", pattern: /\bpostman\b/i },
    { canonical: "MongoDB", pattern: /\bmongodb\b/i },
    { canonical: "PostgreSQL", pattern: /\bpostgres(ql)?\b/i },
    { canonical: "MySQL", pattern: /\bmysql\b/i },
    { canonical: "SQL", pattern: /\bsql\b/i },
    { canonical: "Firebase", pattern: /\bfirebase\b/i },
    { canonical: "Git", pattern: /\bgit\b(?!hub)/i },
    { canonical: "GitHub", pattern: /\bgithub\b/i },
    { canonical: "CI/CD", pattern: /\bci\s*\/\s*cd\b/i },
    { canonical: "Docker", pattern: /\bdocker\b/i },
    { canonical: "Kubernetes", pattern: /\bkubernetes\b/i },
    { canonical: "AWS", pattern: /\baws\b|amazon\s*web\s*services/i },
    { canonical: "HTML", pattern: /\bhtml5?\b/i },
    { canonical: "CSS", pattern: /\bcss3?\b/i },
    { canonical: "Tailwind CSS", pattern: /\btailwind(\s*css)?\b/i },
    { canonical: "Agile/Scrum", pattern: /\b(agile|scrum)\b/i },
    { canonical: "Test Automation", pattern: /\btest\s*automation\b/i },
    { canonical: "Regression Testing", pattern: /\bregression\s*testing\b/i },
    { canonical: "API Testing", pattern: /\bapi\s*testing\b/i }
  ];
  function matchSkillsInText(text) {
    const found = [];
    for (const skill of TECHNICAL_SKILLS) {
      if (skill.pattern.test(text) && !found.includes(skill.canonical)) {
        found.push(skill.canonical);
      }
    }
    return found;
  }
  function extractSkillsFromDescription(description) {
    if (!description) return { requiredSkills: [], preferredSkills: [] };
    const preferredMarker = /(?:^|\n|\.\s+)\s*(?:preferred\s*(?:qualifications|skills|requirements)?|nice\s*to\s*have|bonus(?:\s*points)?|good\s*to\s*have|plus)\s*:?\s*(?:\n|\s+)/i;
    const match = preferredMarker.exec(description);
    if (!match) {
      return {
        requiredSkills: matchSkillsInText(description),
        preferredSkills: []
      };
    }
    const requiredSection = description.slice(0, match.index);
    const preferredSection = description.slice(match.index);
    const requiredSkills = matchSkillsInText(requiredSection);
    const preferredSkills = matchSkillsInText(preferredSection).filter(
      (s) => !requiredSkills.includes(s)
    );
    return { requiredSkills, preferredSkills };
  }
  function extractExperienceRequirement(text) {
    if (!text) return "";
    const rangeMatch = text.match(
      /\b(\d+\s*[-–to]+\s*\d+\s*(?:years?|yrs?))(?:\s*of\s*experience)?\b/i
    );
    if (rangeMatch) return normalizeJobText(rangeMatch[1]);
    const plusMatch = text.match(
      /\b(\d+\s*\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:relevant\s*|work\s*)?experience)\b/i
    );
    if (plusMatch) return normalizeJobText(plusMatch[1]);
    if (/\b(fresher|entry[\s-]level|0\s*[-–]\s*1\s*years?)\b/i.test(text)) {
      return "Fresher / Entry-level";
    }
    return "";
  }
  function extractEmploymentType(text, hint2 = "") {
    const combined = `${hint2}
${text}`;
    if (/\bfull[\s-]?time\b/i.test(combined)) return "Full-time";
    if (/\bpart[\s-]?time\b/i.test(combined)) return "Part-time";
    if (/\bintern(ship)?\b/i.test(combined)) return "Internship";
    if (/\bcontract(or)?\b/i.test(combined)) return "Contract";
    if (/\bfreelance\b/i.test(combined)) return "Freelance";
    return "";
  }
  function readJsonLdJobPosting(doc) {
    try {
      const scripts = Array.from(
        doc.querySelectorAll?.("script[type='application/ld+json']") ?? []
      );
      for (const s of scripts) {
        const raw = s.textContent ?? "";
        if (!raw.includes("JobPosting")) continue;
        const parsed = JSON.parse(raw);
        const items = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of items) {
          if (item && item["@type"] === "JobPosting") {
            const org = item.hiringOrganization;
            const loc = item.jobLocation;
            const city = loc?.address?.addressLocality ?? "";
            const country = loc?.address?.addressCountry ?? "";
            return {
              title: typeof item.title === "string" ? item.title : void 0,
              company: typeof org?.name === "string" ? org.name : void 0,
              location: [city, country].filter(Boolean).join(", ") || void 0,
              employmentType: typeof item.employmentType === "string" ? item.employmentType : void 0,
              description: typeof item.description === "string" ? normalizeJobText(item.description.replace(/<[^>]+>/g, " ")) : void 0
            };
          }
        }
      }
    } catch {
    }
    return {};
  }
  function extractGenericTitle(doc) {
    const h1 = queryFirstText(doc, ["main h1", "article h1", "h1"]);
    if (h1) return h1;
    const ogTitle = queryFirstText(doc, ["meta[property='og:title']"]);
    if (ogTitle) return ogTitle;
    return normalizeJobText(doc.title ?? "");
  }
  function extractGenericCompany(doc, host) {
    const metaCompany = queryFirstText(doc, [
      "meta[property='og:site_name']",
      "[class*='company']",
      "[data-company]"
    ]);
    if (metaCompany) return metaCompany;
    if (host) {
      const clean = host.replace(/^www\./, "").split(".")[0];
      return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "";
    }
    return "";
  }
  function extractGenericDescription(doc) {
    const candidates = [
      "[class*='job-description']",
      "[id*='job-description']",
      "[class*='description']",
      "article",
      "main",
      "[role='main']"
    ];
    for (const sel of candidates) {
      try {
        const el = doc.querySelector?.(sel);
        const text = extractCleanText(el);
        if (text.length >= 60) return text;
      } catch {
      }
    }
    return extractCleanText(doc.body);
  }
  function analyzeJobPage(options = {}) {
    const doc = options.doc ?? (typeof document !== "undefined" ? document : {});
    const url = options.url ?? (typeof location !== "undefined" ? location.href : "");
    const host = options.host ?? (typeof location !== "undefined" ? location.hostname : "");
    const platform = options.platform ?? detectJobPlatform(url, host);
    const adapter = JOB_EXTRACTION_ADAPTERS[platform];
    const jsonLd = readJsonLdJobPosting(doc);
    const jobTitle = (adapter ? queryFirstText(doc, adapter.titleSelectors) : "") || jsonLd.title || extractGenericTitle(doc);
    const companyName = (adapter ? queryFirstText(doc, adapter.companySelectors) : "") || jsonLd.company || extractGenericCompany(doc, host);
    let jobDescription = "";
    if (adapter) {
      for (const sel of adapter.descriptionSelectors) {
        const el = doc.querySelector?.(sel);
        const txt = extractCleanText(el);
        if (txt.length >= 30) {
          jobDescription = txt;
          break;
        }
      }
    }
    if (!jobDescription) {
      jobDescription = jsonLd.description || extractGenericDescription(doc);
    }
    const locationHint = (adapter ? queryFirstText(doc, adapter.locationSelectors) : "") || jsonLd.location || queryFirstText(doc, ["[class*='location']", "[data-location]"]);
    const empHint = (adapter ? queryFirstText(doc, adapter.employmentTypeSelectors) : "") || jsonLd.employmentType || "";
    const { requiredSkills, preferredSkills } = extractSkillsFromDescription(jobDescription);
    const experienceRequired = extractExperienceRequirement(jobDescription);
    const employmentType = extractEmploymentType(jobDescription, empHint);
    return {
      companyName,
      jobTitle,
      jobDescription,
      requiredSkills,
      preferredSkills,
      experienceRequired,
      location: locationHint,
      employmentType,
      platform,
      sourceUrl: url,
      extractedAt: (/* @__PURE__ */ new Date()).toISOString(),
      usedManualSelection: false
    };
  }
  function analyzeSelectedText(selectedText, meta = {}) {
    const normalized = normalizeJobText(selectedText);
    const { requiredSkills, preferredSkills } = extractSkillsFromDescription(normalized);
    return {
      companyName: meta.companyName ?? "",
      jobTitle: meta.jobTitle ?? "",
      jobDescription: normalized,
      requiredSkills,
      preferredSkills,
      experienceRequired: extractExperienceRequirement(normalized),
      location: meta.location ?? "",
      employmentType: extractEmploymentType(normalized),
      platform: meta.platform ?? "Generic Application",
      sourceUrl: meta.url ?? "",
      extractedAt: (/* @__PURE__ */ new Date()).toISOString(),
      usedManualSelection: true
    };
  }

  // extension/src/dashboardUrl.ts
  var DEFAULT_DASHBOARD_URL = "http://localhost:3000";
  function getDashboardBaseUrl() {
    const configured = true ? "http://localhost:3000" : "";
    const cleaned = configured.trim().replace(/\/+$/, "");
    return cleaned || DEFAULT_DASHBOARD_URL;
  }
  function getDashboardPageUrl(routePath) {
    const normalized = routePath.startsWith("/") ? routePath : `/${routePath}`;
    return `${getDashboardBaseUrl()}${normalized}`;
  }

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

  // extension/autofill/siteAdapters.ts
  function hint(type, label, confidence = 0.94) {
    return {
      type,
      label,
      confidence,
      ambiguous: false,
      matchedSignal: "name"
    };
  }
  function attr(el, name) {
    return ((typeof el.getAttribute === "function" ? el.getAttribute(name) : null) ?? "").toLowerCase().trim();
  }
  var linkedInAdapter = {
    platform: "LinkedIn",
    isMultiStep: true,
    getFormRoot(doc) {
      return doc.querySelector(
        ".jobs-easy-apply-modal, [data-test-modal-id='easy-apply-modal'], [role='dialog']"
      ) ?? doc;
    },
    classifyElementHint(el) {
      const id = attr(el, "id");
      const name = attr(el, "name");
      const combined = `${id} ${name}`;
      if (combined.includes("phonenumber") || combined.includes("nationalnumber")) {
        return hint("phone", "Phone / Mobile Number", 0.95);
      }
      if (combined.includes("email")) {
        return hint("email", "Email Address", 0.96);
      }
      if (combined.includes("city") || combined.includes("location-geo")) {
        return hint("city", "City", 0.92);
      }
      return null;
    }
  };
  var naukriAdapter = {
    platform: "Naukri",
    isMultiStep: true,
    classifyElementHint(el) {
      const name = attr(el, "name");
      const id = attr(el, "id");
      const combined = `${name} ${id}`;
      if (/\b(totalexp|total_exp|experience)\b/i.test(combined)) {
        return hint("experience", "Work Experience", 0.93);
      }
      if (/\b(noticeperiod|notice_period)\b/i.test(combined)) {
        return hint("noticePeriod", "Notice Period", 0.93);
      }
      if (/\b(expectedctc|expected_ctc|expectedsalary)\b/i.test(combined)) {
        return hint("expectedSalary", "Expected Salary / CTC", 0.92);
      }
      if (/\b(currentlocation|curr_loc|city)\b/i.test(combined)) {
        return hint("city", "City", 0.92);
      }
      if (/\b(keyskills|key_skills)\b/i.test(combined)) {
        return hint("skills", "Skills / Technologies", 0.93);
      }
      return null;
    }
  };
  var indeedAdapter = {
    platform: "Indeed",
    isMultiStep: true,
    getFormRoot(doc) {
      return doc.querySelector(
        "#ia-container, [data-testid='ia-form'], main"
      ) ?? doc;
    },
    classifyElementHint(el) {
      const testId = attr(el, "data-testid");
      const name = attr(el, "name");
      const combined = `${testId} ${name}`;
      if (combined.includes("applicant.name") || combined.includes("input-applicant.name")) {
        return hint("fullName", "Full Name", 0.95);
      }
      if (combined.includes("applicant.firstname")) {
        return hint("firstName", "First Name", 0.95);
      }
      if (combined.includes("applicant.lastname")) {
        return hint("lastName", "Last Name", 0.95);
      }
      if (combined.includes("applicant.email")) {
        return hint("email", "Email Address", 0.96);
      }
      if (combined.includes("applicant.phonenumber")) {
        return hint("phone", "Phone / Mobile Number", 0.95);
      }
      if (combined.includes("applicant.location.city")) {
        return hint("city", "City", 0.94);
      }
      return null;
    }
  };
  var greenhouseAdapter = {
    platform: "Greenhouse",
    isMultiStep: false,
    getFormRoot(doc) {
      return doc.querySelector("#application_form, [data-qa='greenhouse-form']") ?? doc;
    },
    classifyElementHint(el) {
      const id = attr(el, "id");
      const name = attr(el, "name");
      if (id === "first_name" || name === "job_application[first_name]") {
        return hint("firstName", "First Name", 0.97);
      }
      if (id === "last_name" || name === "job_application[last_name]") {
        return hint("lastName", "Last Name", 0.97);
      }
      if (id === "email" || name === "job_application[email]") {
        return hint("email", "Email Address", 0.98);
      }
      if (id === "phone" || name === "job_application[phone]") {
        return hint("phone", "Phone / Mobile Number", 0.97);
      }
      if (id === "job_application_location" || name === "job_application[location]") {
        return hint("location", "Current Location", 0.94);
      }
      return null;
    }
  };
  var leverAdapter = {
    platform: "Lever",
    isMultiStep: false,
    getFormRoot(doc) {
      return doc.querySelector(".application-form, form[action*='lever.co']") ?? doc;
    },
    classifyElementHint(el) {
      const name = attr(el, "name");
      if (name === "name") return hint("fullName", "Full Name", 0.96);
      if (name === "email") return hint("email", "Email Address", 0.98);
      if (name === "phone") return hint("phone", "Phone / Mobile Number", 0.96);
      if (name === "org") return hint("currentCompany", "Current Company", 0.94);
      if (name === "location") return hint("location", "Current Location", 0.94);
      if (name === "urls[linkedin]") return hint("linkedin", "LinkedIn Profile URL", 0.97);
      if (name === "urls[github]") return hint("github", "GitHub Profile URL", 0.97);
      if (name === "urls[portfolio]" || name === "urls[website]") {
        return hint("portfolio", "Portfolio / Website", 0.95);
      }
      if (name === "comments") return hint("bio", "Bio / About Yourself", 0.9);
      return null;
    }
  };
  var workdayAdapter = {
    platform: "Workday",
    isMultiStep: true,
    classifyElementHint(el) {
      const autoId = attr(el, "data-automation-id");
      if (!autoId) return null;
      if (autoId.includes("firstname")) return hint("firstName", "First Name", 0.96);
      if (autoId.includes("lastname")) return hint("lastName", "Last Name", 0.96);
      if (autoId === "email") return hint("email", "Email Address", 0.98);
      if (autoId.includes("phone-number") || autoId.includes("phonenumber")) {
        return hint("phone", "Phone / Mobile Number", 0.96);
      }
      if (autoId.includes("addresssection_city") || autoId === "city") {
        return hint("city", "City", 0.95);
      }
      if (autoId.includes("postalcode")) return hint("postalCode", "Postal / Pin Code", 0.95);
      if (autoId.includes("country")) return hint("country", "Country", 0.94);
      if (autoId.includes("linkedin")) return hint("linkedin", "LinkedIn Profile URL", 0.95);
      if (autoId.includes("school")) return hint("educationSchool", "University / College", 0.93);
      if (autoId.includes("degree")) return hint("educationDegree", "Degree / Qualification", 0.93);
      return null;
    }
  };
  var smartRecruitersAdapter = {
    platform: "SmartRecruiters",
    isMultiStep: true,
    classifyElementHint(el) {
      const testAttr = attr(el, "data-test");
      const name = attr(el, "name");
      const combined = `${testAttr} ${name}`;
      if (combined.includes("first-name") || combined === "firstname") {
        return hint("firstName", "First Name", 0.96);
      }
      if (combined.includes("last-name") || combined === "lastname") {
        return hint("lastName", "Last Name", 0.96);
      }
      if (combined.includes("email")) return hint("email", "Email Address", 0.97);
      if (combined.includes("phone")) return hint("phone", "Phone / Mobile Number", 0.96);
      if (combined.includes("linkedin")) return hint("linkedin", "LinkedIn Profile URL", 0.95);
      if (combined.includes("website") || combined.includes("portfolio")) {
        return hint("portfolio", "Portfolio / Website", 0.93);
      }
      return null;
    }
  };
  var genericAdapter = {
    platform: "Generic Application",
    isMultiStep: false
  };
  var ADAPTER_MAP = {
    LinkedIn: linkedInAdapter,
    Naukri: naukriAdapter,
    Indeed: indeedAdapter,
    Greenhouse: greenhouseAdapter,
    Lever: leverAdapter,
    Workday: workdayAdapter,
    SmartRecruiters: smartRecruitersAdapter,
    "Generic Application": genericAdapter
  };
  function getSiteAdapter(platform) {
    return ADAPTER_MAP[platform] ?? genericAdapter;
  }
  function classifyFieldForPlatform(el, platform, options = {}) {
    const meta = extractFieldMetadata(el);
    if (shouldSkipElement(meta, options)) return null;
    const adapter = getSiteAdapter(platform);
    if (adapter.classifyElementHint) {
      const siteMatch = adapter.classifyElementHint(el);
      if (siteMatch) return siteMatch;
    }
    return classifyFormField(el, options);
  }

  // extension/autofill/autofillEngine.ts
  var MIN_AUTOFILL_CONFIDENCE = 0.7;
  var DEFAULT_UNCONFIGURED_NOTICE = "Available immediately / 2 weeks";
  var DEFAULT_UNCONFIGURED_SALARY = "Competitive";
  var scannedFieldRegistry = /* @__PURE__ */ new Map();
  var originalStyleMap = /* @__PURE__ */ new WeakMap();
  var undoStack = [];
  var isAutofillRunning = false;
  var lastAutofilledRoot = null;
  var lastExecutionResult = null;
  function resetAutofillState() {
    lastAutofilledRoot = null;
    lastExecutionResult = null;
    scannedFieldRegistry.clear();
  }
  function canUndoAutofill() {
    return undoStack.length > 0;
  }
  function setNativeValue(element, value) {
    const valueSetter = Object.getOwnPropertyDescriptor(element, "value")?.set;
    const prototype = Object.getPrototypeOf(element);
    const prototypeValueSetter = prototype ? Object.getOwnPropertyDescriptor(prototype, "value")?.set : void 0;
    if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
      prototypeValueSetter.call(element, value);
    } else if (valueSetter) {
      valueSetter.call(element, value);
    } else {
      element.value = value;
    }
  }
  function isPlaceholderOption(opt) {
    if (!opt) return true;
    const val = (opt.value ?? "").trim();
    const text = (opt.text ?? "").toLowerCase().trim();
    if (val === "") return true;
    return /^(select|choose|pick|--|please\s+select)/.test(text);
  }
  function selectBestOption(selectEl, targetValue) {
    const lowerTarget = targetValue.toLowerCase().trim();
    if (!lowerTarget) return false;
    const options = Array.from(selectEl.options);
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      if (opt.disabled) continue;
      const text = opt.text.toLowerCase().trim();
      const val = opt.value.toLowerCase().trim();
      if (text === lowerTarget || val === lowerTarget) {
        selectEl.selectedIndex = i;
        return true;
      }
    }
    if (lowerTarget === "fresher" || lowerTarget === "0") {
      for (let i = 0; i < options.length; i++) {
        const opt = options[i];
        if (opt.disabled) continue;
        const text = opt.text.toLowerCase().trim();
        if (text.includes("fresher") || text.includes("0-1") || text.includes("less than 1") || text.includes("no experience")) {
          selectEl.selectedIndex = i;
          return true;
        }
      }
    }
    const numMatch = lowerTarget.match(/^(\d+)$/);
    if (numMatch) {
      const targetNum = parseInt(numMatch[1], 10);
      for (let i = 0; i < options.length; i++) {
        const opt = options[i];
        if (opt.disabled) continue;
        const text = opt.text.toLowerCase().trim();
        const rangeMatch = text.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (rangeMatch) {
          const lo = parseInt(rangeMatch[1], 10);
          const hi = parseInt(rangeMatch[2], 10);
          if (targetNum >= lo && targetNum <= hi) {
            selectEl.selectedIndex = i;
            return true;
          }
        }
        const singleMatch = text.match(/^(\d+)\s*(years?|yrs?|\+)/);
        if (singleMatch && parseInt(singleMatch[1], 10) === targetNum) {
          selectEl.selectedIndex = i;
          return true;
        }
      }
    }
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      if (opt.disabled || isPlaceholderOption(opt)) continue;
      const text = opt.text.toLowerCase().trim();
      const val = opt.value.toLowerCase().trim();
      if (text && (text.includes(lowerTarget) || lowerTarget.includes(text)) || val && (val.includes(lowerTarget) || lowerTarget.includes(val))) {
        selectEl.selectedIndex = i;
        return true;
      }
    }
    return false;
  }
  function dispatchInputEvents(el) {
    if (typeof el.dispatchEvent !== "function" || typeof Event === "undefined") return;
    el.dispatchEvent(new Event("focus", { bubbles: true }));
    el.dispatchEvent(new Event("input", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event("change", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }
  var HIGHLIGHT_STYLES = {
    success: {
      outline: "2px solid #10b981",
      boxShadow: "0 0 0 3px rgba(16, 185, 129, 0.25)"
    },
    skipped: {
      outline: "2px solid #94a3b8",
      boxShadow: "0 0 0 3px rgba(148, 163, 184, 0.18)"
    },
    error: {
      outline: "2px solid #ef4444",
      boxShadow: "0 0 0 3px rgba(239, 68, 68, 0.22)"
    }
  };
  function highlightField(el, kind) {
    if (!el.style) return;
    if (!originalStyleMap.has(el)) {
      originalStyleMap.set(el, {
        outline: el.style.outline,
        boxShadow: el.style.boxShadow,
        transition: el.style.transition
      });
    }
    const palette = HIGHLIGHT_STYLES[kind];
    el.style.transition = "outline 0.2s ease, box-shadow 0.2s ease";
    el.style.outline = palette.outline;
    el.style.boxShadow = palette.boxShadow;
  }
  function clearFieldHighlight(el) {
    if (!el.style) return;
    const orig = originalStyleMap.get(el);
    if (orig) {
      el.style.outline = orig.outline;
      el.style.boxShadow = orig.boxShadow;
      el.style.transition = orig.transition;
      originalStyleMap.delete(el);
    } else {
      el.style.outline = "";
      el.style.boxShadow = "";
    }
  }
  function isFieldEmpty(el) {
    const tag = (el.tagName || "").toUpperCase();
    const inputType = (el.type || "").toLowerCase();
    if (tag === "SELECT") {
      const selectEl = el;
      const idx = selectEl.selectedIndex ?? -1;
      if (idx < 0) return true;
      const currentOpt = selectEl.options?.[idx];
      return isPlaceholderOption(currentOpt);
    }
    if (inputType === "checkbox" || inputType === "radio") {
      return !el.checked;
    }
    const val = el.value ?? "";
    return val.trim().length === 0;
  }
  function normalizeBooleanAnswer(value) {
    const v = value.toLowerCase().trim();
    if (/^(true|yes|y|1|checked|agree|authorized|immediate|immediately)$/.test(v)) {
      return true;
    }
    if (/^(false|no|n|0|unchecked|disagree)$/.test(v)) {
      return false;
    }
    return null;
  }
  function formatValueForControl(el, rawValue) {
    const inputType = (el.type || "text").toLowerCase();
    if (inputType === "number") {
      const match = rawValue.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
      return match ? match[0] : rawValue;
    }
    if (inputType === "date") {
      const trimmed = rawValue.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
      if (/^\d{4}-\d{2}$/.test(trimmed)) return `${trimmed}-01`;
      const parsed = Date.parse(trimmed);
      if (!Number.isNaN(parsed)) {
        return new Date(parsed).toISOString().slice(0, 10);
      }
    }
    return rawValue;
  }
  function readRadioOptionLabel(radio) {
    const parts = [];
    const aria = radio.getAttribute?.("aria-label");
    if (aria) parts.push(aria);
    const id = radio.id || radio.getAttribute?.("id") || "";
    if (id && typeof document !== "undefined" && typeof CSS !== "undefined" && typeof CSS.escape === "function") {
      try {
        const assoc = document.querySelector?.(`label[for="${CSS.escape(id)}"]`);
        if (assoc?.textContent) parts.push(assoc.textContent);
      } catch {
      }
    }
    const wrapping = typeof radio.closest === "function" ? radio.closest("label") : null;
    if (wrapping?.textContent) parts.push(wrapping.textContent);
    if (radio.value) parts.push(radio.value);
    return parts.join(" ").toLowerCase().trim();
  }
  function doesRadioMatchValue(radio, targetValue) {
    const target = targetValue.toLowerCase().trim();
    const val = (radio.value ?? "").toLowerCase().trim();
    const labelText = readRadioOptionLabel(radio);
    if (val && val === target) return true;
    if (labelText && (labelText === target || labelText.includes(target))) return true;
    const boolTarget = normalizeBooleanAnswer(target);
    if (boolTarget !== null) {
      if (boolTarget && /\b(yes|true|y|1)\b/i.test(`${val} ${labelText}`)) return true;
      if (!boolTarget && /\b(no|false|n|0)\b/i.test(`${val} ${labelText}`)) return true;
    }
    return false;
  }
  function computeTotalMonthsFromExperience(profile) {
    return profile.experience.reduce((acc, job) => {
      if (!job.startDate) return acc;
      const start = new Date(job.startDate);
      const end = job.endDate ? new Date(job.endDate) : /* @__PURE__ */ new Date();
      const diff = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
      return acc + Math.max(0, diff);
    }, 0);
  }
  function resolveValueForField(type, profile, options = {}) {
    const {
      personal,
      social,
      experience,
      education,
      preferences,
      skills,
      address,
      professional,
      compensation,
      educationSummary,
      technicalSkills,
      workAuthorizationDetails,
      hrQuestions
    } = profile;
    const locParts = (personal.location || preferences.currentLocation || "").split(",").map((p) => p.trim()).filter(Boolean);
    const nonEmpty = (val) => val && val.trim() ? val.trim() : null;
    const allSkillsList = Array.from(
      /* @__PURE__ */ new Set([
        ...skills ?? [],
        ...technicalSkills?.technicalSkills ?? [],
        ...technicalSkills?.primarySkills ?? [],
        ...technicalSkills?.secondarySkills ?? []
      ])
    );
    switch (type) {
      // ── Personal ──────────────────────────────────────────────────────────
      case "fullName":
        return nonEmpty(personal.fullName) ?? (nonEmpty(
          [personal.firstName, personal.middleName, personal.lastName].filter((s) => Boolean(s && s.trim())).join(" ")
        ) || null);
      case "firstName":
        return nonEmpty(personal.firstName);
      case "middleName":
        return nonEmpty(personal.middleName);
      case "lastName":
        return nonEmpty(personal.lastName);
      case "email":
        return nonEmpty(personal.email);
      case "phone":
        return nonEmpty(personal.phone);
      case "countryCode":
        return nonEmpty(personal.countryCode);
      case "dateOfBirth":
        return nonEmpty(personal.dateOfBirth);
      case "gender":
        return nonEmpty(personal.gender);
      case "nationality":
        return nonEmpty(personal.nationality);
      case "maritalStatus":
        return nonEmpty(personal.maritalStatus);
      // ── Location & Address ────────────────────────────────────────────────
      case "location":
        return nonEmpty(preferences.currentLocation) ?? nonEmpty(personal.location) ?? nonEmpty(address?.currentAddress);
      case "city":
        return nonEmpty(address?.city) ?? (locParts[0] || null);
      case "state":
        return nonEmpty(address?.state) ?? (locParts.length >= 3 ? locParts[locParts.length - 2] : null);
      case "country":
        return nonEmpty(address?.country) ?? (locParts.length >= 2 ? locParts[locParts.length - 1] : null);
      case "postalCode":
        return nonEmpty(address?.pinCode);
      case "currentAddress":
        return nonEmpty(address?.currentAddress);
      case "permanentAddress":
        return address?.sameAsPermanent ? nonEmpty(address.currentAddress) : nonEmpty(address?.permanentAddress);
      case "houseNumber":
        return nonEmpty(address?.houseNumber);
      case "streetName":
        return nonEmpty(address?.streetName);
      case "sameAsPermanent":
        return address?.sameAsPermanent !== void 0 ? String(address.sameAsPermanent) : null;
      // ── Professional ──────────────────────────────────────────────────────
      case "currentCompany": {
        const currentJob = experience.find((e) => e.current) ?? experience[0];
        return nonEmpty(professional?.currentCompany) ?? nonEmpty(currentJob?.company);
      }
      case "previousCompany": {
        const prevJob = experience.find((e) => !e.current) ?? experience[1];
        return nonEmpty(professional?.previousCompany) ?? nonEmpty(prevJob?.company);
      }
      case "currentTitle":
        return nonEmpty(professional?.currentJobTitle) ?? nonEmpty(personal.professionalTitle);
      case "currentDesignation":
        return nonEmpty(professional?.currentDesignation) ?? nonEmpty(professional?.currentJobTitle) ?? nonEmpty(personal.professionalTitle);
      case "currentEmploymentStatus":
        return nonEmpty(professional?.currentEmploymentStatus);
      case "previousJobTitle": {
        const prevJob = experience.find((e) => !e.current) ?? experience[1];
        return nonEmpty(professional?.previousJobTitle) ?? nonEmpty(prevJob?.role);
      }
      case "previousEmploymentDescription": {
        const prevJob = experience.find((e) => !e.current) ?? experience[1];
        return nonEmpty(professional?.previousEmploymentDescription) ?? nonEmpty(prevJob?.description);
      }
      case "experience": {
        if (nonEmpty(professional?.totalExperience)) return professional.totalExperience;
        if (nonEmpty(professional?.experienceYears)) return professional.experienceYears;
        const totalMonths = computeTotalMonthsFromExperience(profile);
        const totalYears = Math.round(totalMonths / 12);
        if (totalYears === 0) return "Fresher";
        if (totalYears === 1) return "1";
        if (totalYears <= 2) return "2";
        if (totalYears <= 3) return "3";
        if (totalYears <= 5) return "5";
        return String(totalYears);
      }
      case "relevantExperience":
        return nonEmpty(professional?.relevantExperience) ?? nonEmpty(professional?.totalExperience);
      case "experienceYears": {
        if (nonEmpty(professional?.experienceYears)) return professional.experienceYears;
        const totalMonths = computeTotalMonthsFromExperience(profile);
        return experience.length > 0 ? String(Math.floor(totalMonths / 12)) : null;
      }
      case "experienceMonths": {
        if (nonEmpty(professional?.experienceMonths)) return professional.experienceMonths;
        const totalMonths = computeTotalMonthsFromExperience(profile);
        return experience.length > 0 ? String(totalMonths % 12) : null;
      }
      case "internshipExperience":
        return nonEmpty(professional?.internshipExperience);
      // ── Social / Online Links ─────────────────────────────────────────────
      case "resumeLink":
        return nonEmpty(profile.documents?.resume) ?? (nonEmpty(social.linkedin) || nonEmpty(social.portfolio));
      case "linkedin":
        return nonEmpty(social.linkedin);
      case "github":
        return nonEmpty(social.github);
      case "portfolio":
        return nonEmpty(social.portfolio) ?? nonEmpty(social.github);
      case "personalWebsite":
        return nonEmpty(social.personalWebsite) ?? nonEmpty(social.portfolio);
      // ── Bio & Skills ──────────────────────────────────────────────────────
      case "bio":
        return nonEmpty(personal.bio) ?? nonEmpty(hrQuestions?.professionalSummary);
      case "skills":
        return allSkillsList.length > 0 ? allSkillsList.join(", ") : null;
      case "primarySkills":
        return technicalSkills?.primarySkills?.length ? technicalSkills.primarySkills.join(", ") : allSkillsList.length > 0 ? allSkillsList.slice(0, 6).join(", ") : null;
      case "secondarySkills":
        return technicalSkills?.secondarySkills?.length ? technicalSkills.secondarySkills.join(", ") : null;
      case "programmingLanguages":
        return technicalSkills?.programmingLanguages?.length ? technicalSkills.programmingLanguages.join(", ") : null;
      case "frameworks":
        return technicalSkills?.frameworks?.length ? technicalSkills.frameworks.join(", ") : null;
      case "testingTools":
        return technicalSkills?.testingTools?.length ? technicalSkills.testingTools.join(", ") : null;
      case "automationTestingTools":
        return technicalSkills?.automationTestingTools?.length ? technicalSkills.automationTestingTools.join(", ") : null;
      case "apiTestingTools":
        return technicalSkills?.apiTestingTools?.length ? technicalSkills.apiTestingTools.join(", ") : null;
      case "databaseSkills":
        return technicalSkills?.databaseSkills?.length ? technicalSkills.databaseSkills.join(", ") : null;
      case "manualTestingExperience":
        return nonEmpty(technicalSkills?.manualTestingExperience);
      case "automationTestingExperience":
        return nonEmpty(technicalSkills?.automationTestingExperience);
      case "apiTestingExperience":
        return nonEmpty(technicalSkills?.apiTestingExperience);
      case "seleniumExperience":
        return nonEmpty(technicalSkills?.seleniumExperience);
      case "playwrightExperience":
        return nonEmpty(technicalSkills?.playwrightExperience);
      case "cypressExperience":
        return nonEmpty(technicalSkills?.cypressExperience);
      case "sqlExperience":
        return nonEmpty(technicalSkills?.sqlExperience);
      case "skillSummary":
        return nonEmpty(technicalSkills?.skillSummary) ?? (allSkillsList.length ? allSkillsList.join(", ") : null);
      // ── Education ─────────────────────────────────────────────────────────
      case "highestQualification":
        return nonEmpty(educationSummary?.highestQualification) ?? nonEmpty(educationSummary?.degree) ?? nonEmpty(education[0]?.degree);
      case "educationDegree":
        return nonEmpty(educationSummary?.degree) ?? nonEmpty(education[0]?.degree);
      case "educationLevel":
        return nonEmpty(educationSummary?.educationLevel) ?? nonEmpty(education[0]?.educationLevel);
      case "fieldOfStudy":
        return nonEmpty(educationSummary?.fieldOfStudy) ?? nonEmpty(education[0]?.fieldOfStudy);
      case "specialization":
        return nonEmpty(educationSummary?.specialization) ?? nonEmpty(education[0]?.specialization);
      case "educationSchool":
        return nonEmpty(educationSummary?.institutionName) ?? nonEmpty(educationSummary?.collegeName) ?? nonEmpty(education[0]?.institution);
      case "collegeName":
        return nonEmpty(educationSummary?.collegeName) ?? nonEmpty(education[0]?.collegeName) ?? nonEmpty(education[0]?.institution);
      case "universityName":
        return nonEmpty(educationSummary?.universityName) ?? nonEmpty(education[0]?.universityName) ?? nonEmpty(education[0]?.institution);
      case "educationStartYear":
        return nonEmpty(educationSummary?.educationStartYear) ?? (education[0]?.startDate ? education[0].startDate.slice(0, 4) : null);
      case "educationGradYear":
        return nonEmpty(educationSummary?.graduationYear) ?? nonEmpty(educationSummary?.yearOfPassing) ?? nonEmpty(educationSummary?.educationEndYear) ?? (education[0]?.endDate ? education[0].endDate.slice(0, 4) : null);
      case "cgpa":
        return nonEmpty(educationSummary?.cgpa) ?? nonEmpty(education[0]?.cgpa);
      case "percentage":
        return nonEmpty(educationSummary?.percentage) ?? nonEmpty(education[0]?.percentage);
      case "academicProjects":
        return nonEmpty(educationSummary?.academicProjects);
      case "certifications":
        return nonEmpty(educationSummary?.certifications);
      // ── Compensation ──────────────────────────────────────────────────────
      case "currentSalary":
        return nonEmpty(compensation?.currentSalary) ?? nonEmpty(compensation?.currentAnnualCtc) ?? nonEmpty(compensation?.currentCtc);
      case "currentCtc":
        return nonEmpty(compensation?.currentCtc) ?? nonEmpty(compensation?.currentAnnualCtc) ?? nonEmpty(compensation?.currentSalary);
      case "currentMonthlySalary":
        return nonEmpty(compensation?.currentMonthlySalary);
      case "expectedSalary": {
        const compVal = nonEmpty(compensation?.expectedSalary) ?? nonEmpty(compensation?.expectedCtc) ?? nonEmpty(compensation?.expectedAnnualCtc);
        if (compVal) return compVal;
        const val = (preferences.desiredSalary ?? "").trim();
        if (!val) return null;
        if (!options.allowDefaultPreferences && val === DEFAULT_UNCONFIGURED_SALARY) {
          return null;
        }
        return val;
      }
      case "expectedMonthlySalary":
        return nonEmpty(compensation?.expectedMonthlySalary);
      case "salaryCurrency":
        return nonEmpty(compensation?.salaryCurrency) ?? nonEmpty(preferences.currency);
      case "salaryNegotiable":
        return compensation?.salaryNegotiable !== void 0 ? compensation.salaryNegotiable ? "Yes" : "No" : null;
      // ── Work Authorization & Availability ─────────────────────────────────
      case "workAuth":
        return nonEmpty(workAuthorizationDetails?.workAuthorizationStatus) ?? nonEmpty(preferences.workAuthorization);
      case "authorizedToWork":
        return workAuthorizationDetails?.authorizedToWork !== void 0 ? workAuthorizationDetails.authorizedToWork ? "Yes" : "No" : null;
      case "visaStatus":
        return nonEmpty(workAuthorizationDetails?.visaStatus);
      case "requiresSponsorship": {
        const req = workAuthorizationDetails?.requireVisaSponsorship ?? preferences.requiresSponsorship;
        return req ? "Yes" : "No";
      }
      case "validPassport":
        return workAuthorizationDetails?.validPassport !== void 0 ? workAuthorizationDetails.validPassport ? "Yes" : "No" : null;
      case "backgroundVerification":
        return workAuthorizationDetails?.willingToUndergoBackgroundVerification !== void 0 ? workAuthorizationDetails.willingToUndergoBackgroundVerification ? "Yes" : "No" : null;
      case "noticePeriod": {
        const profNotice = nonEmpty(professional?.noticePeriod);
        if (profNotice) return profNotice;
        const val = (preferences.noticePeriod ?? "").trim();
        if (!val) return null;
        if (!options.allowDefaultPreferences && val === DEFAULT_UNCONFIGURED_NOTICE) {
          return null;
        }
        return val;
      }
      case "noticePeriodDays":
        return nonEmpty(professional?.noticePeriodDays);
      case "servingNoticePeriod":
        return professional?.servingNoticePeriod !== void 0 ? professional.servingNoticePeriod ? "Yes" : "No" : null;
      case "availableToJoin":
        return nonEmpty(professional?.availableToJoin) ?? nonEmpty(professional?.noticePeriod);
      case "immediateJoiner":
        return professional?.immediateJoiner !== void 0 ? professional.immediateJoiner ? "Yes" : "No" : null;
      case "expectedJoiningDate":
        return nonEmpty(professional?.expectedJoiningDate);
      case "lastWorkingDate":
        return nonEmpty(professional?.lastWorkingDate);
      // ── Job Preferences ───────────────────────────────────────────────────
      case "preferredJobRole":
        return nonEmpty(preferences.preferredJobRole) ?? (preferences.jobTitles?.[0] || null);
      case "preferredLocation":
        return preferences.preferredLocations?.length ? preferences.preferredLocations.join(", ") : null;
      case "willingToRelocate":
        return preferences.willingToRelocate ? "Yes" : "No";
      case "openToRemote":
        return preferences.openToRemote ? "Yes" : "No";
      case "preferredWorkMode":
        return nonEmpty(preferences.preferredWorkMode);
      case "preferredShift":
        return nonEmpty(preferences.preferredShift);
      case "willingToWorkNightShifts":
        return preferences.willingToWorkNightShifts !== void 0 ? preferences.willingToWorkNightShifts ? "Yes" : "No" : null;
      case "willingToTravel":
        return preferences.willingToTravel !== void 0 ? preferences.willingToTravel ? "Yes" : "No" : null;
      case "interviewAvailability":
        return nonEmpty(preferences.interviewAvailability);
      // ── HR Questions ──────────────────────────────────────────────────────
      case "tellMeAboutYourself":
        return nonEmpty(hrQuestions?.tellMeAboutYourself) ?? nonEmpty(personal.bio);
      case "professionalSummary":
        return nonEmpty(hrQuestions?.professionalSummary) ?? nonEmpty(personal.bio);
      case "careerObjective":
        return nonEmpty(hrQuestions?.careerObjective);
      case "whyShouldWeHireYou":
        return nonEmpty(hrQuestions?.whyShouldWeHireYou);
      case "whyInterestedInRole":
        return nonEmpty(hrQuestions?.whyInterestedInRole);
      case "whyJoinCompany":
        return nonEmpty(hrQuestions?.whyJoinCompany);
      case "whyLookingForChange":
        return nonEmpty(hrQuestions?.whyLookingForChange);
      case "strengths":
        return nonEmpty(hrQuestions?.strengths);
      case "weaknesses":
        return nonEmpty(hrQuestions?.weaknesses);
      case "careerGoals":
        return nonEmpty(hrQuestions?.careerGoals);
      case "greatestAchievement":
        return nonEmpty(hrQuestions?.greatestAchievement);
      case "relevantProjectExperience":
        return nonEmpty(hrQuestions?.relevantProjectExperience) ?? nonEmpty(educationSummary?.academicProjects);
      case "problemSolvingExperience":
        return nonEmpty(hrQuestions?.problemSolvingExperience);
      case "additionalInformation":
        return nonEmpty(hrQuestions?.additionalInformation);
      case "coverLetter":
        return nonEmpty(hrQuestions?.coverLetter);
      case "recruiterMessage":
        return nonEmpty(hrQuestions?.recruiterMessage);
      default:
        return null;
    }
  }
  function isHiddenOrHoneypot(el) {
    if (el.getAttribute?.("aria-hidden") === "true") return true;
    if (typeof el.hasAttribute === "function" && el.hasAttribute("hidden")) return true;
    const styleObj = el.style;
    if (styleObj?.display === "none" || styleObj?.visibility === "hidden") return true;
    if (typeof getComputedStyle === "function" && typeof Element !== "undefined" && el instanceof Element) {
      try {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") return true;
        if (cs.opacity === "0" && el.tabIndex === -1) return true;
      } catch {
      }
    }
    return false;
  }
  function executeAutofill(profile, options = {}) {
    const activePlatform = options.platform ?? (typeof location !== "undefined" ? detectJobPlatform(location.href, location.hostname) : "Generic Application");
    const adapter = getSiteAdapter(activePlatform);
    const rootNode = options.root ?? (typeof document !== "undefined" ? adapter.getFormRoot?.(document) ?? document : null);
    if (!rootNode || typeof rootNode.querySelectorAll !== "function") {
      return {
        success: false,
        filledCount: 0,
        totalFieldsFound: 0,
        filledFields: [],
        fields: [],
        summary: {
          detectedFields: 0,
          filledFields: 0,
          skippedFields: 0,
          failedFields: 0,
          manualAttentionFields: 0
        },
        unmatchedCount: 0,
        unavailableCount: 0,
        unmatchedFields: [],
        canUndo: canUndoAutofill(),
        message: "No document available to scan."
      };
    }
    if (isAutofillRunning) {
      return {
        success: false,
        filledCount: 0,
        totalFieldsFound: 0,
        filledFields: [],
        fields: lastExecutionResult?.fields ?? [],
        summary: lastExecutionResult?.summary ?? {
          detectedFields: 0,
          filledFields: 0,
          skippedFields: 0,
          failedFields: 0,
          manualAttentionFields: 0
        },
        canUndo: canUndoAutofill(),
        duplicatePrevented: true,
        message: "Autofill is already in progress."
      };
    }
    if (!options.force && lastAutofilledRoot === rootNode && lastExecutionResult) {
      return {
        ...lastExecutionResult,
        duplicatePrevented: true,
        canUndo: canUndoAutofill(),
        message: "Autofill already completed for this form. Use Undo or Rerun Detection to run again."
      };
    }
    isAutofillRunning = true;
    try {
      const hasCustomQueryOnly = typeof rootNode.querySelectorAll === "function" && typeof rootNode.nodeType !== "number";
      const elements = hasCustomQueryOnly ? Array.from(
        rootNode.querySelectorAll(
          "input, textarea, select"
        )
      ) : queryFormControlsIncludingShadowDom(rootNode);
      const classifyOpts = {
        allowRadioCheckbox: options.allowRadioCheckbox ?? true,
        allowPersonalDemographics: options.allowPersonalDemographics ?? false
      };
      const filledFields = [];
      const reviewItems = [];
      const newUndoEntries = [];
      const unmatchedFields = [];
      const debugLogs = [];
      const handledRadioGroups = /* @__PURE__ */ new Set();
      const preCheckedRadioGroups = /* @__PURE__ */ new Set();
      for (const el of elements) {
        const iType = (el.type || "").toLowerCase();
        const rName = el.name || "";
        if (iType === "radio" && rName && el.checked) {
          preCheckedRadioGroups.add(rName);
        }
      }
      scannedFieldRegistry.clear();
      let detectedCount = 0;
      let skippedCount = 0;
      let failedCount = 0;
      let manualAttentionCount = 0;
      let unavailableCount = 0;
      for (const el of elements) {
        if (typeof el.closest === "function" && el.closest("#applymate-extension-root")) {
          continue;
        }
        if (el.disabled || el.readOnly) {
          continue;
        }
        if (isHiddenOrHoneypot(el)) {
          continue;
        }
        const tag = (el.tagName || "").toUpperCase();
        const inputType = (el.type || "text").toLowerCase();
        if (tag === "BUTTON" || ["hidden", "submit", "reset", "button", "file", "image"].includes(inputType)) {
          continue;
        }
        const classification = classifyFieldForPlatform(el, activePlatform, classifyOpts);
        if (!classification) {
          if (inputType !== "password") {
            const labelCue = el.getAttribute?.("aria-label") || el.placeholder || el.name || el.id || "Unlabeled field";
            unmatchedFields.push({
              label: labelCue,
              name: el.name || "",
              id: el.id || "",
              inputType: tag === "SELECT" ? "select" : tag === "TEXTAREA" ? "textarea" : inputType
            });
            debugLogs.push(`Unmatched ${tag.toLowerCase()}[type=${inputType}] "${labelCue}"`);
          }
          continue;
        }
        const radioName = inputType === "radio" ? el.name || "" : "";
        if (radioName && handledRadioGroups.has(radioName)) {
          continue;
        }
        const fieldId = `am-field-${detectedCount}`;
        detectedCount++;
        const suggested = resolveValueForField(classification.type, profile, {
          ...options,
          allowDefaultPreferences: true
        }) ?? void 0;
        if (classification.confidence < MIN_AUTOFILL_CONFIDENCE || classification.ambiguous) {
          manualAttentionCount++;
          skippedCount++;
          highlightField(el, "skipped");
          const item = {
            fieldId,
            fieldType: classification.type,
            fieldName: classification.label,
            status: "manual_attention",
            confidence: classification.confidence,
            ambiguous: classification.ambiguous,
            suggestedValue: suggested,
            reason: classification.ambiguous ? "Ambiguous field \u2014 please review & fill manually" : "Low confidence \u2014 please verify manually"
          };
          reviewItems.push(item);
          scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
          continue;
        }
        if (!isFieldEmpty(el) || radioName && preCheckedRadioGroups.has(radioName)) {
          if (radioName) handledRadioGroups.add(radioName);
          skippedCount++;
          highlightField(el, "skipped");
          const currentVal = tag === "SELECT" ? el.options?.[el.selectedIndex]?.text ?? "" : inputType === "checkbox" || inputType === "radio" ? "Selected" : el.value ?? "";
          const item = {
            fieldId,
            fieldType: classification.type,
            fieldName: classification.label,
            status: "skipped",
            confidence: classification.confidence,
            ambiguous: false,
            valueFilled: currentVal,
            suggestedValue: suggested,
            reason: "Preserved existing value"
          };
          reviewItems.push(item);
          scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
          continue;
        }
        const value = resolveValueForField(classification.type, profile, options);
        if (!value) {
          if (radioName) handledRadioGroups.add(radioName);
          const isPref = classification.type === "expectedSalary" || classification.type === "noticePeriod";
          if (isPref) manualAttentionCount++;
          unavailableCount++;
          skippedCount++;
          highlightField(el, "skipped");
          const item = {
            fieldId,
            fieldType: classification.type,
            fieldName: classification.label,
            status: isPref ? "manual_attention" : "skipped",
            confidence: classification.confidence,
            ambiguous: false,
            suggestedValue: suggested,
            reason: isPref ? "Not explicitly configured \u2014 fill manually if needed" : "No saved value in profile"
          };
          reviewItems.push(item);
          scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
          continue;
        }
        const prevValue = tag === "SELECT" ? "" : el.value ?? "";
        const prevChecked = Boolean(el.checked);
        const prevSelectedIndex = tag === "SELECT" ? el.selectedIndex ?? 0 : -1;
        try {
          if (inputType === "radio") {
            const radioEl = el;
            const groupRadios = radioName ? elements.filter(
              (cand) => (cand.type || "").toLowerCase() === "radio" && cand.name === radioName
            ) : [radioEl];
            const matchingRadio = groupRadios.find((r) => doesRadioMatchValue(r, value));
            if (radioName) handledRadioGroups.add(radioName);
            if (matchingRadio) {
              matchingRadio.checked = true;
              dispatchInputEvents(matchingRadio);
              highlightField(matchingRadio, "success");
              newUndoEntries.push({
                element: matchingRadio,
                tag,
                inputType,
                prevValue: "",
                prevChecked: false,
                prevSelectedIndex: -1
              });
              filledFields.push({
                fieldType: classification.type,
                fieldName: classification.label,
                valueFilled: value,
                success: true
              });
              const item = {
                fieldId,
                fieldType: classification.type,
                fieldName: classification.label,
                status: "filled",
                confidence: classification.confidence,
                ambiguous: false,
                valueFilled: value,
                reason: "Selected matching radio option"
              };
              reviewItems.push(item);
              scannedFieldRegistry.set(fieldId, { element: matchingRadio, classification, reviewItem: item });
            } else {
              failedCount++;
              highlightField(el, "error");
              debugLogs.push(`Radio mismatch for ${classification.label}: "${value}"`);
              const item = {
                fieldId,
                fieldType: classification.type,
                fieldName: classification.label,
                status: "failed",
                confidence: classification.confidence,
                ambiguous: false,
                suggestedValue: value,
                reason: `No matching radio option for "${value}"`
              };
              reviewItems.push(item);
              scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
            }
          } else if (inputType === "checkbox") {
            const boolVal = normalizeBooleanAnswer(value);
            if (boolVal === null) {
              skippedCount++;
              unavailableCount++;
              highlightField(el, "skipped");
              const item = {
                fieldId,
                fieldType: classification.type,
                fieldName: classification.label,
                status: "manual_attention",
                confidence: classification.confidence,
                ambiguous: false,
                suggestedValue: value,
                reason: "Checkbox value requires manual confirmation"
              };
              reviewItems.push(item);
              scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
            } else {
              const cb = el;
              if (cb.checked !== boolVal) {
                cb.checked = boolVal;
                dispatchInputEvents(cb);
              }
              highlightField(cb, "success");
              newUndoEntries.push({
                element: cb,
                tag,
                inputType,
                prevValue: "",
                prevChecked,
                prevSelectedIndex: -1
              });
              filledFields.push({
                fieldType: classification.type,
                fieldName: classification.label,
                valueFilled: boolVal ? "Checked" : "Unchecked",
                success: true
              });
              const item = {
                fieldId,
                fieldType: classification.type,
                fieldName: classification.label,
                status: "filled",
                confidence: classification.confidence,
                ambiguous: false,
                valueFilled: boolVal ? "Yes" : "No",
                reason: "Updated checkbox from profile"
              };
              reviewItems.push(item);
              scannedFieldRegistry.set(fieldId, { element: cb, classification, reviewItem: item });
            }
          } else if (tag === "INPUT" || tag === "TEXTAREA") {
            const formatted = formatValueForControl(
              el,
              value
            );
            setNativeValue(el, formatted);
            dispatchInputEvents(el);
            highlightField(el, "success");
            newUndoEntries.push({
              element: el,
              tag,
              inputType,
              prevValue,
              prevChecked,
              prevSelectedIndex
            });
            filledFields.push({
              fieldType: classification.type,
              fieldName: classification.label,
              valueFilled: formatted,
              success: true
            });
            const item = {
              fieldId,
              fieldType: classification.type,
              fieldName: classification.label,
              status: "filled",
              confidence: classification.confidence,
              ambiguous: false,
              valueFilled: formatted,
              reason: "Autofilled from profile"
            };
            reviewItems.push(item);
            scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
          } else if (tag === "SELECT") {
            const selected = selectBestOption(el, value);
            if (selected) {
              dispatchInputEvents(el);
              highlightField(el, "success");
              newUndoEntries.push({
                element: el,
                tag,
                inputType: "select",
                prevValue,
                prevChecked: false,
                prevSelectedIndex
              });
              filledFields.push({
                fieldType: classification.type,
                fieldName: classification.label,
                valueFilled: value,
                success: true
              });
              const item = {
                fieldId,
                fieldType: classification.type,
                fieldName: classification.label,
                status: "filled",
                confidence: classification.confidence,
                ambiguous: false,
                valueFilled: value,
                reason: "Matched dropdown option"
              };
              reviewItems.push(item);
              scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
            } else {
              failedCount++;
              highlightField(el, "error");
              debugLogs.push(`Select mismatch for ${classification.label}: "${value}"`);
              const item = {
                fieldId,
                fieldType: classification.type,
                fieldName: classification.label,
                status: "failed",
                confidence: classification.confidence,
                ambiguous: false,
                suggestedValue: value,
                reason: `No matching option for "${value}"`
              };
              reviewItems.push(item);
              scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
            }
          } else {
            skippedCount++;
          }
        } catch (err) {
          failedCount++;
          highlightField(el, "error");
          debugLogs.push(`Write error for ${classification.label}: ${err instanceof Error ? err.message : "unknown"}`);
          const item = {
            fieldId,
            fieldType: classification.type,
            fieldName: classification.label,
            status: "failed",
            confidence: classification.confidence,
            ambiguous: false,
            suggestedValue: value,
            reason: "Failed to write value to element"
          };
          reviewItems.push(item);
          scannedFieldRegistry.set(fieldId, { element: el, classification, reviewItem: item });
        }
      }
      if (newUndoEntries.length > 0) {
        undoStack = newUndoEntries;
      }
      const summary = {
        detectedFields: detectedCount,
        filledFields: filledFields.length,
        skippedFields: skippedCount,
        failedFields: failedCount,
        manualAttentionFields: manualAttentionCount
      };
      const success = filledFields.length > 0;
      const message = success ? `Autofilled ${filledFields.length} of ${detectedCount} detected field${detectedCount !== 1 ? "s" : ""}.` : detectedCount > 0 ? "No empty matching fields needed autofilling." : "No matching fields could be filled on this page.";
      const result = {
        success,
        filledCount: filledFields.length,
        totalFieldsFound: detectedCount,
        filledFields,
        fields: reviewItems,
        summary,
        unmatchedCount: unmatchedFields.length,
        unavailableCount,
        unmatchedFields,
        debugLogs,
        canUndo: undoStack.length > 0,
        duplicatePrevented: false,
        message
      };
      lastAutofilledRoot = rootNode;
      lastExecutionResult = result;
      return result;
    } finally {
      isAutofillRunning = false;
    }
  }
  function fillSingleField(fieldId, profile, customValue) {
    const entry = scannedFieldRegistry.get(fieldId);
    if (!entry) {
      return {
        success: false,
        message: "Field is no longer available. Try rerunning detection."
      };
    }
    const { element: el, classification, reviewItem } = entry;
    if ("isConnected" in el && el.isConnected === false) {
      scannedFieldRegistry.delete(fieldId);
      return {
        success: false,
        message: "Field is no longer attached to the page. Try rerunning detection."
      };
    }
    const value = customValue !== void 0 && customValue.trim() !== "" ? customValue.trim() : resolveValueForField(classification.type, profile, {
      allowDefaultPreferences: true
    });
    if (!value) {
      return {
        success: false,
        message: `No value available for ${classification.label}.`
      };
    }
    const tag = (el.tagName || "").toUpperCase();
    const inputType = (el.type || "text").toLowerCase();
    const prevValue = tag === "SELECT" ? "" : el.value ?? "";
    const prevChecked = Boolean(el.checked);
    const prevSelectedIndex = tag === "SELECT" ? el.selectedIndex ?? 0 : -1;
    try {
      const radioSiblingsToUndo = [];
      if (inputType === "checkbox" || inputType === "radio") {
        const boolVal = inputType === "radio" ? true : normalizeBooleanAnswer(value) ?? true;
        if (inputType === "radio" && boolVal) {
          const name = el.name;
          const formScope = el.form ?? (typeof document !== "undefined" ? document : null);
          if (name && formScope && typeof formScope.querySelectorAll === "function") {
            for (const sibling of Array.from(
              formScope.querySelectorAll("input[type='radio']")
            )) {
              if (sibling !== el && sibling.name === name && sibling.checked) {
                radioSiblingsToUndo.push({
                  element: sibling,
                  tag: "INPUT",
                  inputType: "radio",
                  prevValue: sibling.value ?? "",
                  prevChecked: true,
                  prevSelectedIndex: -1
                });
              }
            }
          }
        }
        el.checked = boolVal;
        dispatchInputEvents(el);
        highlightField(el, "success");
      } else if (tag === "INPUT" || tag === "TEXTAREA") {
        const formatted = formatValueForControl(
          el,
          value
        );
        setNativeValue(el, formatted);
        dispatchInputEvents(el);
        highlightField(el, "success");
      } else if (tag === "SELECT") {
        const ok = selectBestOption(el, value);
        if (!ok) {
          highlightField(el, "error");
          return {
            success: false,
            message: `No dropdown option matches "${value}".`
          };
        }
        dispatchInputEvents(el);
        highlightField(el, "success");
      } else {
        return { success: false, message: "Unsupported element type." };
      }
      for (const siblingUndo of radioSiblingsToUndo) {
        undoStack.push(siblingUndo);
      }
      undoStack.push({ element: el, tag, inputType, prevValue, prevChecked, prevSelectedIndex });
      const updatedItem = {
        ...reviewItem,
        status: "filled",
        valueFilled: value,
        reason: "Manually filled via review"
      };
      entry.reviewItem = updatedItem;
      return {
        success: true,
        field: updatedItem,
        message: `Filled ${classification.label}.`
      };
    } catch {
      highlightField(el, "error");
      return {
        success: false,
        message: `Could not fill ${classification.label}.`
      };
    }
  }
  function undoLastAutofill() {
    if (undoStack.length === 0) {
      return {
        success: false,
        restoredCount: 0,
        message: "Nothing to undo."
      };
    }
    let restoredCount = 0;
    for (let i = undoStack.length - 1; i >= 0; i--) {
      const item = undoStack[i];
      try {
        if (item.tag === "SELECT") {
          item.element.selectedIndex = item.prevSelectedIndex;
        } else if (item.inputType === "checkbox" || item.inputType === "radio") {
          item.element.checked = item.prevChecked;
        } else {
          setNativeValue(
            item.element,
            item.prevValue
          );
        }
        dispatchInputEvents(item.element);
        clearFieldHighlight(item.element);
        restoredCount++;
      } catch {
      }
    }
    undoStack = [];
    lastAutofilledRoot = null;
    lastExecutionResult = null;
    return {
      success: restoredCount > 0,
      restoredCount,
      message: `Undid autofill for ${restoredCount} field${restoredCount !== 1 ? "s" : ""}.`
    };
  }

  // extension/src/content.ts
  var ext = typeof browser !== "undefined" ? browser : chrome;
  var HOST_ID = "applymate-extension-root";
  var SESSION_HIDE_KEY = "applymate_btn_hidden";
  var shadowRoot = null;
  var isCardOpen = false;
  var isButtonHidden = false;
  var globalOutsideClickBound = false;
  var awaitingConfirmFill = false;
  var extensionSettings = { ...DEFAULT_EXTENSION_SETTINGS };
  var currentFormDetection = {
    detected: false,
    platform: "None",
    fieldsCount: 0,
    hasResumeUpload: false,
    detectedFields: [],
    classifiedTypes: [],
    confidence: "none"
  };
  var isObserverActive = false;
  var clickRescanTimer = null;
  async function refreshExtensionSettings() {
    try {
      const res = await ext.runtime.sendMessage({ type: "GET_SETTINGS" });
      if (res?.type === "GET_SETTINGS_RES" && res.payload) {
        extensionSettings = normalizeExtensionSettings(res.payload);
      }
    } catch {
    }
  }
  function getPageSnapshot() {
    currentFormDetection = detectApplicationForm();
    return {
      title: document.title || "(Untitled Page)",
      url: location.href,
      host: location.hostname,
      timestamp: Date.now(),
      formDetection: currentFormDetection
    };
  }
  function reportToBackground(snapshot) {
    const info = snapshot ?? getPageSnapshot();
    console.log(
      `[ApplyMate] Page detected: "${info.title}" (${info.host}) \u2014 Form detected: ${info.formDetection.detected} (${info.formDetection.platform})`
    );
    const msg = {
      type: "PAGE_INFO",
      payload: info
    };
    try {
      ext.runtime.sendMessage(msg).catch(() => {
      });
    } catch {
    }
  }
  var SHADOW_STYLES = `
:host {
  all: initial;
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 2147483647;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color: #0f172a;
  -webkit-font-smoothing: antialiased;
  box-sizing: border-box;
}

*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

/* \u2500\u2500 Floating Trigger Button \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
.applymate-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: #2563eb;
  color: #ffffff;
  border: none;
  border-radius: 9999px;
  padding: 10px 18px;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
  cursor: pointer;
  box-shadow: 0 4px 16px rgba(37, 99, 235, 0.35), 0 2px 6px rgba(0, 0, 0, 0.08);
  transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1),
              box-shadow 0.18s cubic-bezier(0.16, 1, 0.3, 1),
              background 0.15s ease;
  user-select: none;
  outline: none;
}

.applymate-trigger:hover {
  transform: translateY(-2px);
  background: #1d4ed8;
  box-shadow: 0 8px 24px rgba(37, 99, 235, 0.45), 0 3px 8px rgba(0, 0, 0, 0.12);
}

.applymate-trigger:active {
  transform: translateY(0) scale(0.97);
}

.trigger-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
}

.trigger-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #10b981;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 9999px;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}

.badge-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #ffffff;
}

/* \u2500\u2500 In-Page Card / Overlay \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
.applymate-card {
  position: absolute;
  bottom: calc(100% + 12px);
  right: 0;
  width: 340px;
  max-width: calc(100vw - 32px);
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 18px;
  box-shadow: 0 16px 40px -10px rgba(15, 23, 42, 0.18),
              0 6px 16px -4px rgba(15, 23, 42, 0.08);
  overflow: hidden;
  opacity: 0;
  transform: translateY(10px) scale(0.98);
  pointer-events: none;
  transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1),
              transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.applymate-card.open {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
}

/* Header */
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}

.header-brand {
  display: flex;
  align-items: center;
  gap: 8px;
}

.brand-icon-box {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: #2563eb;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.brand-title {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #0f172a;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.icon-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  padding: 5px;
  border-radius: 6px;
  color: #64748b;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s, color 0.15s;
}

.icon-btn:hover {
  background: #e2e8f0;
  color: #0f172a;
}

/* Body */
.card-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Section cards */
.info-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 12px;
}

.info-label {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #64748b;
  margin-bottom: 4px;
}

.page-title-text {
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.page-url-text {
  font-size: 11px;
  color: #64748b;
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

/* Detection status banner */
.detection-banner {
  border-radius: 12px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detection-banner.detected {
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
}

.detection-banner.not-detected {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}

.banner-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.banner-status-text {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
}

.detection-banner.detected .banner-status-text {
  color: #065f46;
}

.detection-banner.not-detected .banner-status-text {
  color: #475569;
}

.platform-pill {
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 9999px;
  background: #2563eb;
  color: #fff;
}

.detection-desc {
  font-size: 11px;
  color: #475569;
  line-height: 1.4;
}

.fields-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
}

.field-chip {
  font-size: 10px;
  font-weight: 600;
  padding: 3px 7px;
  border-radius: 6px;
  background: #ffffff;
  border: 1px solid #d1fae5;
  color: #047857;
}

/* Card footer */
.card-footer {
  padding: 12px 16px;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.btn-autofill {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 14px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  border: none;
  background: #2563eb;
  color: #ffffff;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.1s ease;
}

.btn-autofill:hover {
  background: #1d4ed8;
}

.btn-autofill:active {
  transform: scale(0.97);
}

.btn-autofill.success {
  background: #059669;
}

.btn-autofill:disabled {
  background: #94a3b8;
  cursor: not-allowed;
  opacity: 0.85;
}

.autofill-feedback {
  margin-top: 10px;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 11px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  animation: fadeIn 0.2s ease-out;
}

.autofill-feedback.success {
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
}

.autofill-feedback.empty {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  color: #475569;
}

.autofill-summary-header {
  display: flex;
  align-items: center;
  gap: 5px;
  font-weight: 700;
}

.autofill-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
}

.autofill-chip {
  font-size: 10px;
  font-weight: 600;
  background: #ffffff;
  border: 1px solid #6ee7b7;
  color: #047857;
  padding: 2px 6px;
  border-radius: 4px;
}

.btn-dashboard {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 9px 12px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  background: #ffffff;
  color: #2563eb;
  border: 1px solid #cbd5e1;
  text-decoration: none;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.btn-dashboard:hover {
  background: #f1f5f9;
  border-color: #94a3b8;
}

/* Minimized Restore Pill (shown if hidden) */
.restore-pill {
  display: none;
  background: #0f172a;
  color: #ffffff;
  padding: 6px 10px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(0,0,0,0.2);
}

.restore-pill:hover {
  background: #1e293b;
}

/* Responsive adjustments */
@media (max-width: 480px) {
  :host {
    bottom: 16px;
    right: 16px;
  }
  .applymate-card {
    right: -4px;
    width: calc(100vw - 24px);
  }
}
`;
  function escapeHtml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function renderUI(snapshot) {
    if (!shadowRoot) return;
    const info = snapshot ?? getPageSnapshot();
    const form = info.formDetection;
    const safeTitle = escapeHtml(info.title);
    const safeUrl = escapeHtml(info.url);
    const safePlatform = escapeHtml(form.platform);
    shadowRoot.innerHTML = `
    <style>${SHADOW_STYLES}</style>

    <!-- Floating Trigger Button -->
    <div id="trigger-container" style="${isButtonHidden ? "display: none;" : "display: block;"}">
      <button class="applymate-trigger" id="btn-trigger" aria-label="Open ApplyMate">
        <span class="trigger-icon">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <rect width="20" height="14" x="2" y="6" rx="2"/>
            <path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
          </svg>
        </span>
        <span>ApplyMate</span>
        ${form.detected ? `<span class="trigger-badge"><span class="badge-dot"></span> Form</span>` : ""}
      </button>

      <!-- In-Page Card (Popover) -->
      <div class="applymate-card ${isCardOpen ? "open" : ""}" id="applymate-card" role="dialog" aria-modal="true" aria-label="ApplyMate Assistant">
        <!-- Header -->
        <div class="card-header">
          <div class="header-brand">
            <div class="brand-icon-box">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <rect width="20" height="14" x="2" y="6" rx="2"/>
                <path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
              </svg>
            </div>
            <span class="brand-title">ApplyMate</span>
          </div>
          <div class="header-actions">
            <button class="icon-btn" id="btn-hide" title="Hide floating button for this session" aria-label="Hide button">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                <line x1="1" y1="1" x2="23" y2="23"/>
              </svg>
            </button>
            <button class="icon-btn" id="btn-close" title="Close" aria-label="Close card">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/>
                <line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>

        <!-- Body -->
        <div class="card-body">
          <!-- Page Info -->
          <div class="info-box">
            <div class="info-label">Current Page</div>
            <div class="page-title-text" title="${safeTitle}">${safeTitle}</div>
            <div class="page-url-text" title="${safeUrl}">${safeUrl}</div>
          </div>

          <!-- Form Detection Status -->
          <div class="detection-banner ${form.detected ? "detected" : "not-detected"}">
            <div class="banner-title-row">
              <div class="banner-status-text">
                ${form.detected ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                       <span>Application Form Detected</span>` : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                       <span>No Form Detected</span>`}
              </div>
              ${form.platform !== "None" ? `<span class="platform-pill">${safePlatform}</span>` : ""}
            </div>

            <div class="detection-desc">
              ${form.detected ? `Identified ${form.fieldsCount} form input(s) matching candidate profile fields.` : `Navigate to an online job application or posting form to autofill.`}
            </div>

            ${form.detected && form.detectedFields.length > 0 ? `<div class="fields-chip-list">
                    ${form.detectedFields.map((f) => `<span class="field-chip">${escapeHtml(f)}</span>`).join("")}
                  </div>` : ""}
          </div>

          <!-- Autofill Feedback Slot -->
          <div id="autofill-feedback"></div>
        </div>

        <!-- Footer -->
        <div class="card-footer">
          <button class="btn-autofill" id="btn-autofill" title="Autofill form with ApplyMate profile">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>
            </svg>
            <span id="btn-autofill-text">Autofill Form</span>
          </button>
          <a href="${escapeHtml(getDashboardPageUrl("/profile"))}" target="_blank" rel="noreferrer" class="btn-dashboard" title="Open ApplyMate Candidate Profile">
            <span>Profile</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
              <polyline points="15 3 21 3 21 9"/>
              <line x1="10" y1="14" x2="21" y2="3"/>
            </svg>
          </a>
        </div>
      </div>
    </div>

    <!-- Hidden Restore Pill -->
    <div id="btn-restore" class="restore-pill" style="${isButtonHidden ? "display: flex;" : "display: none;"}">
      <span>ApplyMate</span>
    </div>
  `;
    attachEventHandlers();
  }
  function displayAutofillFeedback(result) {
    if (!shadowRoot) return;
    const feedbackContainer = shadowRoot.getElementById("autofill-feedback");
    const btnAutofill = shadowRoot.getElementById("btn-autofill");
    if (btnAutofill) {
      if (result.success) {
        btnAutofill.classList.add("success");
        btnAutofill.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 6 9 17l-5-5"/>
        </svg>
        <span>Autofilled (${result.filledCount})</span>
      `;
      } else {
        btnAutofill.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <span>No Fields Found</span>
      `;
      }
    }
    if (feedbackContainer) {
      if (result.success) {
        feedbackContainer.className = "autofill-feedback success";
        feedbackContainer.innerHTML = `
        <div class="autofill-summary-header">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 6 9 17l-5-5"/>
          </svg>
          <span>${escapeHtml(result.message)}</span>
        </div>
        <div class="autofill-chips">
          ${result.filledFields.map(
          (f) => `<span class="autofill-chip">${escapeHtml(f.fieldName)}: ${escapeHtml(
            f.valueFilled.length > 20 ? f.valueFilled.slice(0, 18) + "\u2026" : f.valueFilled
          )}</span>`
        ).join("")}
        </div>
      `;
      } else {
        feedbackContainer.className = "autofill-feedback empty";
        feedbackContainer.innerHTML = `
        <div class="autofill-summary-header">
          <span>${escapeHtml(result.message)}</span>
        </div>
      `;
      }
    }
  }
  async function triggerAutofill(options = {}) {
    const emitEventLog = options.emitEventLog ?? true;
    let profile = null;
    try {
      const res = await ext.runtime.sendMessage({ type: "GET_PROFILE" });
      if (res?.type === "GET_PROFILE_RES" && res.payload) {
        profile = res.payload;
      }
    } catch {
    }
    const profileToUse = profile ?? DEFAULT_PROFILE;
    await refreshExtensionSettings();
    const result = executeAutofill(profileToUse, {
      allowPersonalDemographics: Boolean(extensionSettings.allowPersonalDemographics),
      allowRadioCheckbox: true
    });
    if (result.debugLogs?.length) {
      console.debug("[ApplyMate Autofill Debug]", result.debugLogs);
    }
    displayAutofillFeedback(result);
    if (emitEventLog && !result.duplicatePrevented) {
      try {
        ext.runtime.sendMessage({
          type: "EVENT_LOG",
          payload: {
            id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            eventType: "autofill",
            tabHost: location.hostname,
            tabUrl: location.href,
            timestamp: (/* @__PURE__ */ new Date()).toISOString(),
            fieldsFilledCount: result.filledCount,
            detectedFieldsCount: result.totalFieldsFound,
            success: result.success,
            message: result.message
          }
        }).catch(() => {
        });
      } catch {
      }
    }
    return result;
  }
  function attachEventHandlers() {
    if (!shadowRoot) return;
    const btnTrigger = shadowRoot.getElementById("btn-trigger");
    const btnClose = shadowRoot.getElementById("btn-close");
    const btnHide = shadowRoot.getElementById("btn-hide");
    const btnRestore = shadowRoot.getElementById("btn-restore");
    const btnAutofill = shadowRoot.getElementById("btn-autofill");
    const card = shadowRoot.getElementById("applymate-card");
    btnTrigger?.addEventListener("click", (e) => {
      e.stopPropagation();
      isCardOpen = !isCardOpen;
      if (isCardOpen) {
        card?.classList.add("open");
        reportToBackground();
      } else {
        card?.classList.remove("open");
      }
    });
    btnAutofill?.addEventListener("click", async (e) => {
      e.stopPropagation();
      const btnText = shadowRoot?.getElementById("btn-autofill-text");
      if (extensionSettings.confirmBeforeFill && !awaitingConfirmFill) {
        const detected = classifyAllFields(document);
        awaitingConfirmFill = true;
        if (btnText) {
          btnText.textContent = detected.length > 0 ? `Confirm Fill (${detected.length})` : "Confirm Fill";
        }
        const feedbackEl = shadowRoot?.getElementById("autofill-feedback");
        if (feedbackEl) {
          feedbackEl.className = "autofill-feedback empty";
          feedbackEl.innerHTML = `<div class="autofill-summary-header"><span>Preview ready: ${detected.length} field(s) matched. Click Confirm Fill to populate.</span></div>`;
        }
        return;
      }
      awaitingConfirmFill = false;
      if (btnText) btnText.textContent = "Autofilling\u2026";
      await triggerAutofill();
    });
    btnClose?.addEventListener("click", (e) => {
      e.stopPropagation();
      isCardOpen = false;
      card?.classList.remove("open");
    });
    btnHide?.addEventListener("click", (e) => {
      e.stopPropagation();
      isButtonHidden = true;
      isCardOpen = false;
      try {
        sessionStorage.setItem(SESSION_HIDE_KEY, "true");
      } catch {
      }
      renderUI();
    });
    btnRestore?.addEventListener("click", (e) => {
      e.stopPropagation();
      isButtonHidden = false;
      try {
        sessionStorage.removeItem(SESSION_HIDE_KEY);
      } catch {
      }
      renderUI();
    });
    if (!globalOutsideClickBound) {
      globalOutsideClickBound = true;
      window.addEventListener(
        "click",
        (e) => {
          if (!isCardOpen || !shadowRoot) return;
          const path = e.composedPath();
          const host = document.getElementById(HOST_ID);
          if (host && !path.includes(host)) {
            isCardOpen = false;
            shadowRoot.getElementById("applymate-card")?.classList.remove("open");
          }
        },
        { capture: true }
      );
    }
  }
  function initApplyMate(snapshot) {
    if (!extensionSettings.showFloatingButton) {
      document.getElementById(HOST_ID)?.remove();
      shadowRoot = null;
      return;
    }
    const isSupported = isSupportedJobSite();
    if (!isSupported) {
      return;
    }
    try {
      isButtonHidden = sessionStorage.getItem(SESSION_HIDE_KEY) === "true";
    } catch {
      isButtonHidden = false;
    }
    let host = document.getElementById(HOST_ID);
    if (!host) {
      host = document.createElement("div");
      host.id = HOST_ID;
      shadowRoot = host.attachShadow({ mode: "open" });
      document.documentElement.appendChild(host);
    } else if (!shadowRoot && host.shadowRoot) {
      shadowRoot = host.shadowRoot;
    }
    const pageSnapshot = snapshot ?? getPageSnapshot();
    renderUI(pageSnapshot);
    reportToBackground(pageSnapshot);
  }
  function syncObserverState() {
    const shouldObserve = extensionSettings.showFloatingButton && extensionSettings.autoDetect;
    if (shouldObserve && !isObserverActive) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true
      });
      isObserverActive = true;
    } else if (!shouldObserve && isObserverActive) {
      observer.disconnect();
      isObserverActive = false;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (clickRescanTimer) {
        clearTimeout(clickRescanTimer);
        clickRescanTimer = null;
      }
    }
  }
  function bootstrapApplyMate() {
    void refreshExtensionSettings().then(() => {
      syncObserverState();
      initApplyMate();
    });
  }
  if (ext.storage?.onChanged?.addListener) {
    ext.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local" || !changes[EXTERNAL_SETTINGS_KEY]) return;
      extensionSettings = normalizeExtensionSettings(changes[EXTERNAL_SETTINGS_KEY].newValue);
      awaitingConfirmFill = false;
      syncObserverState();
      if (!extensionSettings.showFloatingButton) {
        document.getElementById(HOST_ID)?.remove();
        shadowRoot = null;
      } else {
        initApplyMate();
      }
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrapApplyMate, { once: true });
  } else {
    bootstrapApplyMate();
  }
  var debounceTimer = null;
  function handleDomChange() {
    if (!extensionSettings.showFloatingButton || !extensionSettings.autoDetect) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      const prevDetected = currentFormDetection.detected;
      const prevFieldsCount = currentFormDetection.fieldsCount;
      const prevTypesSig = currentFormDetection.classifiedTypes.join(",");
      const snapshot = getPageSnapshot();
      const nextTypesSig = snapshot.formDetection.classifiedTypes.join(",");
      const stepOrFormChanged = prevDetected !== snapshot.formDetection.detected || prevFieldsCount !== snapshot.formDetection.fieldsCount || prevTypesSig !== nextTypesSig;
      if (stepOrFormChanged) {
        resetAutofillState();
      }
      if (stepOrFormChanged || !document.getElementById(HOST_ID) && isSupportedJobSite()) {
        initApplyMate(snapshot);
      }
    }, 350);
  }
  function mutationHasFormControls(mutations) {
    for (const m of mutations) {
      const targetEl = m.target;
      if (targetEl?.closest?.(`#${HOST_ID}`)) continue;
      for (const node of Array.from(m.addedNodes)) {
        if (node.nodeType !== 1) continue;
        const el = node;
        if (el.id === HOST_ID || el.closest?.(`#${HOST_ID}`)) continue;
        if (el.matches?.("form, input, textarea, select") || el.querySelector?.("form, input, textarea, select")) {
          return true;
        }
      }
    }
    return false;
  }
  document.addEventListener(
    "click",
    (e) => {
      if (!extensionSettings.showFloatingButton || !extensionSettings.autoDetect) return;
      const target = e.target;
      const btn = target?.closest?.("button, [role='button'], input[type='button']");
      if (!btn || btn.closest(`#${HOST_ID}`)) return;
      const label = (btn.textContent || btn.getAttribute("aria-label") || btn.value || "").toLowerCase().trim();
      if (/\b(next|continue|save\s*and\s*continue|proceed|review)\b/.test(label)) {
        if (clickRescanTimer) clearTimeout(clickRescanTimer);
        clickRescanTimer = setTimeout(() => {
          clickRescanTimer = null;
          handleDomChange();
        }, 450);
      }
    },
    { capture: true }
  );
  window.addEventListener("popstate", handleDomChange);
  window.addEventListener("hashchange", handleDomChange);
  var observer = new MutationObserver((mutations) => {
    if (!extensionSettings.showFloatingButton || !extensionSettings.autoDetect) return;
    if (mutationHasFormControls(mutations)) {
      handleDomChange();
    }
  });
  ext.runtime.onMessage.addListener(
    (message, _sender, sendResponse) => {
      if (message.type === "PAGE_INFO_REQ") {
        sendResponse({ type: "PAGE_INFO_RES", payload: getPageSnapshot() });
        return false;
      }
      if (message.type === "INSERT_ANSWER") {
        const payload = message.payload;
        const text = payload?.answer?.trim() ?? "";
        if (!text) {
          sendResponse({
            type: "INSERT_ANSWER_RES",
            payload: { success: false, message: "Answer text is empty." }
          });
          return false;
        }
        const isSafeVisibleTextarea = (ta) => {
          if (ta.disabled || ta.readOnly) return false;
          if (ta.closest("#applymate-extension-root")) return false;
          if (isHiddenOrHoneypot(ta)) return false;
          const meta = extractFieldMetadata(ta);
          if (shouldSkipElement(meta)) return false;
          return true;
        };
        const active = document.activeElement;
        const target = active && active.tagName === "TEXTAREA" && isSafeVisibleTextarea(active) ? active : Array.from(document.querySelectorAll("textarea")).find(
          isSafeVisibleTextarea
        );
        if (!target) {
          sendResponse({
            type: "INSERT_ANSWER_RES",
            payload: {
              success: false,
              message: "No target textarea found on this page. Use Copy instead."
            }
          });
          return false;
        }
        setNativeValue(target, text);
        dispatchInputEvents(target);
        highlightField(target, "success");
        sendResponse({
          type: "INSERT_ANSWER_RES",
          payload: { success: true, message: "Inserted answer into page textarea." }
        });
        return false;
      }
      if (message.type === "ANALYZE_JOB") {
        const payload = message.payload;
        const selectionText = payload?.manualText?.trim() || (payload?.useSelection ? window.getSelection()?.toString().trim() ?? "" : "");
        const analysis = selectionText ? analyzeSelectedText(selectionText, {
          url: location.href,
          platform: currentFormDetection.platform
        }) : analyzeJobPage();
        const response = {
          type: "ANALYZE_JOB_RES",
          payload: analysis
        };
        sendResponse(response);
        return false;
      }
      if (message.type === "RERUN_DETECTION") {
        resetAutofillState();
        const snapshot = getPageSnapshot();
        reportToBackground();
        sendResponse({ type: "PAGE_INFO_RES", payload: snapshot });
        return false;
      }
      if (message.type === "UNDO_AUTOFILL") {
        const undoRes = undoLastAutofill();
        const response = {
          type: "UNDO_AUTOFILL_RES",
          payload: undoRes
        };
        sendResponse(response);
        return false;
      }
      if (message.type === "FILL_SINGLE_FIELD") {
        const payload = message.payload;
        (async () => {
          let profile = null;
          try {
            const res = await ext.runtime.sendMessage({ type: "GET_PROFILE" });
            if (res?.type === "GET_PROFILE_RES" && res.payload) profile = res.payload;
          } catch {
          }
          const result = payload ? fillSingleField(payload.fieldId, profile ?? DEFAULT_PROFILE, payload.customValue) : { success: false, message: "Missing fieldId." };
          const response = {
            type: "FILL_SINGLE_FIELD_RES",
            payload: result
          };
          sendResponse(response);
        })();
        return true;
      }
      if (message.type === "TRIGGER_AUTOFILL") {
        triggerAutofill({ emitEventLog: false }).then((res) => {
          const response = {
            type: "AUTOFILL_RES",
            payload: res
          };
          sendResponse(response);
        });
        return true;
      }
      return false;
    }
  );
})();

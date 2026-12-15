"use strict";
(() => {
  // src/lib/profile/defaultProfile.ts
  var EMPTY_PROFILE = {
    personal: {
      firstName: "",
      lastName: "",
      professionalTitle: "",
      email: "",
      phone: "",
      location: "",
      bio: ""
    },
    social: {
      linkedin: "",
      github: "",
      portfolio: ""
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
      willingToRelocate: false
    },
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
    const pickStr = (rec, key, fallback, label) => {
      if (typeof rec[key] === "string") return rec[key];
      issues.push(`Repaired invalid/missing '${label}'.`);
      return fallback;
    };
    const pickBool = (rec, key, fallback, label) => {
      if (typeof rec[key] === "boolean") return rec[key];
      issues.push(`Repaired invalid/missing '${label}'.`);
      return fallback;
    };
    const normalizeStringList = (val) => Array.from(
      new Set(
        (Array.isArray(val) ? val : []).filter((s) => typeof s === "string").map((s) => s.trim()).filter(Boolean)
      )
    );
    let personal = base.personal;
    if (!obj.personal || typeof obj.personal !== "object" || Array.isArray(obj.personal)) {
      issues.push("Missing or invalid personal section; restored default.");
    } else {
      const rawP = obj.personal;
      personal = {
        firstName: pickStr(rawP, "firstName", base.personal.firstName, "personal.firstName"),
        lastName: pickStr(rawP, "lastName", base.personal.lastName, "personal.lastName"),
        professionalTitle: pickStr(
          rawP,
          "professionalTitle",
          base.personal.professionalTitle,
          "personal.professionalTitle"
        ),
        email: pickStr(rawP, "email", base.personal.email, "personal.email"),
        phone: pickStr(rawP, "phone", base.personal.phone, "personal.phone"),
        location: pickStr(rawP, "location", base.personal.location, "personal.location"),
        bio: pickStr(rawP, "bio", base.personal.bio, "personal.bio")
      };
    }
    let social = base.social;
    if (!obj.social || typeof obj.social !== "object" || Array.isArray(obj.social)) {
      issues.push("Missing social links section; restored default.");
    } else {
      const rawS = obj.social;
      const sanitizeSocialUrl = (val, fallback, label) => {
        if (typeof val !== "string") {
          issues.push(`Repaired invalid '${label}'.`);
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
      social = {
        linkedin: sanitizeSocialUrl(rawS.linkedin, base.social.linkedin, "social.linkedin"),
        github: sanitizeSocialUrl(rawS.github, base.social.github, "social.github"),
        portfolio: sanitizeSocialUrl(rawS.portfolio, base.social.portfolio, "social.portfolio")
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
          grade: typeof eduObj.grade === "string" ? eduObj.grade : ""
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
        )
      };
    }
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
        updatedAt
      }
    };
  }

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
  var EXTERNAL_STORAGE_PROFILE_KEY = "applymate_profile";
  var EXTERNAL_SETUP_COMPLETED_KEY = "applymate_setup_completed";
  var EXTERNAL_EVENT_LOGS_KEY = "applymate_event_logs";
  var EXTERNAL_SETTINGS_KEY = "applymate_settings";
  var MAX_EVENT_LOGS = 50;
  var DEFAULT_EXTENSION_SETTINGS = {
    showFloatingButton: true,
    autoDetect: true,
    confirmBeforeFill: true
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
      updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : void 0
    };
  }
  function extractSenderOrigin(sender) {
    if (!sender) return null;
    if (typeof sender.origin === "string" && sender.origin.trim()) {
      return sender.origin.trim().replace(/\/+$/, "");
    }
    if (typeof sender.url === "string" && sender.url.trim()) {
      try {
        return new URL(sender.url).origin;
      } catch {
        return null;
      }
    }
    return null;
  }
  function isAllowedExternalOrigin(origin, extraOrigins = []) {
    if (!origin) return false;
    const allowlist = getAllowedDashboardOrigins(extraOrigins);
    return allowlist.includes(origin.replace(/\/+$/, ""));
  }
  function validateSyncedProfilePayload(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { valid: false, reason: "Profile sync payload must be a JSON object." };
    }
    const obj = raw;
    if (!obj.personal || typeof obj.personal !== "object" || Array.isArray(obj.personal)) {
      return { valid: false, reason: "Missing required 'personal' object in CandidateProfile." };
    }
    const personal = obj.personal;
    if (typeof personal.firstName !== "string" || typeof personal.email !== "string") {
      return {
        valid: false,
        reason: "Malformed 'personal' section: 'firstName' and 'email' must be strings."
      };
    }
    if (!obj.social || typeof obj.social !== "object" || Array.isArray(obj.social)) {
      return { valid: false, reason: "Missing required 'social' object in CandidateProfile." };
    }
    if (!Array.isArray(obj.experience)) {
      return { valid: false, reason: "Missing required 'experience' array in CandidateProfile." };
    }
    if (!Array.isArray(obj.education)) {
      return { valid: false, reason: "Missing required 'education' array in CandidateProfile." };
    }
    if (!Array.isArray(obj.skills)) {
      return { valid: false, reason: "Missing required 'skills' array in CandidateProfile." };
    }
    if (!obj.preferences || typeof obj.preferences !== "object" || Array.isArray(obj.preferences)) {
      return { valid: false, reason: "Missing required 'preferences' object in CandidateProfile." };
    }
    const sanitized = sanitizeProfileData(raw);
    return { valid: true, profile: sanitized.profile };
  }
  var EventLogQueue = class {
    constructor(onChange) {
      this.events = [];
      this.onChange = onChange;
    }
    hydrate(entries) {
      if (!Array.isArray(entries)) return;
      const seen = new Set(this.events.map((e) => e.id));
      for (const item of entries) {
        if (item && typeof item === "object" && typeof item.id === "string") {
          const entry = item;
          if (!seen.has(entry.id)) {
            seen.add(entry.id);
            this.events.push(entry);
          }
        }
      }
      if (this.events.length > MAX_EVENT_LOGS) {
        this.events.length = MAX_EVENT_LOGS;
      }
    }
    push(entry) {
      this.events.unshift(entry);
      if (this.events.length > MAX_EVENT_LOGS) {
        this.events.length = MAX_EVENT_LOGS;
      }
      this.onChange?.([...this.events]);
    }
    read(clear = true) {
      const snapshot = [...this.events];
      if (clear) {
        this.events = [];
        this.onChange?.([]);
      }
      return snapshot;
    }
    size() {
      return this.events.length;
    }
  };
  async function handleExternalBridgeMessage(message, sender, storage, eventQueue, extraOrigins = []) {
    const origin = extractSenderOrigin(sender);
    if (!isAllowedExternalOrigin(origin, extraOrigins)) {
      return {
        type: "PROFILE_SYNC_RES",
        payload: {
          success: false,
          reason: `Untrusted origin rejected: ${origin ?? "unknown"}`
        }
      };
    }
    if (!message || typeof message !== "object") {
      return {
        type: "PROFILE_SYNC_RES",
        payload: { success: false, reason: "Invalid message format." }
      };
    }
    const msg = message;
    if (msg.type === "PROFILE_SYNC_PUSH") {
      const check = validateSyncedProfilePayload(msg.payload);
      if (!check.valid) {
        return {
          type: "PROFILE_SYNC_RES",
          payload: { success: false, reason: check.reason }
        };
      }
      const updatedProfile = {
        ...check.profile,
        updatedAt: check.profile.updatedAt || (/* @__PURE__ */ new Date()).toISOString()
      };
      const hasIdentity = updatedProfile.personal.firstName.trim().length > 0 && updatedProfile.personal.email.trim().length > 0;
      try {
        await storage.set({
          [EXTERNAL_STORAGE_PROFILE_KEY]: updatedProfile,
          [EXTERNAL_SETUP_COMPLETED_KEY]: hasIdentity
        });
        return {
          type: "PROFILE_SYNC_RES",
          payload: {
            success: true,
            updatedAt: updatedProfile.updatedAt
          }
        };
      } catch {
        return {
          type: "PROFILE_SYNC_RES",
          payload: {
            success: false,
            reason: "Failed to persist profile into extension storage."
          }
        };
      }
    }
    if (msg.type === "SETTINGS_SYNC_PUSH") {
      if (!msg.payload || typeof msg.payload !== "object" || Array.isArray(msg.payload)) {
        return {
          type: "SETTINGS_SYNC_RES",
          payload: { success: false, reason: "Malformed extension settings payload." }
        };
      }
      const normalized = {
        ...normalizeExtensionSettings(msg.payload),
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      try {
        await storage.set({ [EXTERNAL_SETTINGS_KEY]: normalized });
        return {
          type: "SETTINGS_SYNC_RES",
          payload: { success: true, settings: normalized }
        };
      } catch {
        return {
          type: "SETTINGS_SYNC_RES",
          payload: { success: false, reason: "Failed to persist extension settings." }
        };
      }
    }
    if (msg.type === "GET_EVENT_LOG") {
      const payload = msg.payload ?? {};
      const events = eventQueue.read(payload.clear !== false);
      return {
        type: "GET_EVENT_LOG_RES",
        payload: {
          success: true,
          events
        }
      };
    }
    if (msg.type === "PING") {
      return {
        type: "PONG",
        payload: { version: "1.0.0" }
      };
    }
    return {
      type: "PROFILE_SYNC_RES",
      payload: {
        success: false,
        reason: `Message type '${String(msg.type)}' is not permitted on external bridge.`
      }
    };
  }

  // extension/src/backgroundRouter.ts
  var ROUTER_PROFILE_KEY = "applymate_profile";
  function getHostFromUrl(urlStr) {
    try {
      return new URL(urlStr).hostname;
    } catch {
      return "\u2014";
    }
  }
  function isTrustedInternalSender(sender, runtimeId) {
    if (sender.id && runtimeId && sender.id !== runtimeId) {
      return false;
    }
    return true;
  }
  function makeRelayFallback(messageType, reason) {
    if (messageType === "TRIGGER_AUTOFILL") {
      return {
        type: "AUTOFILL_RES",
        payload: {
          success: false,
          filledCount: 0,
          totalFieldsFound: 0,
          filledFields: [],
          summary: {
            detectedFields: 0,
            filledFields: 0,
            skippedFields: 0,
            failedFields: 0,
            manualAttentionFields: 0
          },
          message: reason
        }
      };
    }
    if (messageType === "RERUN_DETECTION") {
      return { type: "PAGE_INFO_RES", payload: null };
    }
    if (messageType === "ANALYZE_JOB") {
      return {
        type: "ANALYZE_JOB_RES",
        payload: {
          companyName: "",
          jobTitle: "",
          jobDescription: "",
          requiredSkills: [],
          preferredSkills: [],
          experienceRequired: "",
          location: "",
          employmentType: "",
          platform: "None",
          sourceUrl: "",
          extractedAt: (/* @__PURE__ */ new Date()).toISOString()
        }
      };
    }
    if (messageType === "INSERT_ANSWER") {
      return {
        type: "INSERT_ANSWER_RES",
        payload: { success: false, message: reason }
      };
    }
    if (messageType === "UNDO_AUTOFILL") {
      return {
        type: "UNDO_AUTOFILL_RES",
        payload: { success: false, restoredCount: 0, message: reason }
      };
    }
    return {
      type: "FILL_SINGLE_FIELD_RES",
      payload: { success: false, message: reason }
    };
  }
  async function routeInternalMessage(message, sender, deps) {
    if (!isTrustedInternalSender(sender, deps.runtimeId)) {
      return null;
    }
    switch (message.type) {
      case "PAGE_INFO": {
        const tabId = sender.tab?.id;
        if (tabId !== void 0 && message.payload) {
          deps.tabPageInfo.set(tabId, message.payload);
        }
        const res = { type: "PAGE_INFO_RES", payload: null };
        return res;
      }
      case "PAGE_INFO_REQ": {
        const activeTab = await deps.queryActiveTab();
        if (!activeTab || activeTab.id === void 0) {
          return { type: "PAGE_INFO_RES", payload: null };
        }
        const cached = deps.tabPageInfo.get(activeTab.id);
        if (cached) {
          return { type: "PAGE_INFO_RES", payload: cached };
        }
        if (activeTab.url) {
          const fallback = {
            title: activeTab.title || "(Untitled Page)",
            url: activeTab.url,
            host: getHostFromUrl(activeTab.url),
            timestamp: Date.now(),
            formDetection: {
              detected: false,
              platform: "None",
              fieldsCount: 0,
              hasResumeUpload: false,
              detectedFields: [],
              classifiedTypes: [],
              confidence: "none"
            }
          };
          deps.tabPageInfo.set(activeTab.id, fallback);
          return { type: "PAGE_INFO_RES", payload: fallback };
        }
        return { type: "PAGE_INFO_RES", payload: null };
      }
      case "GET_PROFILE": {
        const res = await deps.readStorage(ROUTER_PROFILE_KEY);
        const raw = res?.[ROUTER_PROFILE_KEY];
        const profile = raw ? sanitizeProfileData(raw).profile : DEFAULT_PROFILE;
        const response = {
          type: "GET_PROFILE_RES",
          payload: profile
        };
        return response;
      }
      case "GET_SETTINGS": {
        const res = await deps.readStorage(EXTERNAL_SETTINGS_KEY);
        const settings = normalizeExtensionSettings(res?.[EXTERNAL_SETTINGS_KEY]);
        return { type: "GET_SETTINGS_RES", payload: settings };
      }
      case "TRIGGER_AUTOFILL":
      case "UNDO_AUTOFILL":
      case "FILL_SINGLE_FIELD":
      case "RERUN_DETECTION":
      case "ANALYZE_JOB":
      case "INSERT_ANSWER": {
        await deps.ensureEventLogHydrated();
        const activeTab = await deps.queryActiveTab();
        if (!activeTab || activeTab.id === void 0) {
          return makeRelayFallback(message.type, "No active tab found.");
        }
        const response = await deps.sendMessageToTab(activeTab.id, message);
        if (response) {
          const tabHost = getHostFromUrl(activeTab.url ?? "");
          const timestamp = (/* @__PURE__ */ new Date()).toISOString();
          const id = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          if (message.type === "TRIGGER_AUTOFILL" && response.type === "AUTOFILL_RES") {
            const p = response.payload;
            if (p && !p.duplicatePrevented) {
              deps.eventLogQueue.push({
                id,
                eventType: "autofill",
                tabHost,
                tabUrl: activeTab.url,
                timestamp,
                fieldsFilledCount: p.filledCount,
                detectedFieldsCount: p.totalFieldsFound,
                success: p.success,
                message: p.message
              });
            }
          } else if (message.type === "UNDO_AUTOFILL" && response.type === "UNDO_AUTOFILL_RES") {
            const p = response.payload;
            if (p) {
              deps.eventLogQueue.push({
                id,
                eventType: "undo",
                tabHost,
                tabUrl: activeTab.url,
                timestamp,
                fieldsFilledCount: p.restoredCount,
                detectedFieldsCount: p.restoredCount,
                success: p.success,
                message: p.message
              });
            }
          } else if (message.type === "FILL_SINGLE_FIELD" && response.type === "FILL_SINGLE_FIELD_RES") {
            const p = response.payload;
            if (p) {
              deps.eventLogQueue.push({
                id,
                eventType: "manual_fill",
                tabHost,
                tabUrl: activeTab.url,
                timestamp,
                fieldsFilledCount: p.success ? 1 : 0,
                detectedFieldsCount: 1,
                success: p.success,
                message: p.message
              });
            }
          }
        }
        return response ?? makeRelayFallback(message.type, "Could not reach page content script.");
      }
      case "PING": {
        const pong = {
          type: "PONG",
          payload: { version: deps.extensionVersion }
        };
        return pong;
      }
      case "EVENT_LOG": {
        await deps.ensureEventLogHydrated();
        if (message.payload) {
          deps.eventLogQueue.push(message.payload);
        }
        return { type: "PONG", payload: { version: deps.extensionVersion } };
      }
      case "GET_EVENT_LOG": {
        await deps.ensureEventLogHydrated();
        if (sender.tab) {
          return handleExternalBridgeMessage(
            message,
            { origin: sender.origin, url: sender.tab.url },
            { set: deps.writeStorage },
            deps.eventLogQueue
          );
        }
        const events = deps.eventLogQueue.read(message.payload?.clear !== false);
        return {
          type: "GET_EVENT_LOG_RES",
          payload: { success: true, events }
        };
      }
      case "SETTINGS_SYNC_PUSH":
      case "PROFILE_SYNC_PUSH": {
        return handleExternalBridgeMessage(
          message,
          { origin: sender.origin, url: sender.tab?.url },
          { set: deps.writeStorage },
          deps.eventLogQueue
        );
      }
      default:
        return null;
    }
  }

  // extension/src/background.ts
  var ext = typeof browser !== "undefined" ? browser : chrome;
  var USES_PROMISE_API = typeof browser !== "undefined";
  var EXTENSION_VERSION = "1.0.0";
  var ROUTABLE_INTERNAL_TYPES = /* @__PURE__ */ new Set([
    "PAGE_INFO",
    "PAGE_INFO_REQ",
    "GET_PROFILE",
    "GET_SETTINGS",
    "TRIGGER_AUTOFILL",
    "UNDO_AUTOFILL",
    "FILL_SINGLE_FIELD",
    "RERUN_DETECTION",
    "ANALYZE_JOB",
    "INSERT_ANSWER",
    "PING",
    "EVENT_LOG",
    "GET_EVENT_LOG",
    "SETTINGS_SYNC_PUSH",
    "PROFILE_SYNC_PUSH"
  ]);
  var tabPageInfo = /* @__PURE__ */ new Map();
  var eventLogQueue = new EventLogQueue((events) => {
    void writeExtensionStorage({ [EXTERNAL_EVENT_LOGS_KEY]: events }).catch(() => {
    });
  });
  var eventLogHydrated = false;
  async function ensureEventLogHydrated() {
    if (eventLogHydrated) return;
    eventLogHydrated = true;
    const data = await readExtensionStorage(EXTERNAL_EVENT_LOGS_KEY);
    eventLogQueue.hydrate(data?.[EXTERNAL_EVENT_LOGS_KEY]);
  }
  function writeExtensionStorage(items) {
    return new Promise((resolve, reject) => {
      try {
        const maybePromise = ext.storage.local.set(items, () => {
          const err = ext.runtime?.lastError;
          if (err) reject(new Error(err.message));
          else resolve();
        });
        if (maybePromise && typeof maybePromise === "object" && "then" in maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(resolve, reject);
        }
      } catch (e) {
        reject(e);
      }
    });
  }
  ext.runtime.onInstalled.addListener(({ reason }) => {
    console.log(`[ApplyMate SW] Installed/Updated \u2014 reason: ${reason}`);
  });
  ext.tabs.onRemoved.addListener((tabId) => {
    tabPageInfo.delete(tabId);
  });
  function readExtensionStorage(key) {
    return new Promise((resolve) => {
      try {
        if (USES_PROMISE_API) {
          const promise = ext.storage.local.get(key);
          Promise.resolve(promise).then((res) => resolve(res ?? {})).catch(() => resolve({}));
          return;
        }
        ext.storage.local.get(key, (res) => {
          if (ext.runtime?.lastError) resolve({});
          else resolve(res ?? {});
        });
      } catch {
        resolve({});
      }
    });
  }
  function queryActiveTab() {
    return new Promise((resolve) => {
      try {
        if (USES_PROMISE_API) {
          const promise = ext.tabs.query({ active: true, currentWindow: true });
          Promise.resolve(promise).then((tabs) => resolve(tabs?.[0] ?? null)).catch(() => resolve(null));
          return;
        }
        ext.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (ext.runtime?.lastError) resolve(null);
          else resolve(tabs?.[0] ?? null);
        });
      } catch {
        resolve(null);
      }
    });
  }
  function sendMessageToTab(tabId, message) {
    return new Promise((resolve) => {
      try {
        if (USES_PROMISE_API) {
          const promise = ext.tabs.sendMessage(tabId, message);
          Promise.resolve(promise).then((res) => resolve(res ?? null)).catch(() => resolve(null));
          return;
        }
        ext.tabs.sendMessage(tabId, message, (res) => {
          if (ext.runtime?.lastError) resolve(null);
          else resolve(res ?? null);
        });
      } catch {
        resolve(null);
      }
    });
  }
  var routerDeps = {
    extensionVersion: EXTENSION_VERSION,
    get runtimeId() {
      return ext.runtime?.id;
    },
    tabPageInfo,
    eventLogQueue,
    ensureEventLogHydrated,
    readStorage: readExtensionStorage,
    writeStorage: writeExtensionStorage,
    queryActiveTab,
    sendMessageToTab
  };
  ext.runtime.onMessage.addListener(
    (message, sender, sendResponse) => {
      if (!isTrustedInternalSender(sender, ext.runtime?.id)) {
        return false;
      }
      if (!message || !ROUTABLE_INTERNAL_TYPES.has(message.type)) {
        return false;
      }
      void routeInternalMessage(message, sender, routerDeps).then((response) => {
        if (response) {
          sendResponse(response);
        }
      }).catch(() => {
        if (message.type === "SETTINGS_SYNC_PUSH" || message.type === "PROFILE_SYNC_PUSH") {
          sendResponse({
            type: message.type === "SETTINGS_SYNC_PUSH" ? "SETTINGS_SYNC_RES" : "PROFILE_SYNC_RES",
            payload: { success: false, reason: "Unexpected bridge failure." }
          });
          return;
        }
        sendResponse(makeRelayFallback(message.type, "Unexpected background router error."));
      });
      return true;
    }
  );
  if (ext.runtime?.onMessageExternal?.addListener) {
    ext.runtime.onMessageExternal.addListener(
      (message, sender, sendResponse) => {
        void ensureEventLogHydrated().then(
          () => handleExternalBridgeMessage(
            message,
            sender,
            { set: writeExtensionStorage },
            eventLogQueue
          )
        ).then((res) => sendResponse(res)).catch(
          () => sendResponse({
            type: "PROFILE_SYNC_RES",
            payload: { success: false, reason: "Unexpected bridge failure." }
          })
        );
        return true;
      }
    );
  }
})();

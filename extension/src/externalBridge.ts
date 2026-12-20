/**
 * ApplyMate — External Bridge & Event Log Handler
 *
 * Pure, testable handler for `runtime.onMessageExternal`.
 * Enforces:
 *  1. Strict `sender.origin` allowlist (centralized in `src/lib/security/origins.ts`).
 *  2. Message-type allowlist (`PROFILE_SYNC_PUSH` and `GET_EVENT_LOG` only).
 *  3. CandidateProfile schema validation + sanitization before overwriting storage.
 */

import type { CandidateProfile } from "../../src/types/profile.ts";
import { sanitizeProfileData } from "../../src/lib/storage/sanitizer.ts";
import { getAllowedDashboardOrigins } from "../../src/lib/security/origins.ts";
import type {
  AutofillEventLog,
  ExtensionSettings,
  GetEventLogPayload,
  GetEventLogResMessage,
  PongMessage,
  ProfileSyncResMessage,
  SettingsSyncResMessage,
} from "./types.ts";

export const DASHBOARD_BRIDGE_CHANNEL = "APPLYMATE_DASHBOARD_BRIDGE";
export const EXTERNAL_STORAGE_PROFILE_KEY = "applymate_profile";
export const EXTERNAL_SETUP_COMPLETED_KEY = "applymate_setup_completed";
export const EXTERNAL_EVENT_LOGS_KEY = "applymate_event_logs";
export const EXTERNAL_SETTINGS_KEY = "applymate_settings";
const MAX_EVENT_LOGS = 50;

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
  showFloatingButton: true,
  autoDetect: true,
  confirmBeforeFill: true,
  allowPersonalDemographics: false,
};

export function normalizeExtensionSettings(raw: unknown): ExtensionSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_EXTENSION_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    showFloatingButton:
      typeof obj.showFloatingButton === "boolean"
        ? obj.showFloatingButton
        : DEFAULT_EXTENSION_SETTINGS.showFloatingButton,
    autoDetect:
      typeof obj.autoDetect === "boolean"
        ? obj.autoDetect
        : DEFAULT_EXTENSION_SETTINGS.autoDetect,
    confirmBeforeFill:
      typeof obj.confirmBeforeFill === "boolean"
        ? obj.confirmBeforeFill
        : DEFAULT_EXTENSION_SETTINGS.confirmBeforeFill,
    allowPersonalDemographics:
      typeof obj.allowPersonalDemographics === "boolean"
        ? obj.allowPersonalDemographics
        : DEFAULT_EXTENSION_SETTINGS.allowPersonalDemographics,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : undefined,
  };
}

export function isAllowedBridgeForwardType(type: unknown): boolean {
  return (
    type === "PROFILE_SYNC_PUSH" ||
    type === "SETTINGS_SYNC_PUSH" ||
    type === "GET_EVENT_LOG" ||
    type === "PING"
  );
}

export interface ExternalStorageWriter {
  set(items: Record<string, unknown>): Promise<void>;
}

export interface ExternalSenderInfo {
  id?: string;
  origin?: string;
  url?: string;
}

/**
 * Resolves and validates external sender origin (never relies on `sender.id` alone).
 */
export function extractSenderOrigin(sender: ExternalSenderInfo | null | undefined): string | null {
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

export function isAllowedExternalOrigin(
  origin: string | null,
  extraOrigins: string[] = []
): boolean {
  if (!origin) return false;
  const allowlist = getAllowedDashboardOrigins(extraOrigins);
  return allowlist.includes(origin.replace(/\/+$/, ""));
}

/**
 * Validates that an incoming PROFILE_SYNC_PUSH payload contains required
 * top-level CandidateProfile fields before sanitizing & writing to storage.
 */
export function validateSyncedProfilePayload(
  raw: unknown
): { valid: true; profile: CandidateProfile } | { valid: false; reason: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, reason: "Profile sync payload must be a JSON object." };
  }

  const obj = raw as Record<string, unknown>;
  if (!obj.personal || typeof obj.personal !== "object" || Array.isArray(obj.personal)) {
    return { valid: false, reason: "Missing required 'personal' object in CandidateProfile." };
  }

  const personal = obj.personal as Record<string, unknown>;
  if (typeof personal.firstName !== "string" || typeof personal.email !== "string") {
    return {
      valid: false,
      reason: "Malformed 'personal' section: 'firstName' and 'email' must be strings.",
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

export function hasCandidateIdentity(profile: CandidateProfile): boolean {
  return (
    profile.personal.firstName.trim().length > 0 &&
    profile.personal.email.trim().length > 0
  );
}

export class EventLogQueue {
  private events: AutofillEventLog[] = [];
  private onChange?: (events: AutofillEventLog[]) => void;

  constructor(onChange?: (events: AutofillEventLog[]) => void) {
    this.onChange = onChange;
  }

  hydrate(entries: unknown): void {
    if (!Array.isArray(entries)) return;
    const seen = new Set(this.events.map((e) => e.id));
    for (const item of entries) {
      if (item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string") {
        const entry = item as AutofillEventLog;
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

  push(entry: AutofillEventLog): void {
    if (entry.id && this.events.some((existing) => existing.id === entry.id)) {
      return;
    }
    this.events.unshift(entry);
    if (this.events.length > MAX_EVENT_LOGS) {
      this.events.length = MAX_EVENT_LOGS;
    }
    this.onChange?.([...this.events]);
  }

  read(clear = true): AutofillEventLog[] {
    const snapshot = [...this.events];
    if (clear) {
      this.events = [];
      this.onChange?.([]);
    }
    return snapshot;
  }

  size(): number {
    return this.events.length;
  }
}

export async function handleExternalBridgeMessage(
  message: unknown,
  sender: ExternalSenderInfo | null | undefined,
  storage: ExternalStorageWriter,
  eventQueue: EventLogQueue,
  extraOrigins: string[] = []
): Promise<ProfileSyncResMessage | SettingsSyncResMessage | GetEventLogResMessage | PongMessage> {
  const origin = extractSenderOrigin(sender);
  if (!isAllowedExternalOrigin(origin, extraOrigins)) {
    return {
      type: "PROFILE_SYNC_RES",
      payload: {
        success: false,
        reason: `Untrusted origin rejected: ${origin ?? "unknown"}`,
      },
    };
  }

  if (!message || typeof message !== "object") {
    return {
      type: "PROFILE_SYNC_RES",
      payload: { success: false, reason: "Invalid message format." },
    };
  }

  const msg = message as { type?: unknown; payload?: unknown };

  if (msg.type === "PROFILE_SYNC_PUSH") {
    const check = validateSyncedProfilePayload(msg.payload);
    if (!check.valid) {
      return {
        type: "PROFILE_SYNC_RES",
        payload: { success: false, reason: check.reason },
      };
    }

    const updatedProfile: CandidateProfile = {
      ...check.profile,
      updatedAt: check.profile.updatedAt || new Date().toISOString(),
    };

    const hasIdentity = hasCandidateIdentity(updatedProfile);

    try {
      await storage.set({
        [EXTERNAL_STORAGE_PROFILE_KEY]: updatedProfile,
        [EXTERNAL_SETUP_COMPLETED_KEY]: hasIdentity,
      });
      return {
        type: "PROFILE_SYNC_RES",
        payload: {
          success: true,
          updatedAt: updatedProfile.updatedAt,
        },
      };
    } catch {
      return {
        type: "PROFILE_SYNC_RES",
        payload: {
          success: false,
          reason: "Failed to persist profile into extension storage.",
        },
      };
    }
  }

  if (msg.type === "SETTINGS_SYNC_PUSH") {
    if (!msg.payload || typeof msg.payload !== "object" || Array.isArray(msg.payload)) {
      return {
        type: "SETTINGS_SYNC_RES",
        payload: { success: false, reason: "Malformed extension settings payload." },
      };
    }
    const normalized: ExtensionSettings = {
      ...normalizeExtensionSettings(msg.payload),
      updatedAt: new Date().toISOString(),
    };
    try {
      await storage.set({ [EXTERNAL_SETTINGS_KEY]: normalized });
      return {
        type: "SETTINGS_SYNC_RES",
        payload: { success: true, settings: normalized },
      };
    } catch {
      return {
        type: "SETTINGS_SYNC_RES",
        payload: { success: false, reason: "Failed to persist extension settings." },
      };
    }
  }

  if (msg.type === "GET_EVENT_LOG") {
    const payload = (msg.payload ?? {}) as GetEventLogPayload;
    const events = eventQueue.read(payload.clear !== false);
    return {
      type: "GET_EVENT_LOG_RES",
      payload: {
        success: true,
        events,
      },
    };
  }

  if (msg.type === "PING") {
    return {
      type: "PONG",
      payload: { version: "1.0.0" },
    };
  }

  return {
    type: "PROFILE_SYNC_RES",
    payload: {
      success: false,
      reason: `Message type '${String(msg.type)}' is not permitted on external bridge.`,
    },
  };
}


/**
 * ApplyMate — Pure Internal Background Message Router
 *
 * Extracted from `background.ts` so every internal message flow
 * (PING, PAGE_INFO, PAGE_INFO_REQ, GET_PROFILE, GET_SETTINGS,
 * TRIGGER_AUTOFILL, UNDO_AUTOFILL, FILL_SINGLE_FIELD, RERUN_DETECTION,
 * ANALYZE_JOB, INSERT_ANSWER, EVENT_LOG, GET_EVENT_LOG, PROFILE_SYNC_PUSH,
 * SETTINGS_SYNC_PUSH) is cleanly unit-testable without browser globals.
 */

import type { CandidateProfile } from "../../src/types/profile.ts";
import { DEFAULT_PROFILE } from "../../src/lib/profile/defaultProfile.ts";
import { sanitizeProfileData } from "../../src/lib/storage/sanitizer.ts";
import type {
  AnyMessage,
  AutofillResMessage,
  FillSingleFieldResMessage,
  GetProfileResMessage,
  PageInfoPayload,
  PageInfoResMessage,
  PongMessage,
  UndoAutofillResMessage,
} from "./types.ts";
import {
  EventLogQueue,
  EXTERNAL_SETTINGS_KEY,
  EXTERNAL_SETUP_COMPLETED_KEY,
  handleExternalBridgeMessage,
  hasCandidateIdentity,
  normalizeExtensionSettings,
} from "./externalBridge.ts";

export const ROUTER_PROFILE_KEY = "applymate_profile";

export interface RouterSenderInfo {
  id?: string;
  origin?: string;
  tab?: { id?: number; url?: string };
}

export interface RouterTabInfo {
  id?: number;
  url?: string;
  title?: string;
}

export interface BackgroundRouterDeps {
  extensionVersion: string;
  runtimeId?: string;
  tabPageInfo: Map<number, PageInfoPayload>;
  eventLogQueue: EventLogQueue;
  ensureEventLogHydrated: () => Promise<void>;
  readStorage: (key: string) => Promise<Record<string, unknown>>;
  writeStorage: (items: Record<string, unknown>) => Promise<void>;
  queryActiveTab: () => Promise<RouterTabInfo | null>;
  sendMessageToTab: (tabId: number, message: AnyMessage) => Promise<AnyMessage | null>;
}

export function getHostFromUrl(urlStr: string): string {
  try {
    return new URL(urlStr).hostname;
  } catch {
    return "—";
  }
}

export function isTrustedInternalSender(
  sender: RouterSenderInfo,
  runtimeId?: string
): boolean {
  if (sender.id && runtimeId && sender.id !== runtimeId) {
    return false;
  }
  return true;
}

export function makeRelayFallback(
  messageType: AnyMessage["type"],
  reason: string
): AnyMessage {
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
          manualAttentionFields: 0,
        },
        message: reason,
      },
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
        extractedAt: new Date().toISOString(),
      },
    };
  }
  if (messageType === "INSERT_ANSWER") {
    return {
      type: "INSERT_ANSWER_RES",
      payload: { success: false, message: reason },
    };
  }
  if (messageType === "UNDO_AUTOFILL") {
    return {
      type: "UNDO_AUTOFILL_RES",
      payload: { success: false, restoredCount: 0, message: reason },
    };
  }
  return {
    type: "FILL_SINGLE_FIELD_RES",
    payload: { success: false, message: reason },
  };
}

export async function routeInternalMessage(
  message: AnyMessage,
  sender: RouterSenderInfo,
  deps: BackgroundRouterDeps
): Promise<AnyMessage | null> {
  if (!isTrustedInternalSender(sender, deps.runtimeId)) {
    return null;
  }

  switch (message.type) {
    case "PAGE_INFO": {
      const tabId = sender.tab?.id;
      if (tabId !== undefined && message.payload) {
        deps.tabPageInfo.set(tabId, message.payload);
      }
      const res: PageInfoResMessage = { type: "PAGE_INFO_RES", payload: null };
      return res;
    }

    case "PAGE_INFO_REQ": {
      const activeTab = await deps.queryActiveTab();
      if (!activeTab || activeTab.id === undefined) {
        return { type: "PAGE_INFO_RES", payload: null };
      }

      const cached = deps.tabPageInfo.get(activeTab.id);
      if (cached) {
        return { type: "PAGE_INFO_RES", payload: cached };
      }

      if (activeTab.url) {
        const fallback: PageInfoPayload = {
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
            confidence: "none",
          },
        };
        deps.tabPageInfo.set(activeTab.id, fallback);
        return { type: "PAGE_INFO_RES", payload: fallback };
      }

      return { type: "PAGE_INFO_RES", payload: null };
    }

    case "GET_PROFILE": {
      const res = await deps.readStorage(ROUTER_PROFILE_KEY);
      const raw = res?.[ROUTER_PROFILE_KEY];
      const profile: CandidateProfile = raw
        ? sanitizeProfileData(raw).profile
        : DEFAULT_PROFILE;
      const response: GetProfileResMessage = {
        type: "GET_PROFILE_RES",
        payload: profile,
      };
      return response;
    }

    case "GET_SETTINGS": {
      const res = await deps.readStorage(EXTERNAL_SETTINGS_KEY);
      const settings = normalizeExtensionSettings(res?.[EXTERNAL_SETTINGS_KEY]);
      return { type: "GET_SETTINGS_RES", payload: settings };
    }

    case "SAVE_PROFILE": {
      if (sender.tab) {
        return {
          type: "SAVE_PROFILE_RES",
          payload: {
            success: false,
            reason: "SAVE_PROFILE is restricted to extension pages.",
          },
        };
      }
      const sanitized = sanitizeProfileData(message.payload);
      const profileToSave: CandidateProfile = {
        ...sanitized.profile,
        updatedAt: sanitized.profile.updatedAt || new Date().toISOString(),
      };
      const items: Record<string, unknown> = {
        [ROUTER_PROFILE_KEY]: profileToSave,
        [EXTERNAL_SETUP_COMPLETED_KEY]: hasCandidateIdentity(profileToSave),
      };
      await deps.writeStorage(items);
      return {
        type: "SAVE_PROFILE_RES",
        payload: {
          success: true,
          updatedAt: profileToSave.updatedAt,
        },
      };
    }

    case "TRIGGER_AUTOFILL":
    case "UNDO_AUTOFILL":
    case "FILL_SINGLE_FIELD":
    case "RERUN_DETECTION":
    case "ANALYZE_JOB":
    case "INSERT_ANSWER": {
      await deps.ensureEventLogHydrated();
      const activeTab = await deps.queryActiveTab();
      if (!activeTab || activeTab.id === undefined) {
        return makeRelayFallback(message.type, "No active tab found.");
      }

      const response = await deps.sendMessageToTab(activeTab.id, message);
      if (response) {
        const tabHost = getHostFromUrl(activeTab.url ?? "");
        const timestamp = new Date().toISOString();
        const id = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        if (message.type === "TRIGGER_AUTOFILL" && response.type === "AUTOFILL_RES") {
          const p = (response as AutofillResMessage).payload;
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
              message: p.message,
            });
          }
        } else if (message.type === "UNDO_AUTOFILL" && response.type === "UNDO_AUTOFILL_RES") {
          const p = (response as UndoAutofillResMessage).payload;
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
              message: p.message,
            });
          }
        } else if (
          message.type === "FILL_SINGLE_FIELD" &&
          response.type === "FILL_SINGLE_FIELD_RES"
        ) {
          const p = (response as FillSingleFieldResMessage).payload;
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
              message: p.message,
            });
          }
        }
      }
      return response ?? makeRelayFallback(message.type, "Could not reach page content script.");
    }

    case "PING": {
      const pong: PongMessage = {
        type: "PONG",
        payload: { version: deps.extensionVersion },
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
        payload: { success: true, events },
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


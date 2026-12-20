/**
 * ApplyMate — Background Service Worker
 *
 * Runs as a Manifest V3 Service Worker.
 *
 * Responsibilities:
 *  1. Receive PAGE_INFO messages from content scripts and cache them per tab.
 *  2. Serve GET_PROFILE and GET_SETTINGS requests to content scripts & popup.
 *  3. Route autofill/undo/analyze commands between popup and active content script.
 *  4. Answer PING health-check messages.
 *  5. Validate and handle Dashboard <-> Extension sync bridge messages.
 */

import type { AnyMessage, PageInfoPayload } from "./types.ts";
import {
  EventLogQueue,
  EXTERNAL_EVENT_LOGS_KEY,
  handleExternalBridgeMessage,
} from "./externalBridge.ts";
import {
  type BackgroundRouterDeps,
  isTrustedInternalSender,
  makeRelayFallback,
  routeInternalMessage,
} from "./backgroundRouter.ts";

const ext = (typeof browser !== "undefined" ? browser : chrome) as typeof chrome;
const USES_PROMISE_API = typeof browser !== "undefined";
const EXTENSION_VERSION = "1.0.0";

const ROUTABLE_INTERNAL_TYPES = new Set<string>([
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
  "PROFILE_SYNC_PUSH",
  "SAVE_PROFILE",
]);

// In-memory tab cache & storage-backed event-log buffer for Dashboard pull sync
const tabPageInfo = new Map<number, PageInfoPayload>();
const eventLogQueue = new EventLogQueue((events) => {
  void writeExtensionStorage({ [EXTERNAL_EVENT_LOGS_KEY]: events }).catch(() => {});
});
let eventLogHydrationPromise: Promise<void> | null = null;

async function ensureEventLogHydrated(): Promise<void> {
  if (!eventLogHydrationPromise) {
    eventLogHydrationPromise = (async () => {
      const data = await readExtensionStorage(EXTERNAL_EVENT_LOGS_KEY);
      eventLogQueue.hydrate(data?.[EXTERNAL_EVENT_LOGS_KEY]);
    })().catch(() => {
      eventLogHydrationPromise = null;
    });
  }
  await eventLogHydrationPromise;
}

function writeExtensionStorage(items: Record<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const maybePromise: unknown = ext.storage.local.set(items, () => {
        const err = ext.runtime?.lastError;
        if (err) reject(new Error(err.message));
        else resolve();
      });
      if (
        maybePromise &&
        typeof maybePromise === "object" &&
        "then" in maybePromise &&
        typeof (maybePromise as Promise<void>).then === "function"
      ) {
        (maybePromise as Promise<void>).then(resolve, reject);
      }
    } catch (e) {
      reject(e);
    }
  });
}

// ─── Lifecycle ────────────────────────────────────────────────────────────────
ext.runtime.onInstalled.addListener(({ reason }) => {
  console.log(`[ApplyMate SW] Installed/Updated — reason: ${reason}`);
});

// ─── Tab cleanup on close ─────────────────────────────────────────────────────
ext.tabs.onRemoved.addListener((tabId) => {
  tabPageInfo.delete(tabId);
});

function readExtensionStorage(key: string): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    try {
      if (USES_PROMISE_API) {
        const promise = (
          ext.storage.local.get as unknown as (k: string) => Promise<Record<string, unknown>>
        )(key);
        Promise.resolve(promise)
          .then((res) => resolve(res ?? {}))
          .catch(() => resolve({}));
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

function queryActiveTab(): Promise<chrome.tabs.Tab | null> {
  return new Promise((resolve) => {
    try {
      if (USES_PROMISE_API) {
        const promise = (
          ext.tabs.query as unknown as (q: chrome.tabs.QueryInfo) => Promise<chrome.tabs.Tab[]>
        )({ active: true, currentWindow: true });
        Promise.resolve(promise)
          .then((tabs) => resolve(tabs?.[0] ?? null))
          .catch(() => resolve(null));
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

function sendMessageToTab(tabId: number, message: AnyMessage): Promise<AnyMessage | null> {
  return new Promise((resolve) => {
    try {
      if (USES_PROMISE_API) {
        // Safari `browser.tabs.sendMessage(tabId, message)` treats a 3rd arg as `options`,
        // not a callback — call with 2 args and await the returned Promise.
        const promise = (
          ext.tabs.sendMessage as unknown as (id: number, msg: AnyMessage) => Promise<AnyMessage>
        )(tabId, message);
        Promise.resolve(promise)
          .then((res) => resolve(res ?? null))
          .catch(() => resolve(null));
        return;
      }
      ext.tabs.sendMessage(tabId, message, (res) => {
        if (ext.runtime?.lastError) resolve(null);
        else resolve((res as AnyMessage) ?? null);
      });
    } catch {
      resolve(null);
    }
  });
}

const routerDeps: BackgroundRouterDeps = {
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
  sendMessageToTab,
};

// ─── Internal Message Router ──────────────────────────────────────────────────
ext.runtime.onMessage.addListener(
  (
    message: AnyMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: AnyMessage) => void
  ) => {
    if (!isTrustedInternalSender(sender, ext.runtime?.id)) {
      return false;
    }
    if (!message || !ROUTABLE_INTERNAL_TYPES.has(message.type)) {
      return false;
    }

    void routeInternalMessage(message, sender, routerDeps)
      .then((response) => {
        if (response) {
          sendResponse(response);
        }
      })
      .catch(() => {
        if (
          message.type === "SETTINGS_SYNC_PUSH" ||
          message.type === "PROFILE_SYNC_PUSH"
        ) {
          sendResponse({
            type:
              message.type === "SETTINGS_SYNC_PUSH"
                ? "SETTINGS_SYNC_RES"
                : "PROFILE_SYNC_RES",
            payload: { success: false, reason: "Unexpected bridge failure." },
          });
          return;
        }
        sendResponse(makeRelayFallback(message.type, "Unexpected background router error."));
      });

    return true;
  }
);

// ─── External Message Router (Dashboard <-> Extension Bridge) ─────────────────
// Separate from internal `onMessage`; validates `sender.origin` strictly
// against the centralized Dashboard allowlist and rejects internal-only commands.
if (ext.runtime?.onMessageExternal?.addListener) {
  ext.runtime.onMessageExternal.addListener(
    (
      message: unknown,
      sender: chrome.runtime.MessageSender,
      sendResponse: (response: AnyMessage) => void
    ) => {
      void ensureEventLogHydrated()
        .then(() =>
          handleExternalBridgeMessage(
            message,
            sender,
            { set: writeExtensionStorage },
            eventLogQueue
          )
        )
        .then((res) => sendResponse(res))
        .catch(() =>
          sendResponse({
            type: "PROFILE_SYNC_RES",
            payload: { success: false, reason: "Unexpected bridge failure." },
          })
        );
      return true;
    }
  );
}

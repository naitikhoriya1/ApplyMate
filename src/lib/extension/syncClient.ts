/**
 * ApplyMate — Dashboard <-> WebExtension Sync Client
 *
 * Bridges the Next.js Dashboard (normal web context) with the installed
 * ApplyMate browser extension using `runtime.sendMessage(extensionId, ...)`.
 *
 * Gracefully handles the "extension not installed" or "extension ID unset"
 * states without ever throwing or blocking Dashboard saves.
 */

import type { CandidateProfile } from "../../types/profile.ts";
import type {
  AutofillEventLog,
  ExtensionSettings,
  ExtensionSyncStatus,
  GetEventLogResMessage,
  PongMessage,
  ProfileSyncResMessage,
  SettingsSyncResMessage,
} from "../../types/extension.ts";

export type SyncFailureCode =
  | "UNAVAILABLE"
  | "NOT_CONFIGURED"
  | "TIMEOUT"
  | "REJECTED";

export const DASHBOARD_BRIDGE_CHANNEL = "APPLYMATE_DASHBOARD_BRIDGE";
export const EXTENSION_ID_STORAGE_KEY = "applymate_extension_id";
export const EXTENSION_EVENT_LOGS_KEY = "applymate_extension_event_logs";

const DEFAULT_TIMEOUT_MS = 2500;
const BRIDGE_PING_TIMEOUT_MS = 700;

export const DEFAULT_EXTENSION_SYNC_STATUS: ExtensionSyncStatus = {
  connected: false,
};

let lastSyncStatus: ExtensionSyncStatus = DEFAULT_EXTENSION_SYNC_STATUS;
const syncListeners = new Set<(s: ExtensionSyncStatus) => void>();

function notifySyncStatus(status: ExtensionSyncStatus): void {
  lastSyncStatus = status;
  for (const listener of syncListeners) {
    try {
      listener(status);
    } catch {}
  }
}

export function getLastExtensionSyncStatus(): ExtensionSyncStatus {
  return lastSyncStatus;
}

export function getExtensionSyncServerSnapshot(): ExtensionSyncStatus {
  return DEFAULT_EXTENSION_SYNC_STATUS;
}

export function subscribeExtensionSyncStatus(
  cb: (s: ExtensionSyncStatus) => void
): () => void {
  syncListeners.add(cb);
  return () => {
    syncListeners.delete(cb);
  };
}

export function getConfiguredExtensionId(): string {
  if (typeof window !== "undefined") {
    try {
      const saved = localStorage.getItem(EXTENSION_ID_STORAGE_KEY)?.trim();
      if (saved) return saved;
    } catch {}
  }
  const envId =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_EXTENSION_ID : undefined;
  return (envId ?? "").trim();
}

export function setConfiguredExtensionId(extensionId: string): void {
  if (typeof window === "undefined") return;
  try {
    const clean = extensionId.trim();
    if (clean) {
      localStorage.setItem(EXTENSION_ID_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(EXTENSION_ID_STORAGE_KEY);
    }
  } catch {}
}

type RuntimeSendFn = (
  extensionId: string,
  message: unknown,
  callback: (response: unknown) => void
) => void;

function getExternalRuntimeSender(): {
  sendMessage: RuntimeSendFn;
  getLastError: () => string | undefined;
} | null {
  const g = globalThis as unknown as {
    chrome?: {
      runtime?: {
        sendMessage?: RuntimeSendFn;
        lastError?: { message?: string };
      };
    };
    browser?: {
      runtime?: {
        sendMessage?: (id: string, msg: unknown) => Promise<unknown>;
      };
    };
  };

  if (typeof g.chrome !== "undefined" && typeof g.chrome.runtime?.sendMessage === "function") {
    return {
      sendMessage: g.chrome.runtime.sendMessage.bind(g.chrome.runtime),
      getLastError: () => g.chrome?.runtime?.lastError?.message,
    };
  }

  if (typeof g.browser !== "undefined" && typeof g.browser.runtime?.sendMessage === "function") {
    const browserSend = g.browser.runtime.sendMessage.bind(g.browser.runtime);
    let lastErrorMessage: string | undefined;
    return {
      sendMessage: (id, msg, cb) => {
        lastErrorMessage = undefined;
        browserSend(id, msg)
          .then((res) => cb(res))
          .catch((err) => {
            lastErrorMessage =
              err instanceof Error ? err.message : "Extension runtime rejected message.";
            cb(undefined);
          });
      },
      getLastError: () => lastErrorMessage,
    };
  }

  return null;
}

function sendExternalWithTimeout<TResponse>(
  extensionId: string,
  message: unknown,
  timeoutMs: number
): Promise<
  { ok: true; response: TResponse } | { ok: false; code: SyncFailureCode; reason: string }
> {
  const sender = getExternalRuntimeSender();
  if (!sender) {
    return Promise.resolve({
      ok: false,
      code: "UNAVAILABLE",
      reason: "Extension runtime messaging is unavailable in this browser context.",
    });
  }

  if (!extensionId.trim()) {
    return Promise.resolve({
      ok: false,
      code: "NOT_CONFIGURED",
      reason: "Extension not installed or Extension ID not configured in Settings.",
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        ok: false,
        code: "TIMEOUT",
        reason: "Extension sync timed out. Ensure ApplyMate extension is enabled.",
      });
    }, timeoutMs);

    try {
      sender.sendMessage(extensionId.trim(), message, (response) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const runtimeErr = sender.getLastError();
        if (runtimeErr) {
          resolve({ ok: false, code: "REJECTED", reason: runtimeErr });
          return;
        }
        resolve({ ok: true, response: response as TResponse });
      });
    } catch (err) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        code: "REJECTED",
        reason: err instanceof Error ? err.message : "Failed to message extension.",
      });
    }
  });
}

/**
 * Safari-compatible content-script bridge via `window.postMessage`.
 * Runs on allowlisted Dashboard origins without requiring `externally_connectable`
 * or manual Extension ID configuration.
 */
export function sendViaWindowBridge<TResponse>(
  message: unknown,
  timeoutMs = BRIDGE_PING_TIMEOUT_MS
): Promise<
  { ok: true; response: TResponse } | { ok: false; code: SyncFailureCode; reason: string }
> {
  if (
    typeof window === "undefined" ||
    typeof window.postMessage !== "function" ||
    typeof window.addEventListener !== "function"
  ) {
    return Promise.resolve({
      ok: false,
      code: "UNAVAILABLE",
      reason: "Browser window bridge is unavailable in this environment.",
    });
  }

  const targetOrigin = window.location?.origin;
  if (!targetOrigin || targetOrigin === "null") {
    return Promise.resolve({
      ok: false,
      code: "UNAVAILABLE",
      reason: "Dashboard origin is unavailable for extension bridge.",
    });
  }

  const requestId = `am-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  return new Promise((resolve) => {
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };

    const onMessage = (event: MessageEvent) => {
      if (settled) return;
      if (event.source !== window) return;
      if (event.origin !== targetOrigin) return;
      const data = event.data as
        | {
            channel?: unknown;
            direction?: unknown;
            requestId?: unknown;
            response?: unknown;
          }
        | undefined;
      if (
        !data ||
        data.channel !== DASHBOARD_BRIDGE_CHANNEL ||
        data.direction !== "to_dashboard" ||
        data.requestId !== requestId
      ) {
        return;
      }
      settled = true;
      cleanup();
      resolve({ ok: true, response: data.response as TResponse });
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ok: false,
        code: "UNAVAILABLE",
        reason:
          "ApplyMate browser extension did not respond on this page. Ensure it is enabled in Safari/Chrome.",
      });
    }, timeoutMs);

    window.addEventListener("message", onMessage);
    try {
      window.postMessage(
        {
          channel: DASHBOARD_BRIDGE_CHANNEL,
          direction: "to_extension",
          requestId,
          payload: message,
        },
        targetOrigin
      );
    } catch (err) {
      if (!settled) {
        settled = true;
        cleanup();
        resolve({
          ok: false,
          code: "REJECTED",
          reason: err instanceof Error ? err.message : "Failed to post message to bridge.",
        });
      }
    }
  });
}

async function sendToExtension<TResponse>(
  extensionId: string,
  message: unknown,
  timeoutMs: number
): Promise<
  { ok: true; response: TResponse } | { ok: false; code: SyncFailureCode; reason: string }
> {
  // 1. Prefer origin-verified content-script bridge (works on both Safari and Chrome with zero ID setup)
  if (typeof window !== "undefined") {
    const bridgeAttempt = await sendViaWindowBridge<TResponse>(
      message,
      Math.min(timeoutMs, BRIDGE_PING_TIMEOUT_MS)
    );
    if (bridgeAttempt.ok) {
      return bridgeAttempt;
    }

    // 2. Fallback to externally_connectable if Chromium runtime & Extension ID are present
    if (getExternalRuntimeSender() && extensionId.trim()) {
      return sendExternalWithTimeout<TResponse>(extensionId, message, timeoutMs);
    }

    return bridgeAttempt;
  }

  // Non-window test / Node runtime path
  return sendExternalWithTimeout<TResponse>(extensionId, message, timeoutMs);
}

/**
 * Validates/audits the profile payload via `/api/extension/sync` when running
 * in a web tab (best-effort, non-blocking).
 */
async function auditSyncPayload(
  kind: "profile_summary" | "event_log" | "event_log_batch",
  payload: unknown
): Promise<void> {
  if (typeof fetch !== "function" || typeof window === "undefined") return;
  try {
    await fetch("/api/extension/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, payload }),
    });
  } catch {
    // Non-blocking audit — never break local or extension saves if offline
  }
}

/**
 * Checks whether the ApplyMate extension responds via Safari content-script bridge
 * or Chromium `externally_connectable`.
 */
export async function pingExtensionBridge(
  options: { extensionId?: string; timeoutMs?: number } = {}
): Promise<{ ok: boolean; code?: SyncFailureCode; version?: string; reason?: string }> {
  const extensionId = (options.extensionId ?? getConfiguredExtensionId()).trim();
  const timeoutMs = options.timeoutMs ?? BRIDGE_PING_TIMEOUT_MS;
  const transport = await sendToExtension<PongMessage>(
    extensionId,
    { type: "PING" },
    timeoutMs
  );

  if (!transport.ok) {
    notifySyncStatus({ connected: false, reason: transport.reason });
    return { ok: false, code: transport.code, reason: transport.reason };
  }

  if (transport.response?.type === "PONG") {
    const version = transport.response.payload?.version ?? "1.0.0";
    notifySyncStatus({ connected: true, lastSyncedAt: new Date().toISOString() });
    return { ok: true, version };
  }

  return { ok: false, code: "REJECTED", reason: "Unexpected bridge ping response." };
}

/**
 * Pushes the Dashboard's CandidateProfile into extension `browser.storage.local`.
 * Never throws; returns `{ ok, code?, reason?, updatedAt? }`.
 */
export async function pushProfileToExtension(
  profile: CandidateProfile,
  options: { extensionId?: string; timeoutMs?: number; skipAudit?: boolean } = {}
): Promise<{ ok: boolean; code?: SyncFailureCode; reason?: string; updatedAt?: string }> {
  const extensionId = (options.extensionId ?? getConfiguredExtensionId()).trim();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (!options.skipAudit) {
    const summary = {
      hasIdentity:
        profile.personal.firstName.trim().length > 0 &&
        profile.personal.email.trim().length > 0,
      skillsCount: profile.skills.length,
      experienceCount: profile.experience.length,
      educationCount: profile.education.length,
    };
    auditSyncPayload("profile_summary", summary).catch(() => {});
  }

  const transport = await sendToExtension<ProfileSyncResMessage>(
    extensionId,
    { type: "PROFILE_SYNC_PUSH", payload: profile },
    timeoutMs
  );

  if (!transport.ok) {
    notifySyncStatus({ connected: false, reason: transport.reason });
    return { ok: false, code: transport.code, reason: transport.reason };
  }

  const res = transport.response;
  if (!res || res.type !== "PROFILE_SYNC_RES" || !res.payload?.success) {
    const reason = res?.payload?.reason ?? "Extension rejected profile sync payload.";
    notifySyncStatus({ connected: false, reason });
    return { ok: false, code: "REJECTED", reason };
  }

  const updatedAt = res.payload.updatedAt ?? new Date().toISOString();
  notifySyncStatus({ connected: true, lastSyncedAt: updatedAt });
  return { ok: true, updatedAt };
}

/**
 * Syncs automation toggles (`showFloatingButton`, `autoDetect`, `confirmBeforeFill`)
 * into extension `browser.storage.local`. Never throws.
 */
export async function pushSettingsToExtension(
  settings: ExtensionSettings,
  options: { extensionId?: string; timeoutMs?: number } = {}
): Promise<{ ok: boolean; code?: SyncFailureCode; reason?: string }> {
  const extensionId = (options.extensionId ?? getConfiguredExtensionId()).trim();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const transport = await sendToExtension<SettingsSyncResMessage>(
    extensionId,
    { type: "SETTINGS_SYNC_PUSH", payload: settings },
    timeoutMs
  );

  if (!transport.ok) {
    return { ok: false, code: transport.code, reason: transport.reason };
  }

  const res = transport.response;
  if (!res || res.type !== "SETTINGS_SYNC_RES" || !res.payload?.success) {
    return {
      ok: false,
      code: "REJECTED",
      reason: res?.payload?.reason ?? "Extension rejected settings payload.",
    };
  }

  return { ok: true };
}

/**
 * Reads previously pulled extension autofill event logs from Dashboard localStorage.
 */
export function getStoredExtensionEventLogs(): AutofillEventLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(EXTENSION_EVENT_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AutofillEventLog[]) : [];
  } catch {
    return [];
  }
}

/**
 * Pulls queued autofill/undo event logs from the extension into local Dashboard storage.
 */
export async function pullEventLogsFromExtension(
  options: { extensionId?: string; timeoutMs?: number } = {}
): Promise<{ ok: boolean; code?: SyncFailureCode; events: AutofillEventLog[]; reason?: string }> {
  const extensionId = (options.extensionId ?? getConfiguredExtensionId()).trim();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const transport = await sendToExtension<GetEventLogResMessage>(
    extensionId,
    { type: "GET_EVENT_LOG", payload: { clear: true } },
    timeoutMs
  );

  if (!transport.ok) {
    return { ok: false, code: transport.code, events: [], reason: transport.reason };
  }

  const res = transport.response;
  if (!res || res.type !== "GET_EVENT_LOG_RES" || !res.payload?.success) {
    return {
      ok: false,
      code: "REJECTED",
      events: [],
      reason: res?.payload?.reason ?? "Could not fetch extension event logs.",
    };
  }

  const events = Array.isArray(res.payload.events) ? res.payload.events : [];
  if (events.length > 0 && typeof window !== "undefined") {
    try {
      const existingRaw = localStorage.getItem(EXTENSION_EVENT_LOGS_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as AutofillEventLog[]) : [];
      const seenIds = new Set<string>();
      const merged: AutofillEventLog[] = [];
      for (const entry of [...events, ...(Array.isArray(existing) ? existing : [])]) {
        if (!entry || typeof entry !== "object") continue;
        if (entry.id && seenIds.has(entry.id)) continue;
        if (entry.id) seenIds.add(entry.id);
        merged.push(entry);
        if (merged.length >= 100) break;
      }
      localStorage.setItem(EXTENSION_EVENT_LOGS_KEY, JSON.stringify(merged));
    } catch {}
    auditSyncPayload("event_log_batch", events.slice(0, 50)).catch(() => {});
  }

  notifySyncStatus({ connected: true, lastSyncedAt: new Date().toISOString() });
  return { ok: true, events };
}


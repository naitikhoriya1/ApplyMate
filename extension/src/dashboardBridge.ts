/**
 * ApplyMate — Safari/Chrome Content-Script Dashboard Bridge
 *
 * Runs ONLY on allowlisted Dashboard origins (see `extension/manifest.json`
 * and `src/lib/security/origins.ts`). Provides an origin-verified
 * `window.postMessage` <-> `runtime.sendMessage` relay so the Next.js Dashboard
 * can sync profiles and pull autofill logs seamlessly on Safari (where
 * `externally_connectable` is unsupported) as well as Chromium without manual
 * Extension ID configuration.
 */

import {
  DASHBOARD_BRIDGE_CHANNEL,
  isAllowedBridgeForwardType,
  isAllowedExternalOrigin,
} from "./externalBridge.ts";

export interface BridgeEnvelopeToExtension {
  channel?: unknown;
  direction?: unknown;
  requestId?: unknown;
  payload?: unknown;
}

export interface BridgeResponseEnvelope {
  channel: typeof DASHBOARD_BRIDGE_CHANNEL;
  direction: "to_dashboard";
  requestId: string;
  response: unknown;
}

export function createDashboardBridgeHandler(
  forwardToExtension: (payload: unknown) => Promise<unknown>,
  postToWindow: (data: BridgeResponseEnvelope, targetOrigin: string) => void,
  expectedWindow?: unknown,
  extraOrigins: string[] = []
) {
  return async (event: {
    source?: unknown;
    origin?: string;
    data?: unknown;
  }): Promise<boolean> => {
    if (expectedWindow !== undefined && event.source !== expectedWindow) {
      return false;
    }

    const origin = (event.origin ?? "").trim().replace(/\/+$/, "");
    if (!isAllowedExternalOrigin(origin, extraOrigins)) {
      return false;
    }

    const raw = event.data as BridgeEnvelopeToExtension | null | undefined;
    if (
      !raw ||
      typeof raw !== "object" ||
      raw.channel !== DASHBOARD_BRIDGE_CHANNEL ||
      raw.direction !== "to_extension" ||
      typeof raw.requestId !== "string" ||
      !raw.requestId
    ) {
      return false;
    }

    const inner = raw.payload as { type?: unknown } | null | undefined;
    if (!inner || typeof inner !== "object" || !isAllowedBridgeForwardType(inner.type)) {
      postToWindow(
        {
          channel: DASHBOARD_BRIDGE_CHANNEL,
          direction: "to_dashboard",
          requestId: raw.requestId,
          response: {
            type: "PROFILE_SYNC_RES",
            payload: {
              success: false,
              reason: `Message type '${String(inner?.type)}' is not permitted on dashboard bridge.`,
            },
          },
        },
        origin
      );
      return true;
    }

    try {
      const response = await forwardToExtension(raw.payload);
      postToWindow(
        {
          channel: DASHBOARD_BRIDGE_CHANNEL,
          direction: "to_dashboard",
          requestId: raw.requestId,
          response,
        },
        origin
      );
    } catch {
      postToWindow(
        {
          channel: DASHBOARD_BRIDGE_CHANNEL,
          direction: "to_dashboard",
          requestId: raw.requestId,
          response: {
            type: "PROFILE_SYNC_RES",
            payload: {
              success: false,
              reason: "Extension background service worker is unavailable.",
            },
          },
        },
        origin
      );
    }
    return true;
  };
}

if (typeof window !== "undefined") {
  const ext = (typeof browser !== "undefined" ? browser : chrome) as typeof chrome;
  const usesPromiseApi = typeof browser !== "undefined";

  const forwardToBackground = (payload: unknown): Promise<unknown> =>
    new Promise((resolve, reject) => {
      try {
        if (usesPromiseApi) {
          const p = (ext.runtime.sendMessage as unknown as (msg: unknown) => Promise<unknown>)(
            payload
          );
          Promise.resolve(p).then(resolve, reject);
          return;
        }
        ext.runtime.sendMessage(payload, (res) => {
          if (ext.runtime?.lastError) {
            reject(new Error(ext.runtime.lastError.message));
          } else {
            resolve(res);
          }
        });
      } catch (err) {
        reject(err);
      }
    });

  const handleWindowMessage = createDashboardBridgeHandler(
    forwardToBackground,
    (msg, targetOrigin) => window.postMessage(msg, targetOrigin),
    window
  );

  window.addEventListener("message", (event) => {
    void handleWindowMessage(event);
  });

  if (isAllowedExternalOrigin(window.location.origin)) {
    window.postMessage(
      {
        channel: DASHBOARD_BRIDGE_CHANNEL,
        direction: "to_dashboard",
        type: "BRIDGE_READY",
        version: "1.0.0",
      },
      window.location.origin
    );
  }
}


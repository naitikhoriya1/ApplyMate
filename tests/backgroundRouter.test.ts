import test from "node:test";
import assert from "node:assert/strict";
import {
  type BackgroundRouterDeps,
  isTrustedInternalSender,
  makeRelayFallback,
  routeInternalMessage,
  ROUTER_PROFILE_KEY,
} from "../extension/src/backgroundRouter.ts";
import {
  EventLogQueue,
  EXTERNAL_SETTINGS_KEY,
} from "../extension/src/externalBridge.ts";
import type { AnyMessage, PageInfoPayload } from "../extension/src/types.ts";
import { SAMPLE_PROFILE } from "./fixtures/sampleProfile.ts";

function createTestDeps(overrides: Partial<BackgroundRouterDeps> = {}) {
  const storage = new Map<string, unknown>();
  const tabPageInfo = new Map<number, PageInfoPayload>();
  const persistedBatches: unknown[][] = [];
  const eventLogQueue = new EventLogQueue((events) => {
    persistedBatches.push(events);
  });

  const deps: BackgroundRouterDeps = {
    extensionVersion: "1.0.0",
    runtimeId: "ext-runtime-1",
    tabPageInfo,
    eventLogQueue,
    ensureEventLogHydrated: async () => {},
    readStorage: async (key: string) => ({ [key]: storage.get(key) }),
    writeStorage: async (items: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(items)) {
        storage.set(k, v);
      }
    },
    queryActiveTab: async () => ({
      id: 42,
      url: "https://jobs.lever.co/acme/123",
      title: "Senior SDET - Acme",
    }),
    sendMessageToTab: async () => null,
    ...overrides,
  };

  return { deps, storage, tabPageInfo, eventLogQueue, persistedBatches };
}

test("isTrustedInternalSender rejects mismatched extension IDs and accepts matching/internal senders", () => {
  assert.strictEqual(isTrustedInternalSender({ id: "ext-runtime-1" }, "ext-runtime-1"), true);
  assert.strictEqual(isTrustedInternalSender({ id: "other-ext" }, "ext-runtime-1"), false);
  assert.strictEqual(isTrustedInternalSender({}, "ext-runtime-1"), true);
});

test("routeInternalMessage answers PING with PONG and caches/retrieves PAGE_INFO", async () => {
  const { deps } = createTestDeps();

  const pong = await routeInternalMessage({ type: "PING" }, { id: "ext-runtime-1" }, deps);
  assert.deepStrictEqual(pong, { type: "PONG", payload: { version: "1.0.0" } });

  const samplePageInfo: PageInfoPayload = {
    title: "QA Role",
    url: "https://boards.greenhouse.io/acme/jobs/1",
    host: "boards.greenhouse.io",
    timestamp: 123456,
    formDetection: {
      detected: true,
      platform: "Greenhouse",
      fieldsCount: 5,
      hasResumeUpload: true,
      detectedFields: [],
      classifiedTypes: ["fullName", "email"],
      confidence: "high",
    },
  };

  const storedRes = await routeInternalMessage(
    { type: "PAGE_INFO", payload: samplePageInfo },
    { id: "ext-runtime-1", tab: { id: 42 } },
    deps
  );
  assert.deepStrictEqual(storedRes, {
    type: "PAGE_INFO_RES",
    payload: null,
  });

  const fetched = await routeInternalMessage(
    { type: "PAGE_INFO_REQ" },
    { id: "ext-runtime-1" },
    deps
  );
  assert.deepStrictEqual(fetched, {
    type: "PAGE_INFO_RES",
    payload: samplePageInfo,
  });
});

test("routeInternalMessage builds fallback PAGE_INFO when tab cache is empty", async () => {
  const { deps } = createTestDeps();
  const res = await routeInternalMessage(
    { type: "PAGE_INFO_REQ" },
    { id: "ext-runtime-1" },
    deps
  );
  assert.strictEqual(res?.type, "PAGE_INFO_RES");
  if (res?.type === "PAGE_INFO_RES") {
    assert.strictEqual(res.payload?.host, "jobs.lever.co");
    assert.strictEqual(res.payload?.formDetection.detected, false);
  }
});

test("routeInternalMessage serves sanitized GET_PROFILE and normalized GET_SETTINGS", async () => {
  const { deps, storage } = createTestDeps();

  // Empty storage falls back to DEFAULT_PROFILE (clean empty strings)
  const emptyRes = await routeInternalMessage({ type: "GET_PROFILE" }, {}, deps);
  assert.strictEqual(emptyRes?.type, "GET_PROFILE_RES");
  if (emptyRes?.type === "GET_PROFILE_RES") {
    assert.ok(emptyRes.payload);
    assert.strictEqual(emptyRes.payload.personal.email, "");
  }

  // Stored malformed profile gets sanitized cleanly
  storage.set(ROUTER_PROFILE_KEY, {
    ...SAMPLE_PROFILE,
    social: { ...SAMPLE_PROFILE.social, portfolio: "javascript:alert(1)" },
  });
  const storedRes = await routeInternalMessage({ type: "GET_PROFILE" }, {}, deps);
  if (storedRes?.type === "GET_PROFILE_RES") {
    assert.ok(storedRes.payload);
    assert.strictEqual(storedRes.payload.personal.firstName, SAMPLE_PROFILE.personal.firstName);
    assert.strictEqual(storedRes.payload.social.portfolio, "");
  }

  // Settings defaults + stored overrides
  storage.set(EXTERNAL_SETTINGS_KEY, { showFloatingButton: false, autoDetect: "bad" });
  const settingsRes = await routeInternalMessage({ type: "GET_SETTINGS" }, {}, deps);
  assert.strictEqual(settingsRes?.type, "GET_SETTINGS_RES");
  if (settingsRes?.type === "GET_SETTINGS_RES") {
    assert.ok(settingsRes.payload);
    assert.strictEqual(settingsRes.payload.showFloatingButton, false);
    assert.strictEqual(settingsRes.payload.autoDetect, true);
  }
});

test("routeInternalMessage relays TRIGGER_AUTOFILL, records event log, and falls back gracefully when unreachable", async () => {
  const { deps, eventLogQueue } = createTestDeps({
    sendMessageToTab: async (_tabId, msg) => {
      if (msg.type === "TRIGGER_AUTOFILL") {
        return {
          type: "AUTOFILL_RES",
          payload: {
            success: true,
            filledCount: 4,
            totalFieldsFound: 5,
            filledFields: [],
            summary: {
              detectedFields: 5,
              filledFields: 4,
              skippedFields: 1,
              failedFields: 0,
              manualAttentionFields: 1,
            },
            message: "Filled 4 of 5 fields.",
          },
        };
      }
      if (msg.type === "UNDO_AUTOFILL") {
        return {
          type: "UNDO_AUTOFILL_RES",
          payload: { success: true, restoredCount: 4, message: "Undone." },
        };
      }
      return null;
    },
  });

  const fillRes = await routeInternalMessage({ type: "TRIGGER_AUTOFILL" }, {}, deps);
  assert.strictEqual(fillRes?.type, "AUTOFILL_RES");
  const afterFill = eventLogQueue.read(false);
  assert.strictEqual(afterFill.length, 1);
  assert.strictEqual(afterFill[0].eventType, "autofill");
  assert.strictEqual(afterFill[0].fieldsFilledCount, 4);

  const undoRes = await routeInternalMessage({ type: "UNDO_AUTOFILL" }, {}, deps);
  assert.strictEqual(undoRes?.type, "UNDO_AUTOFILL_RES");
  const afterUndo = eventLogQueue.read(false);
  assert.strictEqual(afterUndo.length, 2);
  assert.strictEqual(afterUndo[0].eventType, "undo");
  assert.strictEqual(afterUndo[1].eventType, "autofill");

  const getLogs = await routeInternalMessage(
    { type: "GET_EVENT_LOG", payload: { clear: true } },
    {},
    deps
  );
  assert.strictEqual(getLogs?.type, "GET_EVENT_LOG_RES");
  if (getLogs?.type === "GET_EVENT_LOG_RES") {
    assert.ok(getLogs.payload);
    assert.strictEqual(getLogs.payload.events.length, 2);
  }
  assert.strictEqual(eventLogQueue.read(false).length, 0);

  // No active tab fallback
  const noTabDeps = createTestDeps({ queryActiveTab: async () => null }).deps;
  const fallback = await routeInternalMessage({ type: "TRIGGER_AUTOFILL" }, {}, noTabDeps);
  assert.strictEqual(fallback?.type, "AUTOFILL_RES");
  if (fallback?.type === "AUTOFILL_RES") {
    assert.ok(fallback.payload);
    assert.strictEqual(fallback.payload.success, false);
    assert.match(fallback.payload.message, /No active tab/);
  }
});

test("routeInternalMessage validates origin for PROFILE_SYNC_PUSH and rejects untrusted senders", async () => {
  const { deps, storage } = createTestDeps();

  const rejected = await routeInternalMessage(
    { type: "PROFILE_SYNC_PUSH", payload: SAMPLE_PROFILE },
    { origin: "https://evil.example.com", tab: { id: 9, url: "https://evil.example.com" } },
    deps
  );
  assert.strictEqual(rejected?.type, "PROFILE_SYNC_RES");
  if (rejected?.type === "PROFILE_SYNC_RES") {
    assert.ok(rejected.payload);
    assert.strictEqual(rejected.payload.success, false);
  }
  assert.strictEqual(storage.get(ROUTER_PROFILE_KEY), undefined);

  const accepted = await routeInternalMessage(
    { type: "PROFILE_SYNC_PUSH", payload: SAMPLE_PROFILE },
    { origin: "http://localhost:3000", tab: { id: 10, url: "http://localhost:3000/profile" } },
    deps
  );
  assert.strictEqual(accepted?.type, "PROFILE_SYNC_RES");
  if (accepted?.type === "PROFILE_SYNC_RES") {
    assert.ok(accepted.payload);
    assert.strictEqual(accepted.payload.success, true);
  }
  assert.ok(storage.get(ROUTER_PROFILE_KEY));

  const badSender = await routeInternalMessage(
    { type: "PING" },
    { id: "rogue-extension" },
    deps
  );
  assert.strictEqual(badSender, null);

  const fallback = makeRelayFallback("ANALYZE_JOB", "No tab");
  assert.strictEqual(fallback.type, "ANALYZE_JOB_RES");
  const noop = await routeInternalMessage(
    { type: "PONG", payload: { version: "1" } } as AnyMessage,
    {},
    deps
  );
  assert.strictEqual(noop, null);
});

test("SAVE_PROFILE rejects content-script senders and keeps setup flag consistent with identity", async () => {
  const { deps, storage } = createTestDeps();

  const tabAttempt = await routeInternalMessage(
    { type: "SAVE_PROFILE", payload: SAMPLE_PROFILE },
    { id: "ext-runtime-1", tab: { id: 7, url: "https://evil.example.com" } },
    deps
  );
  assert.strictEqual(tabAttempt?.type, "SAVE_PROFILE_RES");
  if (tabAttempt?.type === "SAVE_PROFILE_RES") {
    assert.strictEqual(tabAttempt.payload?.success, false);
  }
  assert.strictEqual(storage.get(ROUTER_PROFILE_KEY), undefined);

  const partialSave = await routeInternalMessage(
    {
      type: "SAVE_PROFILE",
      payload: {
        ...SAMPLE_PROFILE,
        personal: { ...SAMPLE_PROFILE.personal, firstName: "Alex", email: "" },
      },
    },
    { id: "ext-runtime-1" },
    deps
  );
  assert.strictEqual(partialSave?.type, "SAVE_PROFILE_RES");
  assert.strictEqual(storage.get("applymate_setup_completed"), false);

  const fullSave = await routeInternalMessage(
    { type: "SAVE_PROFILE", payload: SAMPLE_PROFILE },
    { id: "ext-runtime-1" },
    deps
  );
  assert.strictEqual(fullSave?.type, "SAVE_PROFILE_RES");
  assert.strictEqual(storage.get("applymate_setup_completed"), true);
});

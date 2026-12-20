import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  getAllowedDashboardOrigins,
  toMatchPatterns,
} from "../src/lib/security/origins.ts";
import { isTrustedOrigin, getCorsHeaders } from "../src/lib/security/cors.ts";
import {
  DASHBOARD_BRIDGE_CHANNEL,
  EXTERNAL_SETTINGS_KEY,
  EventLogQueue,
  handleExternalBridgeMessage,
  normalizeExtensionSettings,
  validateSyncedProfilePayload,
  EXTERNAL_STORAGE_PROFILE_KEY,
  EXTERNAL_SETUP_COMPLETED_KEY,
  type ExternalStorageWriter,
} from "../extension/src/externalBridge.ts";
import { createDashboardBridgeHandler } from "../extension/src/dashboardBridge.ts";
import {
  getDashboardApiUrl,
  getDashboardBaseUrl,
  getDashboardPageUrl,
} from "../extension/src/dashboardUrl.ts";
import {
  pingExtensionBridge,
  pushProfileToExtension,
  pushSettingsToExtension,
  pullEventLogsFromExtension,
  setConfiguredExtensionId,
} from "../src/lib/extension/syncClient.ts";
import { EMPTY_PROFILE } from "../src/lib/profile/defaultProfile.ts";

function createMemoryStorage(initial: Record<string, unknown> = {}): {
  adapter: ExternalStorageWriter;
  store: Record<string, unknown>;
} {
  const store: Record<string, unknown> = { ...initial };
  return {
    store,
    adapter: {
      async set(items: Record<string, unknown>) {
        Object.assign(store, items);
      },
    },
  };
}

function makeSampleProfile() {
  return {
    ...EMPTY_PROFILE,
    id: "candidate-naitik",
    personal: {
      ...EMPTY_PROFILE.personal,
      firstName: "Naitik",
      lastName: "Khoriya",
      email: "ethicalkhoriya@gmail.com",
      phone: "+91 7877816484",
      location: "Delhi, India",
      professionalTitle: "QA Automation Engineer | SDET",
    },
    skills: ["TypeScript", "Playwright", "Jest"],
    updatedAt: "2026-12-15T00:00:00.000Z",
  };
}

test("manifest.externally_connectable stays synced with centralized dashboard origins", () => {
  const manifestPath = path.join(process.cwd(), "extension/manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    externally_connectable?: { matches?: string[] };
  };

  const expectedMatches = toMatchPatterns(getAllowedDashboardOrigins());
  assert.deepEqual(manifest.externally_connectable?.matches, expectedMatches);
});

test("CORS helper accepts allowlisted origins and rejects untrusted origins", () => {
  assert.equal(isTrustedOrigin("http://localhost:3000"), true);
  assert.equal(isTrustedOrigin("https://applymate.app"), true);
  assert.equal(isTrustedOrigin("https://evil-attacker.example.com"), false);
  // Server-to-server / same-origin requests without Origin header are allowed
  assert.equal(isTrustedOrigin(null), true);

  const deniedHeaders = getCorsHeaders(
    new Request("http://localhost:3000/api/extension/sync", {
      headers: { origin: "https://evil-attacker.example.com" },
    })
  );
  assert.equal(deniedHeaders["Access-Control-Allow-Origin"], undefined);

  const allowedHeaders = getCorsHeaders(
    new Request("http://localhost:3000/api/extension/sync", {
      headers: { origin: "http://localhost:3000" },
    })
  );
  assert.equal(allowedHeaders["Access-Control-Allow-Origin"], "http://localhost:3000");
});

test("External bridge rejects non-allowlisted and missing origins without modifying storage", async () => {
  const existingProfile = makeSampleProfile();
  const { adapter, store } = createMemoryStorage({
    [EXTERNAL_STORAGE_PROFILE_KEY]: existingProfile,
  });
  const queue = new EventLogQueue();

  for (const badOrigin of [
    undefined,
    "",
    "https://evil.example.com",
    "http://localhost:9999",
    "https://applymate.app.evil.com",
  ]) {
    const res = await handleExternalBridgeMessage(
      { type: "PROFILE_SYNC_PUSH", payload: EMPTY_PROFILE },
      badOrigin ? { origin: badOrigin } : {},
      adapter,
      queue
    );

    assert.equal(res.type, "PROFILE_SYNC_RES");
    if (res.type === "PROFILE_SYNC_RES") {
      assert.ok(res.payload);
      assert.equal(res.payload.success, false);
      assert.match(res.payload.reason ?? "", /origin/i);
    }
    assert.deepEqual(store[EXTERNAL_STORAGE_PROFILE_KEY], existingProfile);
  }
});

test("External bridge rejects internal-only extension messages from external pages", async () => {
  const { adapter } = createMemoryStorage();
  const queue = new EventLogQueue();

  for (const forbiddenType of ["TRIGGER_AUTOFILL", "GET_PROFILE", "UNDO_AUTOFILL", "FILL_SINGLE_FIELD"]) {
    const res = await handleExternalBridgeMessage(
      { type: forbiddenType },
      { origin: "http://localhost:3000" },
      adapter,
      queue
    );
    assert.equal(res.type, "PROFILE_SYNC_RES");
    if (res.type === "PROFILE_SYNC_RES") {
      assert.ok(res.payload);
      assert.equal(res.payload.success, false);
      assert.match(res.payload.reason ?? "", /rejected|not permitted/i);
    }
  }
});

test("External bridge rejects malformed PROFILE_SYNC_PUSH payloads and preserves existing data", async () => {
  const existingProfile = makeSampleProfile();
  const { adapter, store } = createMemoryStorage({
    [EXTERNAL_STORAGE_PROFILE_KEY]: existingProfile,
  });
  const queue = new EventLogQueue();

  const malformedPayloads = [
    null,
    "invalid",
    {},
    { id: "abc", personal: "not-an-object", skills: [] },
    { id: "abc", personal: { fullName: 123 }, experience: [], education: [], skills: [] },
    { id: "abc", personal: { fullName: "Test" }, experience: "not-array", education: [], skills: [] },
  ];

  for (const payload of malformedPayloads) {
    const validation = validateSyncedProfilePayload(payload);
    assert.equal(validation.valid, false);

    const res = await handleExternalBridgeMessage(
      { type: "PROFILE_SYNC_PUSH", payload },
      { origin: "http://localhost:3000" },
      adapter,
      queue
    );

    assert.equal(res.type, "PROFILE_SYNC_RES");
    if (res.type === "PROFILE_SYNC_RES") {
      assert.ok(res.payload);
      assert.equal(res.payload.success, false);
      assert.ok((res.payload.reason ?? "").length > 0);
    }
    // Existing good data must remain untouched
    assert.deepEqual(store[EXTERNAL_STORAGE_PROFILE_KEY], existingProfile);
  }
});

test("External bridge persists valid PROFILE_SYNC_PUSH from allowlisted origin", async () => {
  const { adapter, store } = createMemoryStorage();
  const queue = new EventLogQueue();
  const sample = makeSampleProfile();

  const res = await handleExternalBridgeMessage(
    { type: "PROFILE_SYNC_PUSH", payload: sample },
    { origin: "http://localhost:3000" },
    adapter,
    queue
  );

  assert.equal(res.type, "PROFILE_SYNC_RES");
  if (res.type === "PROFILE_SYNC_RES") {
    assert.ok(res.payload);
    assert.equal(res.payload.success, true);
  }
  const saved = store[EXTERNAL_STORAGE_PROFILE_KEY] as ReturnType<typeof makeSampleProfile>;
  assert.equal(saved.personal.firstName, "Naitik");
  assert.equal(saved.personal.lastName, "Khoriya");
  assert.equal(saved.personal.email, "ethicalkhoriya@gmail.com");
  assert.equal(store[EXTERNAL_SETUP_COMPLETED_KEY], true);
});

test("External bridge returns and clears queued autofill event logs on GET_EVENT_LOG", async () => {
  const { adapter } = createMemoryStorage();
  const queue = new EventLogQueue();
  queue.push({
    id: "evt-1",
    eventType: "autofill",
    tabHost: "boards.greenhouse.io",
    tabUrl: "https://boards.greenhouse.io/company/jobs/123",
    timestamp: "2026-12-15T12:00:00.000Z",
    detectedFieldsCount: 8,
    fieldsFilledCount: 6,
    success: true,
    message: "Filled 6 of 8 fields",
  });

  const peekRes = await handleExternalBridgeMessage(
    { type: "GET_EVENT_LOG", payload: { clear: false } },
    { origin: "https://applymate.app" },
    adapter,
    queue
  );
  assert.equal(peekRes.type, "GET_EVENT_LOG_RES");
  if (peekRes.type === "GET_EVENT_LOG_RES") {
    assert.ok(peekRes.payload);
    assert.equal(peekRes.payload.success, true);
    assert.equal(peekRes.payload.events.length, 1);
    assert.equal(peekRes.payload.events[0].tabHost, "boards.greenhouse.io");
  }
  assert.equal(queue.size(), 1);

  const drainRes = await handleExternalBridgeMessage(
    { type: "GET_EVENT_LOG", payload: { clear: true } },
    { origin: "https://applymate.app" },
    adapter,
    queue
  );
  assert.equal(drainRes.type, "GET_EVENT_LOG_RES");
  if (drainRes.type === "GET_EVENT_LOG_RES") {
    assert.ok(drainRes.payload);
    assert.equal(drainRes.payload.events.length, 1);
  }
  assert.equal(queue.size(), 0);
});

test("Dashboard syncClient handles missing extension runtime gracefully without throwing", async () => {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  delete (globalThis as { chrome?: unknown }).chrome;

  try {
    const pushRes = await pushProfileToExtension(makeSampleProfile(), {
      extensionId: "fake-ext-id",
      skipAudit: true,
    });
    assert.equal(pushRes.ok, false);
    assert.match(pushRes.reason ?? "", /unavailable|not available|not installed/i);

    const logRes = await pullEventLogsFromExtension({ extensionId: "fake-ext-id" });
    assert.equal(logRes.ok, false);
    assert.deepEqual(logRes.events, []);
  } finally {
    if (prevChrome !== undefined) {
      (globalThis as { chrome?: unknown }).chrome = prevChrome;
    }
  }
});

test("Dashboard syncClient completes round-trip sync with mocked chrome.runtime.sendMessage", async () => {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  const { adapter, store } = createMemoryStorage();
  const queue = new EventLogQueue();
  queue.push({
    id: "evt-roundtrip",
    eventType: "autofill",
    tabHost: "jobs.lever.co",
    tabUrl: "https://jobs.lever.co/acme/role",
    timestamp: "2026-12-15T12:10:00.000Z",
    detectedFieldsCount: 5,
    fieldsFilledCount: 5,
    success: true,
    message: "Filled 5 of 5 fields",
  });

  let capturedExtensionId: string | undefined;
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: {
      lastError: undefined,
      sendMessage(
        extensionId: string,
        message: unknown,
        callback: (response: unknown) => void
      ) {
        capturedExtensionId = extensionId;
        void handleExternalBridgeMessage(
          message,
          { origin: "http://localhost:3000" },
          adapter,
          queue
        ).then(callback);
      },
    },
  };

  try {
    setConfiguredExtensionId("applymate-test-ext-id");
    const sample = makeSampleProfile();
    const pushRes = await pushProfileToExtension(sample, {
      extensionId: "applymate-test-ext-id",
      skipAudit: true,
    });

    assert.equal(pushRes.ok, true);
    assert.equal(capturedExtensionId, "applymate-test-ext-id");
    const saved = store[EXTERNAL_STORAGE_PROFILE_KEY] as ReturnType<typeof makeSampleProfile>;
    assert.equal(saved.personal.email, "ethicalkhoriya@gmail.com");

    const logRes = await pullEventLogsFromExtension({
      extensionId: "applymate-test-ext-id",
    });
    assert.equal(logRes.ok, true);
    assert.equal(logRes.events.length, 1);
    assert.equal(logRes.events[0].tabHost, "jobs.lever.co");
  } finally {
    if (prevChrome !== undefined) {
      (globalThis as { chrome?: unknown }).chrome = prevChrome;
    } else {
      delete (globalThis as { chrome?: unknown }).chrome;
    }
  }
});

test("manifest includes dashboardBridge.js content script synced with centralized dashboard origins", () => {
  const manifestPath = path.join(process.cwd(), "extension/manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    content_scripts?: Array<{ matches?: string[]; js?: string[] }>;
  };

  const expectedMatches = toMatchPatterns(getAllowedDashboardOrigins());
  const bridgeScript = manifest.content_scripts?.find((cs) =>
    cs.js?.some((p) => p.endsWith("dashboardBridge.js"))
  );
  assert.ok(bridgeScript, "dashboardBridge.js entry missing from manifest.content_scripts");
  assert.deepEqual(bridgeScript?.matches, expectedMatches);
});

test("Safari dashboardBridge handler enforces origin, window source, and message allowlist", async () => {
  const { adapter, store } = createMemoryStorage();
  const queue = new EventLogQueue();
  const posted: Array<{ data: unknown; targetOrigin: string }> = [];
  const fakeWindow = { id: "dashboard-window" };
  let forwardedCount = 0;

  const handler = createDashboardBridgeHandler(
    async (payload) => {
      forwardedCount++;
      return handleExternalBridgeMessage(
        payload,
        { origin: "http://localhost:3000" },
        adapter,
        queue
      );
    },
    (data, targetOrigin) => {
      posted.push({ data, targetOrigin });
    },
    fakeWindow
  );

  // Wrong window.source -> ignored
  const wrongSource = await handler({
    source: { id: "iframe" },
    origin: "http://localhost:3000",
    data: {
      channel: DASHBOARD_BRIDGE_CHANNEL,
      direction: "to_extension",
      requestId: "req-1",
      payload: { type: "PING" },
    },
  });
  assert.equal(wrongSource, false);
  assert.equal(forwardedCount, 0);

  // Untrusted origin -> ignored
  const evilOrigin = await handler({
    source: fakeWindow,
    origin: "https://evil.example.com",
    data: {
      channel: DASHBOARD_BRIDGE_CHANNEL,
      direction: "to_extension",
      requestId: "req-2",
      payload: { type: "PROFILE_SYNC_PUSH", payload: makeSampleProfile() },
    },
  });
  assert.equal(evilOrigin, false);
  assert.equal(forwardedCount, 0);

  // Forbidden internal message -> rejected locally, never forwarded to background
  const forbiddenMsg = await handler({
    source: fakeWindow,
    origin: "http://localhost:3000",
    data: {
      channel: DASHBOARD_BRIDGE_CHANNEL,
      direction: "to_extension",
      requestId: "req-3",
      payload: { type: "TRIGGER_AUTOFILL" },
    },
  });
  assert.equal(forbiddenMsg, true);
  assert.equal(forwardedCount, 0);
  assert.equal(posted.length, 1);

  // Valid PROFILE_SYNC_PUSH from allowlisted origin -> persisted and acknowledged
  const validSync = await handler({
    source: fakeWindow,
    origin: "http://localhost:3000",
    data: {
      channel: DASHBOARD_BRIDGE_CHANNEL,
      direction: "to_extension",
      requestId: "req-4",
      payload: { type: "PROFILE_SYNC_PUSH", payload: makeSampleProfile() },
    },
  });
  assert.equal(validSync, true);
  assert.equal(forwardedCount, 1);
  assert.ok(store[EXTERNAL_STORAGE_PROFILE_KEY]);
});

test("Safari window.postMessage bridge completes round-trip sync without chrome or extensionId", async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  delete (globalThis as { chrome?: unknown }).chrome;

  const { adapter, store } = createMemoryStorage();
  const queue = new EventLogQueue();
  const listeners = new Set<(event: unknown) => void>();

  const fakeWindow: {
    location: { origin: string };
    addEventListener: (type: string, fn: (event: unknown) => void) => void;
    removeEventListener: (type: string, fn: (event: unknown) => void) => void;
    postMessage: (data: unknown, origin: string) => void;
  } = {
    location: { origin: "http://localhost:3000" },
    addEventListener(type, fn) {
      if (type === "message") listeners.add(fn);
    },
    removeEventListener(type, fn) {
      if (type === "message") listeners.delete(fn);
    },
    postMessage(data, origin) {
      const event = { source: fakeWindow, origin, data };
      queueMicrotask(() => {
        for (const fn of Array.from(listeners)) {
          fn(event);
        }
      });
    },
  };

  const bridgeHandler = createDashboardBridgeHandler(
    async (payload) =>
      handleExternalBridgeMessage(
        payload,
        { origin: "http://localhost:3000" },
        adapter,
        queue
      ),
    (data, targetOrigin) => fakeWindow.postMessage(data, targetOrigin),
    fakeWindow
  );

  fakeWindow.addEventListener("message", (evt) => {
    void bridgeHandler(evt as { source?: unknown; origin?: string; data?: unknown });
  });

  (globalThis as { window?: unknown }).window = fakeWindow;

  try {
    const pingRes = await pingExtensionBridge();
    assert.equal(pingRes.ok, true);
    assert.equal(pingRes.version, "1.0.0");

    const sample = makeSampleProfile();
    // Explicitly omit extensionId and chrome runtime: Safari bridge handles it seamlessly
    const pushRes = await pushProfileToExtension(sample, { skipAudit: true });
    assert.equal(pushRes.ok, true);
    const saved = store[EXTERNAL_STORAGE_PROFILE_KEY] as ReturnType<typeof makeSampleProfile>;
    assert.equal(saved.personal.email, "ethicalkhoriya@gmail.com");
  } finally {
    if (prevWindow !== undefined) {
      (globalThis as { window?: unknown }).window = prevWindow;
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
    if (prevChrome !== undefined) {
      (globalThis as { chrome?: unknown }).chrome = prevChrome;
    }
  }
});

test("browser.runtime.sendMessage rejection surfaces real error reason instead of swallowing it", async () => {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  const prevBrowser = (globalThis as { browser?: unknown }).browser;
  delete (globalThis as { chrome?: unknown }).chrome;

  (globalThis as { browser?: unknown }).browser = {
    runtime: {
      async sendMessage() {
        throw new Error("Safari denied external runtime message.");
      },
    },
  };

  try {
    const res = await pushProfileToExtension(makeSampleProfile(), {
      extensionId: "safari-test-id",
      skipAudit: true,
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, "REJECTED");
    assert.match(res.reason ?? "", /Safari denied external runtime message/);
  } finally {
    if (prevBrowser !== undefined) {
      (globalThis as { browser?: unknown }).browser = prevBrowser;
    } else {
      delete (globalThis as { browser?: unknown }).browser;
    }
    if (prevChrome !== undefined) {
      (globalThis as { chrome?: unknown }).chrome = prevChrome;
    }
  }
});

test("dashboardUrl helpers default cleanly and build parameterized routes", () => {
  assert.equal(getDashboardBaseUrl(), "http://localhost:3000");
  assert.equal(getDashboardPageUrl("/profile"), "http://localhost:3000/profile");
  assert.equal(getDashboardApiUrl("/api/ai/answer"), "http://localhost:3000/api/ai/answer");
});

test("EventLogQueue hydrates persisted events without duplicates and clears setup flag on empty reset sync", async () => {
  const persistedSnapshots: number[] = [];
  const queue = new EventLogQueue((events) => {
    persistedSnapshots.push(events.length);
  });

  queue.hydrate([
    {
      id: "evt-persisted-1",
      eventType: "autofill",
      tabHost: "jobs.lever.co",
      timestamp: "2026-12-15T10:00:00.000Z",
      fieldsFilledCount: 4,
      detectedFieldsCount: 5,
      success: true,
      message: "Filled 4 of 5",
    },
    {
      id: "evt-persisted-1",
      eventType: "autofill",
      tabHost: "jobs.lever.co",
      timestamp: "2026-12-15T10:00:00.000Z",
      fieldsFilledCount: 4,
      detectedFieldsCount: 5,
      success: true,
      message: "Duplicate",
    },
  ]);

  assert.equal(queue.size(), 1);
  queue.push({
    id: "evt-new-2",
    eventType: "undo",
    tabHost: "jobs.lever.co",
    timestamp: "2026-12-15T10:05:00.000Z",
    fieldsFilledCount: 4,
    detectedFieldsCount: 4,
    success: true,
    message: "Undid 4 fields",
  });
  queue.push({
    id: "evt-new-2",
    eventType: "undo",
    tabHost: "jobs.lever.co",
    timestamp: "2026-12-15T10:05:01.000Z",
    fieldsFilledCount: 4,
    detectedFieldsCount: 4,
    success: true,
    message: "Duplicate push ignored",
  });
  assert.equal(queue.size(), 2);
  assert.deepEqual(persistedSnapshots, [2]);

  const { adapter, store } = createMemoryStorage({
    [EXTERNAL_SETUP_COMPLETED_KEY]: true,
  });
  const resetRes = await handleExternalBridgeMessage(
    { type: "PROFILE_SYNC_PUSH", payload: EMPTY_PROFILE },
    { origin: "http://localhost:3000" },
    adapter,
    queue
  );
  assert.equal(resetRes.type, "PROFILE_SYNC_RES");
  assert.equal(store[EXTERNAL_SETUP_COMPLETED_KEY], false);
});

test("SETTINGS_SYNC_PUSH validates, normalizes, and persists automation settings across bridge", async () => {
  const { adapter, store } = createMemoryStorage();
  const queue = new EventLogQueue();

  const badSettings = await handleExternalBridgeMessage(
    { type: "SETTINGS_SYNC_PUSH", payload: "bad" },
    { origin: "http://localhost:3000" },
    adapter,
    queue
  );
  assert.equal(badSettings.type, "SETTINGS_SYNC_RES");
  if (badSettings.type === "SETTINGS_SYNC_RES") {
    assert.equal(badSettings.payload?.success, false);
  }

  const normalized = normalizeExtensionSettings({
    showFloatingButton: false,
    autoDetect: "not-boolean",
  });
  assert.equal(normalized.showFloatingButton, false);
  assert.equal(normalized.autoDetect, true);
  assert.equal(normalized.confirmBeforeFill, true);

  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: {
      sendMessage(
        _extId: string,
        message: unknown,
        callback: (res: unknown) => void
      ) {
        void handleExternalBridgeMessage(
          message,
          { origin: "http://localhost:3000" },
          adapter,
          queue
        ).then(callback);
      },
    },
  };

  try {
    const syncRes = await pushSettingsToExtension(
      { showFloatingButton: false, autoDetect: true, confirmBeforeFill: false },
      { extensionId: "test-ext-id" }
    );
    assert.equal(syncRes.ok, true);
    const saved = store[EXTERNAL_SETTINGS_KEY] as {
      showFloatingButton: boolean;
      confirmBeforeFill: boolean;
    };
    assert.equal(saved.showFloatingButton, false);
    assert.equal(saved.confirmBeforeFill, false);
  } finally {
    if (prevChrome !== undefined) {
      (globalThis as { chrome?: unknown }).chrome = prevChrome;
    } else {
      delete (globalThis as { chrome?: unknown }).chrome;
    }
  }
});

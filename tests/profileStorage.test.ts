import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCompletion,
  deleteProfile,
  getProfileServerSnapshot,
  loadProfile,
  loadSetupCompleted,
  PROFILE_STORAGE_KEY,
  resetProfile,
  saveProfile,
  setSetupCompleted,
  SETUP_COMPLETED_KEY,
} from "../src/lib/storage/profileStorage.ts";
import { EMPTY_PROFILE } from "../src/lib/profile/defaultProfile.ts";
import { SAMPLE_PROFILE } from "./fixtures/sampleProfile.ts";

function installMockWindowStorage() {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => void store.clear(),
    get length() {
      return store.size;
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
  };

  (globalThis as unknown as { window?: unknown }).window = {
    localStorage: mockLocalStorage,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  (globalThis as unknown as { localStorage?: unknown }).localStorage = mockLocalStorage;

  return {
    store,
    cleanup: () => {
      delete (globalThis as unknown as { window?: unknown }).window;
      delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
    },
  };
}

test("profileStorage falls back safely in SSR when window is undefined", () => {
  delete (globalThis as unknown as { window?: unknown }).window;
  delete (globalThis as unknown as { localStorage?: unknown }).localStorage;

  assert.strictEqual(loadSetupCompleted(), false);
  assert.deepStrictEqual(loadProfile(), EMPTY_PROFILE);
  assert.strictEqual(getProfileServerSnapshot(), EMPTY_PROFILE);
});

test("profileStorage saveProfile, loadProfile, resetProfile, deleteProfile, and setupCompleted lifecycle", () => {
  const env = installMockWindowStorage();
  try {
    assert.strictEqual(loadSetupCompleted(), false);
    setSetupCompleted(true);
    assert.strictEqual(loadSetupCompleted(), true);
    assert.strictEqual(env.store.get(SETUP_COMPLETED_KEY), "true");

    // Corrupted JSON in localStorage heals to EMPTY_PROFILE
    env.store.set(PROFILE_STORAGE_KEY, "{not-valid-json");
    assert.deepStrictEqual(loadProfile(), EMPTY_PROFILE);

    // Save real profile and verify loadProfile returns sanitized saved values
    saveProfile(SAMPLE_PROFILE);
    const loaded = loadProfile();
    assert.strictEqual(loaded.personal.email, SAMPLE_PROFILE.personal.email);
    assert.strictEqual(loaded.skills.length, SAMPLE_PROFILE.skills.length);
    assert.ok(loaded.updatedAt.length > 0);

    // resetProfile clears keys and setup flag
    const afterReset = resetProfile();
    assert.strictEqual(afterReset.personal.email, "");
    assert.strictEqual(env.store.has(PROFILE_STORAGE_KEY), false);
    assert.strictEqual(loadSetupCompleted(), false);

    // save again then deleteProfile clears everything
    setSetupCompleted(true);
    saveProfile(SAMPLE_PROFILE);
    deleteProfile();
    assert.strictEqual(env.store.has(PROFILE_STORAGE_KEY), false);
    assert.strictEqual(loadSetupCompleted(), false);
  } finally {
    env.cleanup();
  }
});

test("computeCompletion accurately reflects empty vs filled candidate profile", () => {
  assert.strictEqual(computeCompletion(EMPTY_PROFILE), 0);
  assert.strictEqual(computeCompletion(SAMPLE_PROFILE), 100);
});


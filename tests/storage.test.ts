import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStorageAdapter } from "../src/lib/storage/adapters/MemoryStorageAdapter.ts";
import { WebExtensionStorageAdapter } from "../src/lib/storage/adapters/WebExtensionStorageAdapter.ts";
import { LocalStorageAdapter } from "../src/lib/storage/adapters/LocalStorageAdapter.ts";
import { createStorageAdapter } from "../src/lib/storage/adapters/index.ts";
import { ProfileStorageService } from "../src/lib/storage/ProfileStorageService.ts";
import { sanitizeProfileData } from "../src/lib/storage/sanitizer.ts";
import {
  validatePreferences,
  validateCandidateProfile,
  isValid,
} from "../src/lib/validation/profileValidation.ts";
import { SAMPLE_PROFILE as DEFAULT_PROFILE } from "./fixtures/sampleProfile.ts";
import { EMPTY_PROFILE, createEmptyProfile } from "../src/lib/profile/defaultProfile.ts";
import type { CandidateProfile } from "../src/types/profile.ts";

test("MemoryStorageAdapter handles get, set, remove, clear, and getAll", async () => {
  const adapter = new MemoryStorageAdapter();
  assert.strictEqual(adapter.type, "memory");

  assert.strictEqual(await adapter.get("missing"), null);

  await adapter.set("key1", { hello: "world" });
  assert.deepStrictEqual(await adapter.get("key1"), { hello: "world" });

  const all = await adapter.getAll();
  assert.deepStrictEqual(all, { key1: { hello: "world" } });

  await adapter.remove("key1");
  assert.strictEqual(await adapter.get("key1"), null);

  await adapter.set("a", 1);
  await adapter.set("b", 2);
  await adapter.clear();
  assert.strictEqual(await adapter.get("a"), null);
});

test("LocalStorageAdapter operates with mock window.localStorage", async () => {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
    get length() {
      return store.size;
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
  };

  (globalThis as unknown as { window: unknown }).window = {
    localStorage: mockLocalStorage,
  };

  const adapter = new LocalStorageAdapter();
  assert.strictEqual(adapter.type, "localStorage");

  await adapter.set("test_key", { user: "Naitik" });
  assert.deepStrictEqual(await adapter.get("test_key"), { user: "Naitik" });

  await adapter.remove("test_key");
  assert.strictEqual(await adapter.get("test_key"), null);

  delete (globalThis as unknown as { window?: unknown }).window;
});

test("WebExtensionStorageAdapter operates with mock browser.storage.local", async () => {
  const store: Record<string, unknown> = {};
  (globalThis as unknown as { browser: unknown }).browser = {
    storage: {
      local: {
        get: async (key: string | null) => {
          if (!key) return { ...store };
          return { [key]: store[key] };
        },
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items);
        },
        remove: async (key: string) => {
          delete store[key];
        },
        clear: async () => {
          for (const k of Object.keys(store)) delete store[k];
        },
      },
    },
  };

  const adapter = new WebExtensionStorageAdapter();
  assert.strictEqual(adapter.type, "extension");

  await adapter.set("candidate", { name: "Naitik Khoriya" });
  assert.deepStrictEqual(await adapter.get("candidate"), { name: "Naitik Khoriya" });

  await adapter.remove("candidate");
  assert.strictEqual(await adapter.get("candidate"), null);

  delete (globalThis as unknown as { browser?: unknown }).browser;
});

test("createStorageAdapter creates requested or fallback adapter", () => {
  const mem = createStorageAdapter("memory");
  assert.strictEqual(mem.type, "memory");
});

test("sanitizeProfileData heals corrupted and missing data", () => {
  // Completely empty
  const emptyRes = sanitizeProfileData(null);
  assert.strictEqual(emptyRes.healed, true);
  assert.strictEqual(emptyRes.profile.personal.firstName, "");

  // Partial missing sections
  const partialRes = sanitizeProfileData({
    personal: {
      firstName: "Naitik",
      lastName: "Khoriya",
      // missing email, title, etc.
    },
    // missing social, experience, education, skills, preferences
  });
  assert.strictEqual(partialRes.healed, true);
  assert.strictEqual(partialRes.profile.personal.firstName, "Naitik");
  assert.strictEqual(typeof partialRes.profile.personal.email, "string");
  assert.strictEqual(Array.isArray(partialRes.profile.experience), true);
  assert.strictEqual(Array.isArray(partialRes.profile.skills), true);
  assert.strictEqual(typeof partialRes.profile.preferences.workAuthorization, "string");

  // Corrupted array items
  const corruptedExp = sanitizeProfileData({
    ...DEFAULT_PROFILE,
    experience: ["corrupted", 123, null],
  });
  assert.strictEqual(corruptedExp.healed, true);
  assert.strictEqual(corruptedExp.profile.experience.length, 3);
  assert.strictEqual(typeof corruptedExp.profile.experience[0].id, "string");
});

test("validatePreferences and validateCandidateProfile succeed on valid data", () => {
  const prefErrors = validatePreferences(DEFAULT_PROFILE.preferences);
  assert.strictEqual(isValid(prefErrors), true);

  const fullValidation = validateCandidateProfile(DEFAULT_PROFILE);
  assert.strictEqual(fullValidation.valid, true);
});

test("ProfileStorageService performs full CRUD on profile and sections", async () => {
  const adapter = new MemoryStorageAdapter();
  const service = new ProfileStorageService(adapter);

  // 1. Initial retrieval heals with empty baseline profile
  const initial = await service.getProfile();
  assert.strictEqual(initial.personal.firstName, "");

  // 2. Update personal
  const updatedP = await service.updatePersonal({ bio: "Updated test bio" });
  assert.strictEqual(updatedP.personal.bio, "Updated test bio");

  // 3. Update preferences
  const updatedPref = await service.updatePreferences({
    noticePeriod: "1 month",
    openToRemote: true,
  });
  assert.strictEqual(updatedPref.preferences.noticePeriod, "1 month");
  assert.strictEqual(updatedPref.preferences.openToRemote, true);

  // 4. Update skills
  const updatedSkills = await service.updateSkills(["Playwright", "Jest", "TypeScript"]);
  assert.deepStrictEqual(updatedSkills.skills, ["Playwright", "Jest", "TypeScript"]);

  // 5. Experience CRUD
  const newExp = {
    id: "test-exp-1",
    company: "Test Corp",
    role: "Automation Lead",
    startDate: "2025-01",
    endDate: "2025-12",
    current: false,
    description: "Built automated test suites",
    skills: ["Jest"],
  };
  await service.addExperience(newExp);
  let current = await service.getProfile();
  assert.strictEqual(current.experience.some((x) => x.id === "test-exp-1"), true);

  await service.updateExperience("test-exp-1", { role: "Principal SDET" });
  current = await service.getProfile();
  assert.strictEqual(current.experience.find((x) => x.id === "test-exp-1")?.role, "Principal SDET");

  await service.deleteExperience("test-exp-1");
  current = await service.getProfile();
  assert.strictEqual(current.experience.some((x) => x.id === "test-exp-1"), false);

  // 6. Education CRUD
  const newEdu = {
    id: "test-edu-1",
    institution: "Test University",
    degree: "M.S.",
    fieldOfStudy: "Software Engineering",
    startDate: "2025-01",
    endDate: "2027-01",
    current: true,
  };
  await service.addEducation(newEdu);
  current = await service.getProfile();
  assert.strictEqual(current.education.some((x) => x.id === "test-edu-1"), true);

  await service.deleteEducation("test-edu-1");
  current = await service.getProfile();
  assert.strictEqual(current.education.some((x) => x.id === "test-edu-1"), false);

  // 7. Reset profile
  const reset = await service.resetProfile();
  assert.strictEqual(reset.personal.bio, EMPTY_PROFILE.personal.bio);

  // 8. Delete profile
  await service.deleteProfile();
  const deleted = await service.getProfile();
  assert.strictEqual(deleted.personal.firstName, ""); // recovered with empty baseline
});

test("ProfileStorageService notifications trigger on updates", async () => {
  const adapter = new MemoryStorageAdapter();
  const service = new ProfileStorageService(adapter);

  let notified = false;
  let receivedProfile: CandidateProfile | null = null;
  const unsubscribe = service.subscribe((p) => {
    notified = true;
    receivedProfile = p;
  });

  await service.updatePersonal({ firstName: "Naitik Updated" });
  assert.strictEqual(notified, true);
  assert.ok(receivedProfile);
  assert.strictEqual((receivedProfile as CandidateProfile).personal.firstName, "Naitik Updated");

  unsubscribe();
  notified = false;
  await service.updatePersonal({ firstName: "Another Update" });
  assert.strictEqual(notified, false);
});

test("ProfileStorageService exports and imports JSON", async () => {
  const adapter = new MemoryStorageAdapter();
  const service = new ProfileStorageService(adapter);

  await service.saveProfile(DEFAULT_PROFILE);
  const exported = await service.exportProfileJson();
  assert.strictEqual(typeof exported, "string");
  const parsed = JSON.parse(exported);
  assert.strictEqual(parsed.personal.firstName, "Naitik");

  // Modify and re-import
  parsed.personal.firstName = "Imported Name";
  const importResult = await service.importProfileJson(JSON.stringify(parsed));
  assert.strictEqual(importResult.success, true);

  const current = await service.getProfile();
  assert.strictEqual(current.personal.firstName, "Imported Name");

  // Invalid JSON
  const badImport = await service.importProfileJson("not-json");
  assert.strictEqual(badImport.success, false);
});

test("sanitizeProfileData strips unsafe URL protocols from social links", () => {
  const sanitized = sanitizeProfileData({
    ...EMPTY_PROFILE,
    social: {
      linkedin: "javascript:alert(1)",
      github: "data:text/html,xss",
      portfolio: "https://candidate.dev",
    },
  });
  assert.strictEqual(sanitized.healed, true);
  assert.strictEqual(sanitized.profile.social.linkedin, "");
  assert.strictEqual(sanitized.profile.social.github, "");
  assert.strictEqual(sanitized.profile.social.portfolio, "https://candidate.dev/");
});

test("ProfileStorageService resetProfile clears stored key, supports strict save, and reports all import validation errors", async () => {
  const adapter = new MemoryStorageAdapter();
  const service = new ProfileStorageService(adapter);

  await service.saveProfile(DEFAULT_PROFILE);
  assert.ok(await adapter.get("applymate_profile"));

  await service.resetProfile();
  assert.strictEqual(await adapter.get("applymate_profile"), null);

  // Strict save rejects incomplete profile without writing
  const strictRes = await service.saveProfile(EMPTY_PROFILE, { strict: true });
  assert.strictEqual(strictRes.valid, false);
  assert.strictEqual(await adapter.get("applymate_profile"), null);

  // importProfileJson returns preference validation errors when preferences are missing
  const missingPrefs = {
    ...DEFAULT_PROFILE,
    preferences: { ...DEFAULT_PROFILE.preferences, workAuthorization: "", noticePeriod: "" },
  };
  const importRes = await service.importProfileJson(JSON.stringify(missingPrefs));
  assert.strictEqual(importRes.success, false);
  assert.ok(
    importRes.errors?.some((msg) => /work authorization|notice period/i.test(msg)),
    "Expected preference validation errors in importProfileJson response"
  );
});

test("WebExtensionStorageAdapter handles Chrome callback-style API and lastError", async () => {
  const store: Record<string, unknown> = {};
  let nextError: { message: string } | undefined;

  (globalThis as unknown as { browser?: unknown }).browser = undefined;
  (globalThis as unknown as { chrome?: unknown }).chrome = {
    runtime: {
      get lastError() {
        return nextError;
      },
    },
    storage: {
      local: {
        get: (key: string | null, cb: (res: Record<string, unknown>) => void) => {
          if (!key) cb({ ...store });
          else cb({ [key]: store[key] });
        },
        set: (items: Record<string, unknown>, cb: () => void) => {
          if (!nextError) Object.assign(store, items);
          cb();
        },
        remove: (key: string, cb: () => void) => {
          if (!nextError) delete store[key];
          cb();
        },
        clear: (cb: () => void) => {
          if (!nextError) {
            for (const k of Object.keys(store)) delete store[k];
          }
          cb();
        },
      },
    },
  };

  try {
    const adapter = new WebExtensionStorageAdapter();
    await adapter.set("profile", { name: "Naitik" });
    assert.deepStrictEqual(await adapter.get("profile"), { name: "Naitik" });
    assert.deepStrictEqual(await adapter.getAll(), { profile: { name: "Naitik" } });

    await adapter.remove("profile");
    assert.strictEqual(await adapter.get("profile"), null);

    await adapter.set("temp", 123);
    await adapter.clear();
    assert.strictEqual(await adapter.get("temp"), null);

    nextError = { message: "Quota exceeded" };
    await assert.rejects(() => adapter.set("overflow", "x"), /Quota exceeded/);
    await assert.rejects(() => adapter.remove("overflow"), /Quota exceeded/);
    await assert.rejects(() => adapter.clear(), /Quota exceeded/);
  } finally {
    delete (globalThis as unknown as { browser?: unknown }).browser;
    delete (globalThis as unknown as { chrome?: unknown }).chrome;
  }
});

test("sanitizeProfileData flags healed=true and records issues for malformed nested fields, skills, and updatedAt", () => {
  const res = sanitizeProfileData({
    personal: {
      ...EMPTY_PROFILE.personal,
      firstName: "  Naitik  ",
      lastName: 99,
    },
    experience: [
      {
        company: "Acme",
        role: "SDET",
        startDate: "2026-01",
        skills: [" Playwright ", "Playwright", "", 42],
      },
    ],
    education: [{ degree: "B.Tech" }],
    skills: [" TypeScript ", "TypeScript", "   ", 123],
    preferences: { willingToRelocate: "yes", workAuthorization: 123 },
    updatedAt: "not-a-valid-iso-date",
  });

  assert.strictEqual(res.healed, true);
  assert.strictEqual(res.profile.personal.firstName, "  Naitik  ");
  assert.strictEqual(res.profile.personal.lastName, "");
  assert.ok(res.profile.experience[0].id.length > 0);
  assert.deepStrictEqual(res.profile.experience[0].skills, ["Playwright"]);
  assert.deepStrictEqual(res.profile.skills, ["TypeScript"]);
  assert.strictEqual(res.profile.preferences.willingToRelocate, false);
  assert.ok(res.issues.some((i) => i.includes("personal.lastName")));
  assert.ok(res.issues.some((i) => i.includes("preferences.willingToRelocate")));
  assert.ok(res.issues.some((i) => i.includes("updatedAt")));
});

test("createEmptyProfile returns isolated deep clones and updateSection does not share nested arrays", async () => {
  const a = createEmptyProfile();
  const b = createEmptyProfile();
  a.skills.push("Playwright");
  a.technicalSkills?.primarySkills.push("TypeScript");
  assert.strictEqual(b.skills.length, 0);
  assert.strictEqual(b.technicalSkills?.primarySkills.length, 0);
  assert.strictEqual(EMPTY_PROFILE.skills.length, 0);

  const service = new ProfileStorageService(new MemoryStorageAdapter());
  const updated = await service.updateSection("technicalSkills", { skillSummary: "QA" });
  updated.technicalSkills?.frameworks.push("Next.js");
  assert.strictEqual(EMPTY_PROFILE.technicalSkills?.frameworks.length, 0);
});

/**
 * ApplyMate — Extension Automation Settings Persistence
 *
 * Persists Settings toggles (`showFloatingButton`, `autoDetect`, `confirmBeforeFill`)
 * locally in `localStorage` under `applymate_settings` and syncs non-blockingly
 * to the Safari/Chrome extension (`browser.storage.local`).
 */

import { useSyncExternalStore } from "react";
import type { ExtensionSettings } from "@/types/extension";

export const EXTENSION_SETTINGS_KEY = "applymate_settings";

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
  showFloatingButton: true,
  autoDetect: true,
  confirmBeforeFill: true,
  allowPersonalDemographics: false,
};

let cachedSettings: ExtensionSettings | null = null;
const settingsListeners = new Set<() => void>();

function notifySettingsListeners(): void {
  for (const listener of settingsListeners) {
    listener();
  }
}

export function loadExtensionSettings(): ExtensionSettings {
  if (typeof window === "undefined") {
    return { ...DEFAULT_EXTENSION_SETTINGS };
  }
  try {
    const raw = localStorage.getItem(EXTENSION_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_EXTENSION_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ExtensionSettings>;
    return {
      showFloatingButton:
        typeof parsed.showFloatingButton === "boolean"
          ? parsed.showFloatingButton
          : DEFAULT_EXTENSION_SETTINGS.showFloatingButton,
      autoDetect:
        typeof parsed.autoDetect === "boolean"
          ? parsed.autoDetect
          : DEFAULT_EXTENSION_SETTINGS.autoDetect,
      confirmBeforeFill:
        typeof parsed.confirmBeforeFill === "boolean"
          ? parsed.confirmBeforeFill
          : DEFAULT_EXTENSION_SETTINGS.confirmBeforeFill,
      allowPersonalDemographics:
        typeof parsed.allowPersonalDemographics === "boolean"
          ? parsed.allowPersonalDemographics
          : DEFAULT_EXTENSION_SETTINGS.allowPersonalDemographics,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : undefined,
    };
  } catch {
    return { ...DEFAULT_EXTENSION_SETTINGS };
  }
}

export function saveExtensionSettings(next: ExtensionSettings): ExtensionSettings {
  const updated: ExtensionSettings = {
    showFloatingButton: Boolean(next.showFloatingButton),
    autoDetect: Boolean(next.autoDetect),
    confirmBeforeFill: Boolean(next.confirmBeforeFill),
    allowPersonalDemographics: Boolean(next.allowPersonalDemographics),
    updatedAt: new Date().toISOString(),
  };
  cachedSettings = updated;

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(EXTENSION_SETTINGS_KEY, JSON.stringify(updated));
    } catch {}
    void import("../extension/syncClient")
      .then(({ pushSettingsToExtension }) => pushSettingsToExtension(updated))
      .catch(() => {});
  }

  notifySettingsListeners();
  return updated;
}

export function resetExtensionSettings(): void {
  cachedSettings = { ...DEFAULT_EXTENSION_SETTINGS };
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(EXTENSION_SETTINGS_KEY);
    } catch {}
    void import("../extension/syncClient")
      .then(({ pushSettingsToExtension }) =>
        pushSettingsToExtension(DEFAULT_EXTENSION_SETTINGS)
      )
      .catch(() => {});
  }
  notifySettingsListeners();
}

function subscribeSettings(callback: () => void): () => void {
  settingsListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === EXTENSION_SETTINGS_KEY) {
      cachedSettings = loadExtensionSettings();
      callback();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    settingsListeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getSettingsSnapshot(): ExtensionSettings {
  if (!cachedSettings) {
    cachedSettings = loadExtensionSettings();
  }
  return cachedSettings;
}

function getSettingsServerSnapshot(): ExtensionSettings {
  return DEFAULT_EXTENSION_SETTINGS;
}

export function useExtensionSettings(): [
  ExtensionSettings,
  (next: ExtensionSettings) => ExtensionSettings,
] {
  const settings = useSyncExternalStore(
    subscribeSettings,
    getSettingsSnapshot,
    getSettingsServerSnapshot
  );
  return [settings, saveExtensionSettings];
}


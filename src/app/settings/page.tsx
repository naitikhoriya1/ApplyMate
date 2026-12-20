"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ShieldCheck,
  Download,
  Upload,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProfileStorageService } from "@/lib/storage/ProfileStorageService";
import {
  deleteProfile,
  loadProfile,
  saveProfile,
  setSetupCompleted,
} from "@/lib/storage/profileStorage";
import {
  EXTENSION_SETTINGS_KEY,
  resetExtensionSettings,
  useExtensionSettings,
} from "@/lib/storage/settingsStorage";
import {
  EXTENSION_ID_STORAGE_KEY,
  EXTENSION_EVENT_LOGS_KEY,
  getConfiguredExtensionId,
  setConfiguredExtensionId,
  pushProfileToExtension,
  pullEventLogsFromExtension,
  pingExtensionBridge,
} from "@/lib/extension/syncClient";
import {
  APPLICATIONS_STORAGE_KEY,
  ACTIVITY_STORAGE_KEY,
} from "@/lib/storage/applicationStorage";
import { RESUME_DB_NAME } from "@/lib/storage/resumeStorage";
import { createStorageAdapter } from "@/lib/storage/adapters";
import { triggerBrowserDownload } from "@/utils/download";

export default function SettingsPage() {
  const [extSettings, updateExtSettings] = useExtensionSettings();
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [dataErrorMessage, setDataErrorMessage] = useState<string | null>(null);
  const storedExtensionId = useSyncExternalStore(
    () => () => {},
    getConfiguredExtensionId,
    () => ""
  );
  const [draftExtensionId, setDraftExtensionId] = useState<string | null>(null);
  const extensionId = draftExtensionId ?? storedExtensionId;
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"idle" | "connected" | "unavailable" | "error">("idle");
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [dataActionMessage, setDataActionMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void pingExtensionBridge({
      extensionId: storedExtensionId.trim() || undefined,
    }).then((res) => {
      if (!active) return;
      if (res.ok) {
        setSyncStatus("connected");
      } else if (res.code === "UNAVAILABLE" || res.code === "NOT_CONFIGURED") {
        setSyncStatus("unavailable");
      } else {
        setSyncStatus("error");
      }
    });
    return () => {
      active = false;
    };
  }, [storedExtensionId]);

  const handleSaveExtensionId = () => {
    setConfiguredExtensionId(extensionId);
    setDraftExtensionId(null);
    setSyncMessage(
      extensionId.trim()
        ? "Saved Extension ID override for Chromium external runtime messaging."
        : "Cleared Extension ID override (Safari uses automatic bridge)."
    );
  };

  const handleSyncProfileNow = async () => {
    setSyncBusy(true);
    setSyncMessage(null);
    if (extensionId.trim()) {
      setConfiguredExtensionId(extensionId);
    }
    const result = await pushProfileToExtension(loadProfile(), {
      extensionId: extensionId.trim() || undefined,
    });
    setSyncBusy(false);
    if (result.ok) {
      setSyncStatus("connected");
      setSyncMessage("Profile synced to extension storage.");
    } else if (result.code === "UNAVAILABLE" || result.code === "NOT_CONFIGURED") {
      setSyncStatus("unavailable");
      setSyncMessage(result.reason ?? "Extension is not paired on this page.");
    } else {
      setSyncStatus("error");
      setSyncMessage(result.reason ?? "Extension sync did not complete.");
    }
  };

  const handlePullEventLogs = async () => {
    setSyncBusy(true);
    setSyncMessage(null);
    const result = await pullEventLogsFromExtension({
      extensionId: extensionId.trim() || undefined,
    });
    setSyncBusy(false);
    if (result.ok) {
      setSyncStatus("connected");
      setSyncMessage(
        result.events.length > 0
          ? `Pulled ${result.events.length} autofill event log${result.events.length === 1 ? "" : "s"} from extension.`
          : "Extension reachable; no new autofill event logs queued."
      );
    } else {
      setSyncStatus(
        result.code === "UNAVAILABLE" || result.code === "NOT_CONFIGURED"
          ? "unavailable"
          : "error"
      );
      setSyncMessage(result.reason ?? "Could not pull event logs.");
    }
  };

  const handleExportProfile = async () => {
    setDataErrorMessage(null);
    const service = new ProfileStorageService();
    const json = await service.exportProfileJson();
    triggerBrowserDownload(
      `applymate-profile-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      "application/json"
    );
    setDataActionMessage("Exported profile JSON locally.");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setDataErrorMessage(null);
    setDataActionMessage(null);

    try {
      const text = await file.text();
      const service = new ProfileStorageService();
      const result = await service.importProfileJson(text);
      if (!result.success || !result.profile) {
        setDataErrorMessage(
          result.errors?.length
            ? result.errors.join(" ")
            : "Imported JSON failed profile validation."
        );
        return;
      }
      saveProfile(result.profile);
      setSetupCompleted(true);
      setDataActionMessage(`Imported profile from "${file.name}".`);
    } catch {
      setDataErrorMessage("Could not read JSON file.");
    }
  };

  const handleConfirmClearAllData = async () => {
    setDataErrorMessage(null);
    deleteProfile();
    setSetupCompleted(false);
    resetExtensionSettings();
    const adapter = createStorageAdapter();
    await adapter.remove("applymate_profile");
    await adapter.remove("applymate_setup_completed");
    await adapter.remove(APPLICATIONS_STORAGE_KEY);
    await adapter.remove(ACTIVITY_STORAGE_KEY);
    await adapter.remove("applymate_last_job_analysis");
    await adapter.remove(EXTENSION_ID_STORAGE_KEY);
    await adapter.remove(EXTENSION_EVENT_LOGS_KEY);
    await adapter.remove(EXTENSION_SETTINGS_KEY);
    await adapter.remove("applymate_theme");
    setDraftExtensionId("");

    if (typeof indexedDB !== "undefined") {
      await new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase(RESUME_DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    }

    setConfirmClearOpen(false);
    setDataActionMessage(
      "Cleared all local profile, resume, and application tracker data."
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-200 max-w-4xl">
      {/* Header Bar */}
      <div className="pb-2 border-b border-zinc-200/80 dark:border-zinc-800">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          Settings & Preferences
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Configure Safari Web Extension automation, supported job boards, and local profile security.
        </p>
      </div>

      {/* Safari Extension Pairing Card */}
      <Card className="border-blue-200/80 dark:border-blue-900/40 bg-linear-to-b from-blue-50/20 to-white dark:from-blue-950/10 dark:to-zinc-900">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <CardTitle>Safari Extension Pairing</CardTitle>
                <CardDescription>
                  Manifest V3 Extension Runtime status
                </CardDescription>
              </div>
            </div>
            <Badge
              variant={
                syncStatus === "connected"
                  ? "success"
                  : syncStatus === "unavailable"
                  ? "warning"
                  : "default"
              }
            >
              {syncStatus === "connected"
                ? "Synced"
                : syncStatus === "unavailable"
                ? "Extension Not Paired"
                : "Ready (MV3 Bridge)"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/60 text-xs">
            <div>
              <span className="text-zinc-400 block mb-0.5">Manifest Version</span>
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">v3 (Safari 14+)</span>
            </div>
            <div>
              <span className="text-zinc-400 block mb-0.5">Permissions</span>
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">storage, activeTab</span>
            </div>
            <div>
              <span className="text-zinc-400 block mb-0.5">Content Script</span>
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">document_idle</span>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={extensionId}
                onChange={(e) => setDraftExtensionId(e.target.value)}
                placeholder="Extension ID (optional in dev; saved locally)"
                aria-label="Browser Extension ID"
                className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
              <Button
                onClick={handleSaveExtensionId}
                size="sm"
                variant="outline"
                className="text-xs shrink-0"
              >
                Save ID
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-zinc-500 max-w-md">
                Safari syncs automatically via the origin-verified Dashboard bridge (<code className="font-mono">dashboardBridge.js</code>). Extension ID above is only needed as a Chromium <code className="font-mono">externally_connectable</code> override.
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  onClick={handlePullEventLogs}
                  disabled={syncBusy}
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Pull Logs</span>
                </Button>
                <Button
                  onClick={handleSyncProfileNow}
                  disabled={syncBusy}
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? "animate-spin" : ""}`} />
                  <span>{syncBusy ? "Syncing..." : "Sync Profile to Extension"}</span>
                </Button>
              </div>
            </div>

            {syncMessage && (
              <p className="text-xs text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/60 rounded-lg px-3 py-2">
                {syncMessage}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Autofill Automation Rules */}
      <Card>
        <CardHeader>
          <CardTitle>Autofill Automation Rules</CardTitle>
          <CardDescription>
            Control how and when ApplyMate interacts with input elements on job boards.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 divide-y divide-zinc-100 dark:divide-zinc-800/60">
          <div className="flex items-center justify-between pt-3 first:pt-0">
            <div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Display Floating ApplyMate Button
              </div>
              <div className="text-xs text-zinc-500 mt-0.5">
                Renders the circular action button in the bottom-right corner when job portals are detected.
              </div>
            </div>
            <input
              type="checkbox"
              checked={extSettings.showFloatingButton}
              onChange={(e) =>
                updateExtSettings({
                  ...extSettings,
                  showFloatingButton: e.target.checked,
                })
              }
              className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between pt-3">
            <div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Auto-detect Form Fields
              </div>
              <div className="text-xs text-zinc-500 mt-0.5">
                Automatically scans for Name, Email, Phone, LinkedIn, and Resume inputs.
              </div>
            </div>
            <input
              type="checkbox"
              checked={extSettings.autoDetect}
              onChange={(e) =>
                updateExtSettings({
                  ...extSettings,
                  autoDetect: e.target.checked,
                })
              }
              className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between pt-3">
            <div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Confirm Before Autofilling
              </div>
              <div className="text-xs text-zinc-500 mt-0.5">
                Show a preview count before populating form fields from the floating assistant.
              </div>
            </div>
            <input
              type="checkbox"
              checked={extSettings.confirmBeforeFill}
              onChange={(e) =>
                updateExtSettings({
                  ...extSettings,
                  confirmBeforeFill: e.target.checked,
                })
              }
              className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between pt-3">
            <div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Autofill Personal Demographics (Opt-In)
              </div>
              <div className="text-xs text-zinc-500 mt-0.5">
                Allow autofilling Date of Birth, Gender, Nationality, Marital Status, and Valid Passport fields when configured in your profile. EEO/government IDs remain permanently blocked.
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(extSettings.allowPersonalDemographics)}
              onChange={(e) =>
                updateExtSettings({
                  ...extSettings,
                  allowPersonalDemographics: e.target.checked,
                })
              }
              className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between pt-3">
            <div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Manual Submission Confirmation
              </div>
              <div className="text-xs text-zinc-500 mt-0.5">
                ApplyMate never submits forms automatically and only records submissions after your explicit confirmation.
              </div>
            </div>
            <Badge variant="success" className="text-[10px]">
              Always Enforced
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Supported Portals */}
      <Card>
        <CardHeader>
          <CardTitle>Supported Job Application Portals</CardTitle>
          <CardDescription>
            Target job systems where ApplyMate field mappings are calibrated.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { name: "Greenhouse", status: "Calibrated" },
              { name: "Lever", status: "Calibrated" },
              { name: "Workday", status: "Calibrated" },
              { name: "Ashby", status: "Calibrated" },
              { name: "BambooHR", status: "Calibrated" },
              { name: "LinkedIn Easy Apply", status: "Calibrated" },
            ].map((portal) => (
              <div
                key={portal.name}
                className="p-3.5 rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40 flex items-center justify-between text-xs"
              >
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  {portal.name}
                </span>
                <Badge variant="success" className="text-[10px]">
                  {portal.status}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Data Export & Reset */}
      <Card>
        <CardHeader>
          <CardTitle>Data Management & Local Storage</CardTitle>
          <CardDescription>
            ApplyMate runs fully client-side. Your information remains strictly within your browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {dataErrorMessage && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs text-red-800 dark:text-red-200">
              {dataErrorMessage}
            </div>
          )}
          {dataActionMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-200">
              {dataActionMessage}
            </div>
          )}
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportFile}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-xs"
              onClick={handleExportProfile}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Full Profile as JSON</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-xs"
              onClick={() => importInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Profile JSON</span>
            </Button>
            <Button
              size="sm"
              variant="danger"
              className="gap-1.5 text-xs"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All Local Data</span>
            </Button>
          </div>

          {confirmClearOpen && (
            <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 space-y-2">
              <p className="text-xs font-semibold text-red-800 dark:text-red-200">
                Confirm permanent deletion of all local ApplyMate data?
              </p>
              <p className="text-xs text-red-700 dark:text-red-300">
                This removes your saved profile, stored PDF resumes (IndexedDB), and application tracker records.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmClearOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={handleConfirmClearAllData}
                >
                  Confirm Delete All
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

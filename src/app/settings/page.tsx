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
import { GlassToggle, PageHeader } from "@/components/ui/GlassKit";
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
import {
  CONTACTS_STORAGE_KEY,
  INTERVIEWS_STORAGE_KEY,
} from "@/lib/storage/workspaceStorage";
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
  const [syncStatus, setSyncStatus] = useState<
    "idle" | "connected" | "unavailable" | "error"
  >("idle");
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
    await adapter.remove(INTERVIEWS_STORAGE_KEY);
    await adapter.remove(CONTACTS_STORAGE_KEY);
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
      "Cleared all local profile, resume, interview, contact, and tracker data."
    );
  };

  return (
    <div className="space-y-6 max-w-4xl soft-fade-in">
      <PageHeader
        title="Settings"
        subtitle={
          syncStatus === "connected"
            ? "Your Safari & Chrome extension bridge is synced and ready."
            : "Configure autofill rules, extension pairing, and local browser privacy."
        }
      />

      {/* Safari Extension Pairing Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-2xl hero-card-pink flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <CardTitle>Extension Pairing</CardTitle>
                <CardDescription>
                  Manifest V3 runtime status &amp; bridge controls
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.08] text-xs">
            <div>
              <span className="text-[#6B7280] dark:text-[#A4A0B2] block mb-0.5">
                Manifest Version
              </span>
              <span className="font-bold text-[#1A1A1A] dark:text-white">
                v3 (Safari 14+)
              </span>
            </div>
            <div>
              <span className="text-[#6B7280] dark:text-[#A4A0B2] block mb-0.5">
                Permissions
              </span>
              <span className="font-bold text-[#1A1A1A] dark:text-white">
                storage, activeTab
              </span>
            </div>
            <div>
              <span className="text-[#6B7280] dark:text-[#A4A0B2] block mb-0.5">
                Content Script
              </span>
              <span className="font-bold text-[#1A1A1A] dark:text-white">
                document_idle
              </span>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={extensionId}
                onChange={(e) => setDraftExtensionId(e.target.value)}
                placeholder="Extension ID (optional in dev; saved locally)"
                aria-label="Browser Extension ID"
                className="flex-1 rounded-full border border-black/[0.08] dark:border-white/12 bg-white/80 dark:bg-white/[0.06] px-4 py-2 text-xs text-[#1A1A1A] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-pink-400/25"
              />
              <Button
                onClick={handleSaveExtensionId}
                size="sm"
                variant="outline"
                className="shrink-0"
              >
                Save ID
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] max-w-md leading-relaxed">
                Safari syncs automatically via the origin-verified bridge (
                <code className="font-mono text-[11px]">dashboardBridge.js</code>
                ). Extension ID above is only needed for Chromium external runtime overrides.
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  onClick={handlePullEventLogs}
                  disabled={syncBusy}
                  size="sm"
                  variant="outline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Pull Logs</span>
                </Button>
                <Button
                  onClick={handleSyncProfileNow}
                  disabled={syncBusy}
                  size="sm"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? "animate-spin" : ""}`} />
                  <span>{syncBusy ? "Syncing..." : "Sync Profile"}</span>
                </Button>
              </div>
            </div>

            {syncMessage && (
              <p className="text-xs font-medium text-[#1A1A1A] dark:text-[#E5E2EE] bg-white/70 dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/10 rounded-2xl px-4 py-2.5">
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
            Control how ApplyMate detects and interacts with fields across job boards.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 divide-y divide-black/[0.05] dark:divide-white/[0.08]">
          <div className="flex items-center justify-between gap-4 pt-4 first:pt-0">
            <div>
              <div className="text-sm font-bold text-[#1A1A1A] dark:text-white">
                Display Floating ApplyMate Button
              </div>
              <div className="text-xs text-[#6B7280] dark:text-[#A4A0B2] mt-0.5">
                Renders the circular action button on supported job application portals.
              </div>
            </div>
            <GlassToggle
              checked={extSettings.showFloatingButton}
              label="Display Floating ApplyMate Button"
              onChange={(next) =>
                updateExtSettings({ ...extSettings, showFloatingButton: next })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-4">
            <div>
              <div className="text-sm font-bold text-[#1A1A1A] dark:text-white">
                Auto-detect Form Fields
              </div>
              <div className="text-xs text-[#6B7280] dark:text-[#A4A0B2] mt-0.5">
                Automatically scans for Name, Email, Phone, LinkedIn, and Resume inputs.
              </div>
            </div>
            <GlassToggle
              checked={extSettings.autoDetect}
              label="Auto-detect Form Fields"
              onChange={(next) =>
                updateExtSettings({ ...extSettings, autoDetect: next })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-4">
            <div>
              <div className="text-sm font-bold text-[#1A1A1A] dark:text-white">
                Confirm Before Autofilling
              </div>
              <div className="text-xs text-[#6B7280] dark:text-[#A4A0B2] mt-0.5">
                Show a preview count before populating fields from the floating assistant.
              </div>
            </div>
            <GlassToggle
              checked={extSettings.confirmBeforeFill}
              label="Confirm Before Autofilling"
              onChange={(next) =>
                updateExtSettings({ ...extSettings, confirmBeforeFill: next })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-4">
            <div>
              <div className="text-sm font-bold text-[#1A1A1A] dark:text-white">
                Autofill Personal Demographics (Opt-In)
              </div>
              <div className="text-xs text-[#6B7280] dark:text-[#A4A0B2] mt-0.5 max-w-xl">
                Allow autofilling Date of Birth, Gender, Nationality, Marital Status, and Valid Passport fields when configured in your profile. EEO and government IDs stay permanently blocked.
              </div>
            </div>
            <GlassToggle
              checked={Boolean(extSettings.allowPersonalDemographics)}
              label="Autofill Personal Demographics"
              onChange={(next) =>
                updateExtSettings({
                  ...extSettings,
                  allowPersonalDemographics: next,
                })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-4">
            <div>
              <div className="text-sm font-bold text-[#1A1A1A] dark:text-white">
                Manual Submission Confirmation
              </div>
              <div className="text-xs text-[#6B7280] dark:text-[#A4A0B2] mt-0.5">
                ApplyMate never submits forms automatically or assumes submission without your click.
              </div>
            </div>
            <Badge variant="success">Always Enforced</Badge>
          </div>
        </CardContent>
      </Card>

      {/* Supported Portals */}
      <Card>
        <CardHeader>
          <CardTitle>Supported Job Application Portals</CardTitle>
          <CardDescription>
            ATS systems where ApplyMate field mappings are calibrated.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {[
              { name: "Greenhouse", tone: "tag-card-green" },
              { name: "Lever", tone: "tag-card-blue" },
              { name: "Workday", tone: "tag-card-purple" },
              { name: "Ashby", tone: "tag-card-pink" },
              { name: "BambooHR", tone: "tag-card-yellow" },
              { name: "LinkedIn Easy Apply", tone: "tag-card-blue" },
            ].map((portal) => (
              <div
                key={portal.name}
                className={`${portal.tone} p-4 rounded-[20px] flex items-center justify-between text-xs`}
              >
                <span className="font-bold text-[#1A1A1A] dark:text-white">
                  {portal.name}
                </span>
                <Badge variant="success">Calibrated</Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Data Export & Reset */}
      <Card>
        <CardHeader>
          <CardTitle>Data Management &amp; Local Storage</CardTitle>
          <CardDescription>
            ApplyMate runs strictly client-side. Your data stays inside your browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {dataErrorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/25 text-xs font-medium text-rose-700 dark:text-rose-200">
              {dataErrorMessage}
            </div>
          )}
          {dataActionMessage && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 text-xs font-medium text-emerald-800 dark:text-emerald-200">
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
          <div className="flex flex-wrap items-center gap-2.5">
            <Button size="sm" variant="outline" onClick={handleExportProfile}>
              <Download className="w-3.5 h-3.5" />
              <span>Export Profile JSON</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => importInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Profile JSON</span>
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All Local Data</span>
            </Button>
          </div>

          {confirmClearOpen && (
            <div className="p-4 rounded-[22px] border border-rose-500/25 bg-rose-500/10 space-y-2.5">
              <p className="text-xs font-bold text-rose-800 dark:text-rose-200">
                Confirm permanent deletion of all local ApplyMate data?
              </p>
              <p className="text-xs text-rose-700 dark:text-rose-300">
                This removes your saved profile, stored PDF resumes (IndexedDB), interviews, contacts, and application tracker records.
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

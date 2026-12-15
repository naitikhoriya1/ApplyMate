/**
 * ApplyMate — Dashboard <-> Extension Shared Message Contracts
 *
 * Design choice: Rather than maintaining a diverging parallel enum, this file
 * re-exports the canonical WebExtension message contracts directly from
 * `extension/src/types.ts` (replacing the older unused stub types).
 */

export type {
  MessageType,
  Message,
  AnyMessage,
  JobPlatform,
  FormDetectionResult,
  AutofillExecutionResult,
  PageInfoPayload,
  ProfileSyncPushMessage,
  ProfileSyncResMessage,
  ProfileSyncResPayload,
  AutofillEventLog,
  EventLogMessage,
  GetEventLogMessage,
  GetEventLogResMessage,
  GetEventLogResPayload,
  ExtensionSettings,
  SettingsSyncPushMessage,
  SettingsSyncResMessage,
  SettingsSyncResPayload,
  GetSettingsMessage,
  GetSettingsResMessage,
  PongMessage,
} from "../../extension/src/types";

export interface ExtensionSyncStatus {
  connected: boolean;
  lastSyncedAt?: string;
  reason?: string;
}

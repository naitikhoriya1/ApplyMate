/**
 * WebExtensionStorageAdapter
 *
 * Implements StorageAdapter backed by browser.storage.local (Safari/Firefox)
 * or chrome.storage.local (Chromium fallback).
 *
 * This provides the authoritative storage engine for the ApplyMate
 * browser extension.
 */

import type { StorageAdapter, StorageType } from "@/types/storage";

interface WebExtensionStorageArea {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  get(
    keys: string | string[] | Record<string, unknown> | null,
    callback: (items: Record<string, unknown>) => void
  ): void;
  set(items: Record<string, unknown>): Promise<void>;
  set(items: Record<string, unknown>, callback?: () => void): void;
  remove(keys: string | string[]): Promise<void>;
  remove(keys: string | string[], callback?: () => void): void;
  clear(): Promise<void>;
  clear(callback?: () => void): void;
}

export class WebExtensionStorageAdapter implements StorageAdapter {
  readonly type: StorageType = "extension";

  private resolveStorageArea(): { area: WebExtensionStorageArea; promiseApi: boolean } | null {
    // Safari 15+ and Firefox expose Promise-based `browser.storage.local`
    if (typeof browser !== "undefined" && browser?.storage?.local) {
      return {
        area: browser.storage.local as unknown as WebExtensionStorageArea,
        promiseApi: true,
      };
    }
    if (typeof chrome !== "undefined" && chrome?.storage?.local) {
      return {
        area: chrome.storage.local as unknown as WebExtensionStorageArea,
        promiseApi: false,
      };
    }
    return null;
  }

  private callStorageArea<R>(
    promiseApi: boolean,
    invokePromise: () => Promise<R>,
    invokeCallback: (cb: (result: R) => void) => unknown
  ): Promise<R> {
    if (promiseApi) {
      return Promise.resolve(invokePromise());
    }

    return new Promise<R>((resolve, reject) => {
      let settled = false;
      const done = (val: R) => {
        if (settled) return;
        settled = true;
        const err = typeof chrome !== "undefined" ? chrome?.runtime?.lastError : undefined;
        if (err) reject(new Error(err.message));
        else resolve(val);
      };

      try {
        const res = invokeCallback(done);
        if (res && typeof (res as Promise<R>).then === "function") {
          (res as Promise<R>).then(
            (val) => {
              if (!settled) {
                settled = true;
                resolve(val);
              }
            },
            (err) => {
              if (!settled) {
                settled = true;
                reject(err);
              }
            }
          );
        }
      } catch (err) {
        if (!settled) {
          settled = true;
          reject(err);
        }
      }
    });
  }

  async get<T>(key: string): Promise<T | null> {
    const resolved = this.resolveStorageArea();
    if (!resolved) return null;

    try {
      const items = await this.callStorageArea<Record<string, unknown>>(
        resolved.promiseApi,
        () => resolved.area.get(key),
        (cb) => resolved.area.get(key, cb)
      );
      return (items?.[key] as T) ?? null;
    } catch (e) {
      console.warn("[ApplyMate WebExtensionStorageAdapter] get failed:", e);
      return null;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    const resolved = this.resolveStorageArea();
    if (!resolved) {
      throw new Error("WebExtension storage is not available in this environment.");
    }

    const payload = { [key]: value };
    await this.callStorageArea<void>(
      resolved.promiseApi,
      () => resolved.area.set(payload),
      (cb) => resolved.area.set(payload, () => cb())
    );
  }

  async remove(key: string): Promise<void> {
    const resolved = this.resolveStorageArea();
    if (!resolved) return;

    await this.callStorageArea<void>(
      resolved.promiseApi,
      () => resolved.area.remove(key),
      (cb) => resolved.area.remove(key, () => cb())
    );
  }

  async clear(): Promise<void> {
    const resolved = this.resolveStorageArea();
    if (!resolved) return;

    await this.callStorageArea<void>(
      resolved.promiseApi,
      () => resolved.area.clear(),
      (cb) => resolved.area.clear(() => cb())
    );
  }

  async getAll(): Promise<Record<string, unknown>> {
    const resolved = this.resolveStorageArea();
    if (!resolved) return {};

    try {
      const items = await this.callStorageArea<Record<string, unknown>>(
        resolved.promiseApi,
        () => resolved.area.get(null),
        (cb) => resolved.area.get(null, cb)
      );
      return items ?? {};
    } catch (e) {
      console.warn("[ApplyMate WebExtensionStorageAdapter] getAll failed:", e);
      return {};
    }
  }
}

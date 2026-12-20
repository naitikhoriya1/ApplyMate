/**
 * ApplyMate — IndexedDB Resume Storage Service
 *
 * Stores PDF resume files locally in IndexedDB (`applymate_resumes_db`).
 * Never uses localStorage for PDF storage and never performs network uploads.
 */

import type {
  StoredResumeMetadata,
  StoredResumeRecord,
  ResumeValidationResult,
} from "@/types/resume";

export const RESUME_DB_NAME = "applymate_resumes_db";
export const RESUME_DB_VERSION = 1;
export const RESUME_STORE_NAME = "resumes";
export const MAX_RESUME_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Validates that a selected file is a non-empty PDF within the size limit.
 */
export function validatePdfFile(file: {
  name: string;
  size: number;
  type?: string;
}): ResumeValidationResult {
  const lowerName = (file.name ?? "").toLowerCase().trim();
  const mime = (file.type ?? "").toLowerCase().trim();

  if (!lowerName.endsWith(".pdf") && mime !== "application/pdf") {
    return {
      valid: false,
      error: "Only PDF files (.pdf) are supported.",
    };
  }

  if (mime && mime !== "application/pdf") {
    return {
      valid: false,
      error: "Invalid file type. Please select a valid PDF document.",
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: "The selected PDF file is empty.",
    };
  }

  if (file.size > MAX_RESUME_SIZE_BYTES) {
    return {
      valid: false,
      error: "PDF file exceeds the 10 MB size limit.",
    };
  }

  return { valid: true };
}

/**
 * Checks whether the binary buffer begins with a `%PDF-` header within the
 * first 1024 bytes (per PDF specification allowance for leading bytes).
 */
export function hasPdfMagicBytes(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 1024));
  if (bytes.length < 5) return false;
  for (let i = 0; i <= bytes.length - 5; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Formats byte count into a human-readable file size string.
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

function generateResumeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `res-${crypto.randomUUID()}`;
  }
  return `res-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Wraps IndexedDB operations for storing, listing, replacing, and deleting PDF resumes.
 */
export class ResumeStorageService {
  private idbFactory: IDBFactory | null;

  constructor(idbFactory?: IDBFactory | null) {
    if (idbFactory !== undefined) {
      this.idbFactory = idbFactory;
    } else if (typeof indexedDB !== "undefined") {
      this.idbFactory = indexedDB;
    } else {
      this.idbFactory = null;
    }
  }

  private openDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (!this.idbFactory) {
        reject(new Error("IndexedDB is not available in this environment."));
        return;
      }

      const request = this.idbFactory.open(RESUME_DB_NAME, RESUME_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(RESUME_STORE_NAME)) {
          db.createObjectStore(RESUME_STORE_NAME, { keyPath: "id" });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("Failed to open IndexedDB."));
    });
  }

  private async runTx<T>(
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(RESUME_STORE_NAME, mode);
      const store = tx.objectStore(RESUME_STORE_NAME);
      const req = fn(store);

      const closeDb = () => {
        try {
          (db as { close?: () => void }).close?.();
        } catch {}
      };

      req.onsuccess = () => {
        const res = req.result;
        if (!("oncomplete" in tx) || tx.oncomplete === undefined) {
          closeDb();
          resolve(res);
          return;
        }
        tx.oncomplete = () => {
          closeDb();
          resolve(res);
        };
      };
      req.onerror = () => {
        closeDb();
        reject(req.error ?? new Error("IndexedDB request failed."));
      };
      if ("onabort" in tx) {
        tx.onabort = () => {
          closeDb();
          reject(tx.error ?? new Error("IndexedDB transaction aborted."));
        };
      }
    });
  }

  private async runMultiWriteTx<T>(
    fn: (store: IDBObjectStore) => Promise<T>
  ): Promise<T> {
    const db = await this.openDB();
    const closeDb = () => {
      try {
        (db as { close?: () => void }).close?.();
      } catch {}
    };

    try {
      const tx = db.transaction(RESUME_STORE_NAME, "readwrite");
      const store = tx.objectStore(RESUME_STORE_NAME);
      const result = await fn(store);
      if ("oncomplete" in tx && tx.oncomplete !== undefined) {
        await new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onabort = () =>
            reject(tx.error ?? new Error("IndexedDB transaction aborted."));
          tx.onerror = () =>
            reject(tx.error ?? new Error("IndexedDB transaction failed."));
        });
      }
      return result;
    } finally {
      closeDb();
    }
  }

  /**
   * Lists metadata for all stored resumes, sorted newest first.
   */
  async listResumes(): Promise<StoredResumeMetadata[]> {
    const records = await this.runTx<StoredResumeRecord[]>("readonly", (store) =>
      store.getAll()
    );
    return (records ?? [])
      .map((r) => ({
        id: r.id,
        fileName: r.fileName,
        fileSize: r.fileSize,
        mimeType: r.mimeType,
        uploadedAt: r.uploadedAt,
        updatedAt: r.updatedAt,
        isDefault: r.isDefault,
      }))
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  /**
   * Retrieves a full resume record (including binary PDF data) by ID.
   */
  async getResume(id: string): Promise<StoredResumeRecord | null> {
    const record = await this.runTx<StoredResumeRecord | undefined>(
      "readonly",
      (store) => store.get(id)
    );
    return record ?? null;
  }

  /**
   * Retrieves the active/default resume (or the most recently uploaded one).
   */
  async getActiveResume(): Promise<StoredResumeRecord | null> {
    const records = await this.runTx<StoredResumeRecord[]>("readonly", (store) =>
      store.getAll()
    );
    if (!records || records.length === 0) return null;
    return records.find((r) => r.isDefault) ?? records[0];
  }

  /**
   * Stores a new PDF resume in IndexedDB after validation.
   * Sets it as default if it is the first resume or `makeDefault` is true.
   */
  async saveResume(
    file: { name: string; size: number; type?: string; arrayBuffer: () => Promise<ArrayBuffer> },
    options: { makeDefault?: boolean } = {}
  ): Promise<StoredResumeMetadata> {
    const validation = validatePdfFile(file);
    if (!validation.valid) {
      throw new Error(validation.error ?? "Invalid PDF file.");
    }

    const buffer = await file.arrayBuffer();
    if (!hasPdfMagicBytes(buffer)) {
      throw new Error("Selected file does not contain a valid PDF header.");
    }

    const now = new Date().toISOString();
    const record: StoredResumeRecord = {
      id: generateResumeId(),
      fileName: file.name,
      fileSize: file.size,
      mimeType: "application/pdf",
      uploadedAt: now,
      updatedAt: now,
      isDefault: false,
      data: buffer,
    };

    await this.runMultiWriteTx(
      (store) =>
        new Promise<void>((resolve, reject) => {
          const getAllReq = store.getAll();
          getAllReq.onsuccess = () => {
            const existing = (getAllReq.result as StoredResumeRecord[]) ?? [];
            const shouldBeDefault = options.makeDefault ?? existing.length === 0;
            record.isDefault = shouldBeDefault;

            const writeReqs: IDBRequest<IDBValidKey>[] = [];
            if (shouldBeDefault) {
              for (const rec of existing) {
                if (rec.isDefault) {
                  writeReqs.push(store.put({ ...rec, isDefault: false }));
                }
              }
            }
            writeReqs.push(store.put(record));

            let remaining = writeReqs.length;
            let settled = false;
            for (const req of writeReqs) {
              req.onsuccess = () => {
                remaining -= 1;
                if (remaining === 0 && !settled) {
                  settled = true;
                  resolve();
                }
              };
              req.onerror = () => {
                if (!settled) {
                  settled = true;
                  reject(req.error ?? new Error("Failed to store resume."));
                }
              };
            }
          };
          getAllReq.onerror = () =>
            reject(getAllReq.error ?? new Error("Failed to read resumes."));
        })
    );

    return {
      id: record.id,
      fileName: record.fileName,
      fileSize: record.fileSize,
      mimeType: record.mimeType,
      uploadedAt: record.uploadedAt,
      updatedAt: record.updatedAt,
      isDefault: record.isDefault,
    };
  }

  /**
   * Replaces an existing stored resume's PDF file and metadata in IndexedDB.
   */
  async replaceResume(
    id: string,
    file: { name: string; size: number; type?: string; arrayBuffer: () => Promise<ArrayBuffer> }
  ): Promise<StoredResumeMetadata> {
    const validation = validatePdfFile(file);
    if (!validation.valid) {
      throw new Error(validation.error ?? "Invalid PDF file.");
    }

    const existing = await this.getResume(id);
    if (!existing) {
      throw new Error("Resume to replace was not found.");
    }

    const buffer = await file.arrayBuffer();
    if (!hasPdfMagicBytes(buffer)) {
      throw new Error("Selected file does not contain a valid PDF header.");
    }
    const now = new Date().toISOString();

    const updated: StoredResumeRecord = {
      ...existing,
      fileName: file.name,
      fileSize: file.size,
      mimeType: "application/pdf",
      uploadedAt: now,
      updatedAt: now,
      data: buffer,
    };

    await this.runTx("readwrite", (store) => store.put(updated));

    return {
      id: updated.id,
      fileName: updated.fileName,
      fileSize: updated.fileSize,
      mimeType: updated.mimeType,
      uploadedAt: updated.uploadedAt,
      updatedAt: updated.updatedAt,
      isDefault: updated.isDefault,
    };
  }

  /**
   * Marks a specific resume as the active default atomically in one transaction.
   */
  async setActiveResume(id: string): Promise<void> {
    const now = new Date().toISOString();
    await this.runMultiWriteTx(
      (store) =>
        new Promise<void>((resolve, reject) => {
          const getAllReq = store.getAll();
          getAllReq.onsuccess = () => {
            const records = (getAllReq.result as StoredResumeRecord[]) ?? [];
            const target = records.find((r) => r.id === id);
            if (!target) {
              reject(new Error("Selected resume not found."));
              return;
            }

            const writeReqs: IDBRequest<IDBValidKey>[] = [];
            for (const rec of records) {
              const nextDefault = rec.id === id;
              if (rec.isDefault !== nextDefault) {
                writeReqs.push(
                  store.put({ ...rec, isDefault: nextDefault, updatedAt: now })
                );
              }
            }
            if (writeReqs.length === 0) {
              resolve();
              return;
            }

            let remaining = writeReqs.length;
            let settled = false;
            for (const req of writeReqs) {
              req.onsuccess = () => {
                remaining -= 1;
                if (remaining === 0 && !settled) {
                  settled = true;
                  resolve();
                }
              };
              req.onerror = () => {
                if (!settled) {
                  settled = true;
                  reject(req.error ?? new Error("Failed to update active resume."));
                }
              };
            }
          };
          getAllReq.onerror = () =>
            reject(getAllReq.error ?? new Error("Failed to read resumes."));
        })
    );
  }

  /**
   * Deletes a resume from IndexedDB. If it was default and others remain,
   * promotes the newest remaining resume to default.
   */
  async deleteResume(id: string): Promise<void> {
    const target = await this.getResume(id);
    if (!target) return;

    await this.runTx("readwrite", (store) => store.delete(id));

    if (target.isDefault) {
      const remaining = await this.listResumes();
      if (remaining.length > 0) {
        await this.setActiveResume(remaining[0].id);
      }
    }
  }
}

export const resumeStorage = new ResumeStorageService();


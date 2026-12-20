/**
 * ApplyMate — Pure Framework-Agnostic API Security Primitives
 *
 * Reusable across Next.js routes and Node unit tests without `next/server` runtime deps.
 */

import { timingSafeEqual } from "node:crypto";
import { isTrustedOrigin } from "./cors.ts";

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export class InMemoryRateLimiter {
  private buckets = new Map<string, number[]>();
  private readonly maxKeys: number;

  constructor(maxKeys = 1_000) {
    this.maxKeys = maxKeys;
  }

  check(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitDecision {
    const cutoff = now - windowMs;
    const prev = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (prev.length >= limit) {
      this.buckets.set(key, prev);
      const oldest = prev[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }

    prev.push(now);
    // Refresh insertion order for simple LRU eviction when active keys exceed maxKeys.
    this.buckets.delete(key);
    this.buckets.set(key, prev);

    if (this.buckets.size > 500) {
      for (const [k, stamps] of this.buckets.entries()) {
        if (stamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(k);
        }
      }
    }

    while (this.buckets.size > this.maxKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) break;
      this.buckets.delete(oldestKey);
    }

    return { allowed: true, retryAfterSeconds: 0, remaining: Math.max(0, limit - prev.length) };
  }

  size(): number {
    return this.buckets.size;
  }

  clear(): void {
    this.buckets.clear();
  }
}

export const defaultApiRateLimiter = new InMemoryRateLimiter();

export function checkOptionalBearerAuth(
  req: Request,
  configuredToken: string | undefined = typeof process !== "undefined"
    ? process.env.APPLYMATE_API_TOKEN
    : undefined
): boolean {
  const expected = (configuredToken ?? "").trim();
  if (!expected) return true;

  const authHeader = req.headers.get("authorization") ?? "";
  const tokenHeader = req.headers.get("x-applymate-token") ?? "";
  const presented = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : tokenHeader.trim();

  if (!presented) return false;

  const expectedBuf = Buffer.from(expected, "utf8");
  const presentedBuf = Buffer.from(presented, "utf8");
  if (expectedBuf.length !== presentedBuf.length) return false;
  return timingSafeEqual(expectedBuf, presentedBuf);
}

export async function parseJsonWithSizeLimit(
  req: Request,
  maxBytes = 65_536
): Promise<{ ok: true; data: unknown } | { ok: false; status: 400 | 413; error: string }> {
  const declaredLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `Request body exceeds the ${Math.round(maxBytes / 1024)} KB limit.`,
    };
  }

  let rawText: string;
  try {
    if (req.body && typeof req.body.getReader === "function") {
      const reader = req.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          return {
            ok: false,
            status: 413,
            error: `Request body exceeds the ${Math.round(maxBytes / 1024)} KB limit.`,
          };
        }
        chunks.push(value);
      }

      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      rawText = new TextDecoder().decode(merged);
    } else {
      rawText = await req.text();
      if (new TextEncoder().encode(rawText).byteLength > maxBytes) {
        return {
          ok: false,
          status: 413,
          error: `Request body exceeds the ${Math.round(maxBytes / 1024)} KB limit.`,
        };
      }
    }
  } catch {
    return { ok: false, status: 400, error: "Could not read request body." };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON request body." };
  }
}

export function isRequestOriginAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin && !isTrustedOrigin(origin)) {
    return false;
  }
  const fetchSite = (req.headers.get("sec-fetch-site") ?? "").toLowerCase();
  if (fetchSite === "cross-site" && (!origin || !isTrustedOrigin(origin))) {
    return false;
  }
  return true;
}


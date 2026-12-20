/**
 * ApplyMate — Trusted-Origin CORS Helper
 *
 * Prevents arbitrary third-party websites from calling local ApplyMate API
 * endpoints. Reuses the centralized dashboard origin allowlist in
 * `src/lib/security/origins.ts` (keep synced with `extension/manifest.json`
 * -> `externally_connectable.matches`).
 */

import { getAllowedDashboardOrigins } from "./origins.ts";

function resolveConfiguredOrigins(): Set<string> {
  const envOrigin =
    (typeof process !== "undefined"
      ? process.env.APPLYMATE_PROD_ORIGIN ?? process.env.NEXT_PUBLIC_DASHBOARD_ORIGIN
      : undefined) ?? "";

  return new Set(getAllowedDashboardOrigins(envOrigin ? [envOrigin] : []));
}

function resolveTrustedExtensionIds(): Set<string> | null {
  const raw =
    (typeof process !== "undefined"
      ? process.env.APPLYMATE_TRUSTED_EXTENSION_IDS
      : undefined) ?? "";
  const ids = raw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return ids.length > 0 ? new Set(ids) : null;
}

export function isTrustedOrigin(origin: string | null): boolean {
  if (!origin) return true; // Same-origin or server-to-server request without Origin header
  if (resolveConfiguredOrigins().has(origin)) return true;

  const extMatch = origin.match(/^(?:safari-web-extension|chrome-extension|moz-extension):\/\/([^/]+)$/);
  if (!extMatch) return false;

  const allowlistedIds = resolveTrustedExtensionIds();
  if (!allowlistedIds) return true;
  return allowlistedIds.has(extMatch[1]);
}

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  if (!origin || !isTrustedOrigin(origin)) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-ApplyMate-Token",
    Vary: "Origin",
  };
}

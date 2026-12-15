/**
 * ApplyMate — Centralized Trusted Dashboard Origins
 *
 * Single source of truth for origins allowed to communicate with the
 * ApplyMate extension (`externally_connectable` + `onMessageExternal`)
 * and Dashboard API CORS (`src/lib/security/cors.ts`).
 *
 * Keep `extension/manifest.json` -> `externally_connectable.matches`
 * in sync with this list (enforced by `scripts/build-extension.mjs` and
 * verified in `tests/security.test.ts`).
 */

export const DEV_DASHBOARD_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
] as const;

/**
 * Default production Dashboard origin. Override at build/runtime with
 * APPLYMATE_PROD_ORIGIN / NEXT_PUBLIC_DASHBOARD_ORIGIN.
 */
export const DEFAULT_PROD_DASHBOARD_ORIGIN = "https://applymate.app";

export function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

export function getAllowedDashboardOrigins(extraOrigins: string[] = []): string[] {
  const combined = [
    ...DEV_DASHBOARD_ORIGINS,
    DEFAULT_PROD_DASHBOARD_ORIGIN,
    ...extraOrigins,
  ]
    .map(normalizeOrigin)
    .filter(Boolean);

  return Array.from(new Set(combined));
}

export function toMatchPatterns(origins: string[]): string[] {
  return origins.map((origin) => `${normalizeOrigin(origin)}/*`);
}


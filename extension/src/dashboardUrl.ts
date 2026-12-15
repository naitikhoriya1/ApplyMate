/**
 * ApplyMate — Parameterized Extension <-> Dashboard URL Helper
 *
 * Reads `__APPLYMATE_DASHBOARD_URL__` injected by `scripts/build-extension.mjs`
 * (from APPLYMATE_PROD_ORIGIN / NEXT_PUBLIC_DASHBOARD_ORIGIN) and falls back
 * to `http://localhost:3000` for local development.
 */

declare const __APPLYMATE_DASHBOARD_URL__: string | undefined;

export const DEFAULT_DASHBOARD_URL = "http://localhost:3000";

export function getDashboardBaseUrl(): string {
  const configured =
    typeof __APPLYMATE_DASHBOARD_URL__ !== "undefined"
      ? __APPLYMATE_DASHBOARD_URL__
      : "";
  const cleaned = configured.trim().replace(/\/+$/, "");
  return cleaned || DEFAULT_DASHBOARD_URL;
}

export function getDashboardPageUrl(routePath: string): string {
  const normalized = routePath.startsWith("/") ? routePath : `/${routePath}`;
  return `${getDashboardBaseUrl()}${normalized}`;
}

export function getDashboardApiUrl(apiPath: string): string {
  return getDashboardPageUrl(apiPath);
}

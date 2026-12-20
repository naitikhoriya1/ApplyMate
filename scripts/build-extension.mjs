/**
 * ApplyMate Extension — esbuild bundle script
 *
 * Bundles each extension entry point (content, background, popup) into
 * a self-contained IIFE JavaScript file inside extension/dist/.
 * Copies popup.html and icons into dist for clean distribution.
 *
 * Usage:
 *   node scripts/build-extension.mjs
 */

import * as esbuild from "esbuild";
import { cpSync, mkdirSync, existsSync, readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const extSrc = join(root, "extension", "src");
const extDist = join(root, "extension", "dist");
const extIcons = join(root, "extension", "icons");

// Ensure dist directory exists
mkdirSync(extDist, { recursive: true });

const rawExtraOrigin = (
  process.env.APPLYMATE_PROD_ORIGIN ??
  process.env.NEXT_PUBLIC_DASHBOARD_ORIGIN ??
  ""
).trim();

let extraOrigin = "";
if (rawExtraOrigin) {
  let parsed;
  try {
    parsed = new URL(rawExtraOrigin);
  } catch {
    throw new Error(
      `Invalid APPLYMATE_PROD_ORIGIN / NEXT_PUBLIC_DASHBOARD_ORIGIN: "${rawExtraOrigin}"`
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Dashboard origin must use http: or https: protocol, got "${parsed.protocol}"`
    );
  }
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error(
      `Dashboard origin must not include a path, query, or hash: "${rawExtraOrigin}"`
    );
  }
  extraOrigin = parsed.origin;
}

const dashboardUrl = extraOrigin || "http://localhost:3000";

/** Shared esbuild options for all extension scripts */
const sharedOpts = {
  bundle: true,
  format: /** @type {"iife"} */ ("iife"),
  target: "safari16",
  platform: "browser",
  logLevel: "info",
  external: [],
  define: {
    __APPLYMATE_DASHBOARD_URL__: JSON.stringify(dashboardUrl),
  },
};

console.log("⚙️  Building ApplyMate extension scripts…\n");

await Promise.all([
  esbuild.build({
    ...sharedOpts,
    entryPoints: [join(extSrc, "background.ts")],
    outfile: join(extDist, "background.js"),
  }),
  esbuild.build({
    ...sharedOpts,
    entryPoints: [join(extSrc, "content.ts")],
    outfile: join(extDist, "content.js"),
  }),
  esbuild.build({
    ...sharedOpts,
    entryPoints: [join(extSrc, "popup.ts")],
    outfile: join(extDist, "popup.js"),
  }),
  esbuild.build({
    ...sharedOpts,
    entryPoints: [join(extSrc, "dashboardBridge.ts")],
    outfile: join(extDist, "dashboardBridge.js"),
  }),
  esbuild.build({
    ...sharedOpts,
    entryPoints: [join(extSrc, "options.ts")],
    outfile: join(extDist, "options.js"),
  }),
]);

// Copy the popup & options HTML into dist so they are co-located with their JS bundles
const rawPopupHtml = readFileSync(
  join(root, "extension", "popup", "popup.html"),
  "utf8"
);
writeFileSync(
  join(extDist, "popup.html"),
  dashboardUrl !== "http://localhost:3000"
    ? rawPopupHtml.replaceAll("http://localhost:3000", dashboardUrl)
    : rawPopupHtml,
  "utf8"
);

const rawOptionsHtml = readFileSync(
  join(root, "extension", "options", "options.html"),
  "utf8"
);
writeFileSync(join(extDist, "options.html"), rawOptionsHtml, "utf8");

// Copy icons into dist as well
if (existsSync(extIcons)) {
  cpSync(extIcons, join(extDist, "icons"), { recursive: true });
}

// Emit a self-contained manifest.json inside dist/ (for Safari Load Unpacked Extension)
// Keep externally_connectable & dashboardBridge content script synced with src/lib/security/origins.ts (+ optional env override)
const rootManifest = JSON.parse(
  readFileSync(join(root, "extension", "manifest.json"), "utf8")
);
const baseMatches = rootManifest.externally_connectable?.matches ?? [];
const mergedMatches =
  extraOrigin && !baseMatches.includes(`${extraOrigin}/*`)
    ? [...baseMatches, `${extraOrigin}/*`]
    : baseMatches;

const distManifest = {
  ...rootManifest,
  externally_connectable: {
    matches: mergedMatches,
  },
  action: {
    ...rootManifest.action,
    default_popup: "popup.html",
  },
  ...(rootManifest.options_ui
    ? {
        options_ui: {
          ...rootManifest.options_ui,
          page: String(rootManifest.options_ui.page ?? "options.html").replace(/^dist\//, ""),
        },
      }
    : {}),
  background: {
    ...rootManifest.background,
    service_worker: "background.js",
  },
  content_scripts: (rootManifest.content_scripts ?? []).map((cs) => {
    const js = (cs.js ?? []).map((p) => p.replace(/^dist\//, ""));
    const isDashboardBridge = js.includes("dashboardBridge.js");
    return {
      ...cs,
      matches: isDashboardBridge ? mergedMatches : cs.matches,
      js,
    };
  }),
};
writeFileSync(
  join(extDist, "manifest.json"),
  JSON.stringify(distManifest, null, 2) + "\n",
  "utf8"
);

console.log("\n✅  Extension built → extension/dist/");
console.log("   manifest.json  background.js  content.js  dashboardBridge.js  popup.js  popup.html  options.js  options.html  icons/");

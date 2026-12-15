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

const extraOrigin = (
  process.env.APPLYMATE_PROD_ORIGIN ??
  process.env.NEXT_PUBLIC_DASHBOARD_ORIGIN ??
  ""
)
  .trim()
  .replace(/\/+$/, "");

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
]);

// Copy the popup HTML into dist so it's co-located with popup.js (and point fallback links to dashboardUrl)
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
console.log("   manifest.json  background.js  content.js  dashboardBridge.js  popup.js  popup.html  icons/");

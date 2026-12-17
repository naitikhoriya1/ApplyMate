---
name: applymate-safari-release
description: >-
  Use this skill when building, bundling, verifying, or packaging the ApplyMate
  Safari Web Extension and Next.js Dashboard for local testing or macOS Xcode builds.
---

# ApplyMate Extension Build & Safari Release

Follow this workflow whenever preparing an updated extension bundle (`extension/dist/`) or verifying production origin configuration.

## 1. Pre-Build Verification

```bash
npm run test
npm run typecheck
npm run build:ext:check
npm run lint
```

## 2. Build Extension & Dashboard

- **Development / Local (`http://localhost:3000`):**
  ```bash
  npm run build:extension
  ```
- **Full production build (Dashboard + Extension):**
  ```bash
  npm run build:all
  ```
- **Custom production Dashboard origin:**
  Set `APPLYMATE_PROD_ORIGIN` (or `NEXT_PUBLIC_DASHBOARD_ORIGIN`) before running `npm run build:extension` so `scripts/build-extension.mjs` injects `__APPLYMATE_DASHBOARD_URL__`, updates `extension/dist/popup.html`, and merges the origin into `extension/dist/manifest.json` (`externally_connectable.matches` and `dashboardBridge.js` `content_scripts`).

## 3. Verify Generated `extension/dist/` Output

Confirm all required bundle artifacts exist and are up to date:
- `extension/dist/manifest.json` (self-contained paths without `dist/` prefix)
- `extension/dist/background.js`
- `extension/dist/content.js`
- `extension/dist/dashboardBridge.js`
- `extension/dist/popup.js`
- `extension/dist/popup.html`
- `extension/dist/icons/` (`icon-16.png`, `icon-32.png`, `icon-48.png`, `icon-128.png`)

## 4. Reload / Package in macOS Safari

Follow [extension/SAFARI_INSTRUCTIONS.md](../../../extension/SAFARI_INSTRUCTIONS.md) for:
- Unpacked reload via **Safari → Develop → Load Unpacked Extension…** (`extension/dist/`)
- Full Xcode host app conversion (`xcrun safari-web-extension-converter extension/`) and `Cmd + R` rebuilds.

---
name: applymate-bugfix-triage
description: >-
  Use this skill when diagnosing or fixing bugs in ApplyMate across the Safari/Chrome
  extension, Dashboard-to-Extension sync bridge, autofill engine, local storage/IndexedDB,
  or Next.js API routes.
---

# ApplyMate Bugfix Triage

Use this structured triage map before editing code so fixes target the real root cause and include regression coverage.

## 1. Isolate the Failing Layer

| Symptom Area | Primary Files to Inspect | Common Root Causes |
|---|---|---|
| **Extension works in tests/src but not in Safari** | `extension/dist/`, `scripts/build-extension.mjs`, `extension/manifest.json` | Stale `extension/dist/` bundle not rebuilt after edits (`npm run build:extension`), or Safari extension not reloaded |
| **Dashboard ↔ Extension bridge offline / sync fails** | `src/lib/extension/syncClient.ts`, `extension/src/dashboardBridge.ts`, `extension/src/externalBridge.ts`, `src/lib/security/origins.ts` | Origin mismatch (`localhost` vs `127.0.0.1` vs `APPLYMATE_PROD_ORIGIN`), message type missing from `isAllowedBridgeForwardType()`, or `APPLYMATE_API_TOKEN` blocking `/api/extension/sync` |
| **Form field missed or misclassified** | `extension/autofill/siteAdapters.ts`, `extension/autofill/fieldClassifier.ts`, `extension/src/detector.ts` | Low confidence (`< 0.70`), `ambiguous` tie, missing `SiteAdapter` root selector, or caught by `shouldSkipElement()` |
| **Field filled visually but framework clears/ignores it** | `extension/autofill/autofillEngine.ts`, `extension/src/content.ts` | Controlled input not receiving `setNativeValue()` prototype setter or `dispatchInputEvents()` sequence (`focus`, `input`, `change`, `blur`), or duplicate-autofill lock (`resetAutofillState()`) |
| **Profile data missing or reset unexpectedly** | `src/lib/storage/ProfileStorageService.ts`, `src/lib/storage/sanitizer.ts`, `src/lib/storage/adapters/` | `sanitizeProfileData()` healing malformed fields/URLs, or browser tab `localStorage` vs extension `browser.storage.local` isolation |
| **Resume upload / IndexedDB errors** | `src/lib/storage/resumeStorage.ts`, `src/lib/resume/resumeParser.ts` | File > 10 MB, non-PDF MIME/extension, or compressed PDF stream unsupported by `DecompressionStream("deflate")` |
| **API route 401 / 403 / 413 / 429 / 503** | `src/lib/security/apiGuard.ts`, `src/lib/security/apiCore.ts`, `src/lib/security/cors.ts`, `src/app/api/**` | Untrusted `Origin` / `Sec-Fetch-Site`, `APPLYMATE_API_TOKEN` mismatch, body over `maxBodyBytes`, sliding-window rate limit, or unset `OPENAI_API_KEY` |

## 2. Reproduce & Write a Regression Test First

1. Run the relevant test file directly for fast feedback:
   ```bash
   node --experimental-strip-types --test tests/<relevant>.test.ts
   ```
2. Add a minimal failing test case in `tests/` reproducing the bug (using `MemoryStorageAdapter` or DOM mocks as in `tests/autofillIntegration.test.ts`, `tests/syncBridge.test.ts`, or `tests/storage.test.ts`).
3. Apply the minimal, scoped fix while preserving all safety guards (`shouldSkipElement`, `isFieldEmpty`, `MIN_AUTOFILL_CONFIDENCE`, origin allowlists).

## 3. Verify Full Suite & Bundle

```bash
npm run test
npm run typecheck
npm run build:ext:check
npm run lint
npm run build:extension   # Whenever extension/ or shared files changed
```

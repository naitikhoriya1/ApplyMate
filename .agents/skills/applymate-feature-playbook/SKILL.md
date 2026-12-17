---
name: applymate-feature-playbook
description: >-
  Use this skill when adding a new feature to ApplyMate (new CandidateProfile field,
  autofill field type, ATS site adapter, extension/bridge message, dashboard page,
  or API route) so all coupled layers stay synchronized without missing touchpoints.
---

# ApplyMate Feature Playbook

Follow the checklist matching the type of feature being added. Only touch the layers required for that feature.

## 1. Adding a Profile Field & Autofill Support

1. **Types & Defaults**
   - Add the field to `src/types/profile.ts` (`CandidateProfile`).
   - Add the clean default to `EMPTY_PROFILE` in `src/lib/profile/defaultProfile.ts`.
2. **Validation, Sanitization & Completion**
   - Add validation rules in `src/lib/validation/profileValidation.ts`.
   - Add healing/normalization logic in `src/lib/storage/sanitizer.ts` (`sanitizeProfileData`).
   - Update `computeProfileCompletion()` in `src/lib/profile/completion.ts` if the field counts toward completion %.
3. **Dashboard UI**
   - Add form controls in the matching component under `src/components/profile/` and `src/components/setup/InitialSetupWizard.tsx`.
   - Display the field in `src/components/profile/ProfilePreview.tsx`.
   - If the field belongs in AI/cover letter generation, update `src/lib/ai/answerGenerator.ts`, `src/lib/ai/localCoverLetter.ts`, and `src/lib/ai/coverLetterGenerator.ts`.
4. **Extension Detection & Autofill**
   - Add a `SemanticFieldType` entry in `extension/src/types.ts` if needed.
   - Add weighted rules in `extension/autofill/fieldClassifier.ts` (`DETECTION_RULES`) and any site-specific hints in `extension/autofill/siteAdapters.ts`.
   - Map the `SemanticFieldType` to a profile value in `resolveValueForField()` inside `extension/autofill/autofillEngine.ts`.

## 2. Adding a New ATS / Job Portal Adapter

1. Add the platform identifier to `JobPlatform` in `extension/src/types.ts`.
2. Add URL/hostname/DOM detection rules to `PLATFORM_PATTERNS` in `extension/src/detector.ts`.
3. Implement a `SiteAdapter` (`getFormRoot` and/or `classifyElementHint`) in `extension/autofill/siteAdapters.ts` and register it in `ADAPTER_MAP`.
4. Optionally add job-scraping selectors to `JOB_EXTRACTION_ADAPTERS` in `extension/analyzer/jobAnalyzer.ts`.
5. Add tests in `tests/detector.test.ts`, `tests/siteAdapters.test.ts`, and `tests/jobAnalyzer.test.ts`.

## 3. Adding an Extension or Bridge Message

1. Add the `MessageType` union member and message/payload interfaces in `extension/src/types.ts` (automatically re-exported via `src/types/extension.ts`).
2. Add the message type to `ROUTABLE_INTERNAL_TYPES` in `extension/src/background.ts` and handle it in `routeInternalMessage()` (`extension/src/backgroundRouter.ts`) + `makeRelayFallback()` if relayed to a tab.
3. Handle or emit the message in `extension/src/content.ts` and/or `extension/src/popup.ts`.
4. **Only if called from the Dashboard web app:**
   - Allowlist the type in `isAllowedBridgeForwardType()` and handle it in `handleExternalBridgeMessage()` in `extension/src/externalBridge.ts`.
   - Add a typed client method in `src/lib/extension/syncClient.ts`.
5. Add tests in `tests/backgroundRouter.test.ts` and `tests/syncBridge.test.ts`.

## 4. Adding a Dashboard Page or API Route

- **Dashboard Page (`src/app/<route>/page.tsx`):**
  - Register navigation in `src/components/layout/Sidebar.tsx`.
  - If introducing new `localStorage` keys or IndexedDB stores, include them in the full data wipe handler in `src/app/settings/page.tsx`.
- **API Route (`src/app/api/<route>/route.ts`):**
  - Export `OPTIONS(req)` calling `handleCorsPreflight(req)`.
  - Guard `POST`/`GET` handlers with `guardApiRequest()` (`src/lib/security/apiGuard.ts`), choosing an appropriate `rateLimitKey`, `maxRequestsPerMinute`, and `maxBodyBytes`.
  - Add tests in `tests/security.test.ts` or a dedicated `tests/*.test.ts` file.

## Verification

Run all checks after implementing the feature:

```bash
npm run test
npm run typecheck
npm run build:ext:check
npm run lint
npm run build:extension   # Required whenever extension/ or shared extension imports changed
```

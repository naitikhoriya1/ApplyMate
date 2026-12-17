# ApplyMate

A **local-first, privacy-focused** job application assistant built as two tightly integrated TypeScript runtimes:

1. **macOS Safari (and Chromium) Web Extension** (`extension/`) — Manifest V3 form detector, multi-site ATS autofill engine, zero-AI job description analyzer, Shadow DOM floating assistant, and toolbar popup.
2. **Next.js App Router Dashboard** (`src/`) — Local profile manager, IndexedDB PDF resume vault, 6-stage application tracker, settings & privacy controls, and optional server-only OpenAI helpers.

ApplyMate is engineered so you can inspect the entire architecture from this document and safely extend it with new profile fields, ATS site adapters, dashboard pages, extension messages, or AI endpoints.

---

## Table of Contents

- [1. Design Principles & Privacy Guarantees](#1-design-principles--privacy-guarantees)
- [2. System Architecture & Runtime Topology](#2-system-architecture--runtime-topology)
- [3. Project Directory & Module Map](#3-project-directory--module-map)
- [4. Canonical Data Models & Storage Layer](#4-canonical-data-models--storage-layer)
- [5. Safari Web Extension Deep Dive](#5-safari-web-extension-deep-dive)
- [6. Dashboard ↔ Extension Sync Bridge](#6-dashboard--extension-sync-bridge)
- [7. Next.js Dashboard, Parsers & Optional AI APIs](#7-nextjs-dashboard-parsers--optional-ai-apis)
- [8. Environment Variables, Build Pipeline & Scripts](#8-environment-variables-build-pipeline--scripts)
- [9. Testing Architecture](#9-testing-architecture)
- [10. Feature Modification Playbook](#10-feature-modification-playbook)

---

## 1. Design Principles & Privacy Guarantees

- **Local-First Persistence:** Candidate profiles, automation settings, and tracked applications live in `browser.storage.local` (extension) and `localStorage` (dashboard). PDF binaries are stored exclusively in browser IndexedDB (`applymate_resumes_db`)—never in `localStorage` and never uploaded by default.
- **No Auto-Submit or Silent File Uploads:** `autofillEngine.ts` never clicks submit buttons and never assigns `<input type="file">`. Application submission tracking (`submittedConfirmed`) is only marked when explicitly confirmed by the user.
- **Non-Destructive Autofill:** Only empty fields are filled (`isFieldEmpty`); user-entered values are preserved. Low-confidence (`< 0.70`) or ambiguous fields are flagged for manual review rather than guessed.
- **Strict Grounding (Zero Fabrication):** Both deterministic local generators and optional OpenAI prompts (`answerGenerator.ts`, `coverLetterGenerator.ts`, `parse-resume`) are strictly constrained to verified candidate data and treat scraped job descriptions as `<UNTRUSTED_JOB_CONTEXT>`.
- **Least-Privilege Extension Security:** `extension/manifest.json` requests only `storage` and `activeTab` with `script-src 'self'; object-src 'self'`. External messaging enforces origin allowlists (`src/lib/security/origins.ts`) and schema sanitization (`src/lib/storage/sanitizer.ts`).

---

## 2. System Architecture & Runtime Topology

ApplyMate operates across three isolated browser/server contexts that communicate strictly through typed contracts:

```mermaid
flowchart LR
  subgraph WebTab["Next.js Dashboard (http://localhost:3000)"]
    UI["App Router Pages (src/app/*)"]
    Services["Storage Services (Profile, App, Settings, Resume IDB)"]
    SyncClient["syncClient.ts"]
  end

  subgraph ExtRuntime["Safari / Chrome Web Extension (MV3)"]
    DashBridge["dashboardBridge.ts (window.postMessage)"]
    Content["content.ts (Shadow DOM + Form Scanner)"]
    BG["background.ts + backgroundRouter.ts"]
    ExtBridge["externalBridge.ts"]
    Popup["popup.ts + popup.html"]
    ExtStore["browser.storage.local"]
  end

  subgraph NextAPI["Next.js API Routes (src/app/api/*)"]
    Guard["apiGuard.ts + cors.ts + origins.ts"]
    SyncAPI["POST /api/extension/sync"]
    AI["/api/ai/answer, /cover-letter, /parse-resume"]
    OpenAI["OpenAI API (Optional)"]
  end

  UI --> Services
  Services --> SyncClient
  SyncClient -- "Safari: window.postMessage" --> DashBridge
  DashBridge -- "runtime.sendMessage" --> BG
  SyncClient -- "Chromium: externally_connectable" --> ExtBridge
  ExtBridge --> BG
  Popup <-- "Internal runtime messages" --> BG
  Content <-- "Internal runtime messages" --> BG
  BG --> ExtStore
  SyncClient -. "Optional audit POST" .-> Guard
  Popup -. "Optional AI / Cover Letter" .-> Guard
  Guard --> SyncAPI
  Guard --> AI
  AI -. "Only if OPENAI_API_KEY set" .-> OpenAI
```

### Runtime Boundaries

| Context | Entry Points | Storage Backend | Network Access |
|---|---|---|---|
| **Next.js Dashboard** | `src/app/**/page.tsx` | `localStorage` + IndexedDB (`applymate_resumes_db`) | Local API routes only |
| **Extension Background SW** | `extension/src/background.ts` | `browser.storage.local` / `chrome.storage.local` | None (receives pushes from Dashboard) |
| **Extension Content Script** | `extension/src/content.ts` | Session hide key in `sessionStorage`, reads profile via `background.ts` | None |
| **Extension Dashboard Bridge** | `extension/src/dashboardBridge.ts` | Stateless relay on allowlisted Dashboard origins only | None |
| **Extension Popup** | `extension/src/popup.ts` | `localStorage` (`applymate_last_job_analysis`), queries `background.ts` | Calls Dashboard `/api/ai/*` when server is running |
| **Next.js API Server** | `src/app/api/**/route.ts` | Stateless (in-memory rate limiter in `apiCore.ts`) | Optional outbound HTTPS to OpenAI |

---

## 3. Project Directory & Module Map

```text
applymate/
├── extension/
│   ├── manifest.json                   # Root MV3 manifest (references dist/ for Xcode converter)
│   ├── tsconfig.json                   # Strict TS config for extension/ (maps @/* -> src/*)
│   ├── SAFARI_INSTRUCTIONS.md          # Xcode wrapper, code-signing, and Safari setup guide
│   ├── analyzer/
│   │   └── jobAnalyzer.ts              # Deterministic, zero-AI job metadata & skills extractor
│   ├── autofill/
│   │   ├── fieldClassifier.ts          # 8-signal weighted field classifier + MutationObserver
│   │   ├── siteAdapters.ts             # Platform-specific hints & form roots (8 adapters)
│   │   └── autofillEngine.ts           # Value resolution, React setter, undo stack, highlights
│   ├── icons/                          # 16, 32, 48, 128 px PNG extension icons
│   ├── popup/
│   │   └── popup.html                  # Toolbar popup UI (autofill review, job analyzer, AI/cover letter)
│   ├── src/
│   │   ├── types.ts                    # Canonical extension MessageType, SemanticFieldType, JobPlatform
│   │   ├── background.ts               # MV3 service worker wiring browser APIs to routers
│   │   ├── backgroundRouter.ts         # Pure testable router for internal extension messages
│   │   ├── externalBridge.ts           # Origin-verified external sync handler + EventLogQueue
│   │   ├── dashboardBridge.ts          # Content-script window.postMessage relay (Safari support)
│   │   ├── dashboardUrl.ts             # Parameterized Dashboard base/page/API URL builder
│   │   ├── detector.ts                 # ATS platform detector + form/field presence scanner
│   │   ├── content.ts                  # Shadow DOM floating UI, SPA observer, command executor
│   │   ├── popup.ts                    # Popup controller (profile, autofill, job analysis, AI/cover letter)
│   │   └── global.d.ts                 # Global `browser` WebExtension namespace declaration
│   └── dist/                           # Generated self-contained extension bundle (build:extension)
├── scripts/
│   └── build-extension.mjs             # esbuild IIFE bundler + dist/manifest.json generator
├── src/
│   ├── app/
│   │   ├── layout.tsx                  # Root layout wrapping children in <AppShell>
│   │   ├── globals.css                 # Tailwind v4 global theme & dark mode styles
│   │   ├── page.tsx                    # / — Dashboard overview, completion, stats, recent events
│   │   ├── setup/page.tsx              # /setup — First-time onboarding (?mode=manual|resume)
│   │   ├── profile/page.tsx            # /profile — Two-column profile editor & live preview
│   │   ├── resume/page.tsx             # /resume — IndexedDB PDF upload, replace, download, delete
│   │   ├── applications/page.tsx       # /applications — 6-status tracker, search/filter, extension logs
│   │   ├── settings/page.tsx           # /settings — Automation toggles, sync bridge, JSON export/import, wipe
│   │   └── api/
│   │       ├── extension/sync/route.ts # POST /api/extension/sync — Profile & event log validation/audit
│   │       └── ai/
│   │           ├── answer/route.ts     # GET/POST /api/ai/answer — Grounded OpenAI question answering
│   │           ├── cover-letter/route.ts # POST /api/ai/cover-letter — AI or local cover letter/email
│   │           └── parse-resume/route.ts # POST /api/ai/parse-resume — Deterministic + optional AI resume parse
│   ├── components/
│   │   ├── layout/                     # AppShell.tsx, Sidebar.tsx (theme toggle + live bridge status)
│   │   ├── setup/                      # InitialSetupWizard.tsx (manual wizard & PDF resume importer)
│   │   ├── profile/                    # PersonalInfoForm, ExperienceManager, EducationManager, SkillsManager, ApplicationPreferencesForm, ProfilePreview
│   │   ├── resume/                     # ResumeUploadZone, ActiveResumeCard, ResumeList, ResumeConfirmationModal
│   │   ├── applications/               # ApplicationFormModal.tsx
│   │   └── ui/                         # Badge, Button, CalendarDateInput, Card, FormField, Icons, Input, ProgressBar, SectionHeader, Textarea, Toast
│   ├── lib/
│   │   ├── ai/                         # answerGenerator.ts, coverLetterGenerator.ts, localCoverLetter.ts, openaiClient.ts
│   │   ├── extension/                  # syncClient.ts (dual-transport Dashboard <-> Extension client)
│   │   ├── profile/                    # defaultProfile.ts (EMPTY_PROFILE), completion.ts
│   │   ├── resume/                     # resumeParser.ts (native PDF DecompressionStream + regex parser)
│   │   ├── security/                   # origins.ts, cors.ts, apiCore.ts, apiGuard.ts
│   │   ├── storage/
│   │   │   ├── adapters/               # StorageAdapter implementations (WebExtension, LocalStorage, Memory)
│   │   │   ├── ProfileStorageService.ts # Core profile CRUD, validation, healing, subscriptions
│   │   │   ├── profileStorage.ts       # React useSyncExternalStore hooks + non-blocking ext sync
│   │   │   ├── applicationStorage.ts   # TrackedJobApplication CRUD, stats, filter, activity log
│   │   │   ├── resumeStorage.ts        # IndexedDB CRUD for PDF resumes (<= 10 MB)
│   │   │   ├── settingsStorage.ts      # ExtensionSettings persistence + React hook
│   │   │   └── sanitizer.ts            # Schema healing & unsafe URL protocol stripping
│   │   └── validation/
│   │       └── profileValidation.ts    # Field-level validation for Personal, Social, Exp, Edu, Preferences
│   ├── types/                          # profile.ts, application.ts, resume.ts, storage.ts, extension.ts, index.ts
│   └── utils/                          # index.ts (cn, validateEmail, truncate, formatMonthYear, toSafeHttpUrl), download.ts
└── tests/                              # Node native test runner suite (18 test files, 122 tests)
```

---

## 4. Canonical Data Models & Storage Layer

### Canonical Types

- **`CandidateProfile`** (`src/types/profile.ts`) — Single source of truth shared between Dashboard and Extension:
  - `personal`: `firstName`, `lastName`, `professionalTitle`, `email`, `phone`, `location`, `bio`
  - `social`: `linkedin`, `github`, `portfolio`
  - `experience[]`: `id`, `company`, `role`, `startDate`, `endDate`, `current`, `description`, `skills[]`
  - `education[]`: `id`, `institution`, `degree`, `fieldOfStudy`, `startDate`, `endDate`, `current`, `grade?`
  - `skills[]`: `string[]`
  - `preferences`: `workAuthorization`, `requiresSponsorship`, `noticePeriod`, `desiredSalary`, `currency`, `openToRemote`, `preferredLocations[]`, `jobTitles[]`, `willingToRelocate`
  - `updatedAt`: ISO timestamp
- **`TrackedJobApplication`** (`src/types/application.ts`) — Supports 6 statuses (`Interested`, `Preparing`, `Applied`, `Interview`, `Rejected`, `Offer`), `submittedConfirmed` boolean + `submittedConfirmedAt`, and companion `ApplicationActivityItem` entries (capped at 50).
- **`StoredResumeRecord`** (`src/types/resume.ts`) — Metadata (`id`, `fileName`, `fileSize`, `mimeType: "application/pdf"`, `uploadedAt`, `updatedAt`, `isDefault`) plus raw `data: ArrayBuffer`.
- **`ExtensionSettings`** (`extension/src/types.ts`) — `showFloatingButton`, `autoDetect`, `confirmBeforeFill`, `updatedAt?`.
- **`AutofillEventLog`** (`extension/src/types.ts`) — Queued activity (`autofill` | `undo` | `manual_fill`) with `tabHost`, `tabUrl?`, `fieldsFilledCount`, `detectedFieldsCount`, `success`, `message`.

### `StorageAdapter` Resolution Priority

`createStorageAdapter()` in `src/lib/storage/adapters/index.ts` selects the persistence backend automatically:
1. **`WebExtensionStorageAdapter`** — Used when `browser.storage.local` or `chrome.storage.local` is available (handles both Promise-based Safari/Firefox and callback-based Chrome `runtime.lastError`).
2. **`LocalStorageAdapter`** — Used in standard browser tabs (`window.localStorage`).
3. **`MemoryStorageAdapter`** — Used during SSR and headless Node unit tests.

### Validation & Self-Healing Sanitizer

- `validateCandidateProfile()` (`src/lib/validation/profileValidation.ts`) validates personal info, URLs, dates, and preferences, returning structured `ValidationResult` errors.
- `sanitizeProfileData()` (`src/lib/storage/sanitizer.ts`) repairs malformed or missing keys against `EMPTY_PROFILE` (`src/lib/profile/defaultProfile.ts`), strips unsafe URL protocols (allowing only `http:` / `https:`), and reports `healed: boolean` + `issues: string[]`.
- `ProfileStorageService.getProfile()` automatically heals and re-persists corrupted storage snapshots when detected.

### Complete Storage Key Inventory

| Key / DB | Storage Medium | Owner Module | Purpose |
|---|---|---|---|
| `applymate_profile` | `localStorage` & `browser.storage.local` | `ProfileStorageService.ts`, `externalBridge.ts`, `autofillEngine.ts` | Serialized `CandidateProfile` |
| `applymate_setup_completed` | `localStorage` & `browser.storage.local` | `ProfileStorageService.ts`, `externalBridge.ts` | Boolean flag hiding first-run banner |
| `applymate_applications` | `StorageAdapter` (`localStorage`) | `applicationStorage.ts` | Array of `TrackedJobApplication` |
| `applymate_application_activity` | `StorageAdapter` (`localStorage`) | `applicationStorage.ts` | Recent tracker activity (max 50 items) |
| `applymate_settings` | `localStorage` & `browser.storage.local` | `settingsStorage.ts`, `externalBridge.ts` | `ExtensionSettings` automation toggles |
| `applymate_event_logs` | `browser.storage.local` | `externalBridge.ts`, `background.ts` | Queued `AutofillEventLog[]` (max 50) awaiting Dashboard pull |
| `applymate_extension_event_logs` | `localStorage` | `syncClient.ts` | Pulled extension autofill events shown on Dashboard & Applications |
| `applymate_extension_id` | `localStorage` | `syncClient.ts` | Optional manual Chromium Extension ID override |
| `applymate_theme` | `localStorage` | `Sidebar.tsx`, `settings/page.tsx` | `"dark"` / `"light"` theme preference |
| `applymate_last_job_analysis` | `localStorage` | `popup.ts`, `settings/page.tsx` | Cached `JobAnalysisResult` in popup |
| `applymate_btn_hidden` | `sessionStorage` | `content.ts` | Per-tab floating assistant minimize state |
| `applymate_resumes_db` (store: `resumes`) | IndexedDB (v1) | `resumeStorage.ts` | PDF binary `ArrayBuffer` records (max 10 MB each) |

---

## 5. Safari Web Extension Deep Dive

### 5.1 Platform & Form Presence Detection (`extension/src/detector.ts`)

`detectJobPlatform()` identifies 9 `JobPlatform` states:
- **Named ATS / Job Portals:** `Greenhouse`, `Lever`, `Workday`, `Ashby`, `LinkedIn`, `Indeed`, `Naukri`, `SmartRecruiters`
- **Generic Career Sites:** `Generic Application` (matches domains such as `creditsamadhaan.com`, `internshala.com`, `unstop.com`, `cutshort.io`, `hirist.tech`, `foundit.in`, `apna.co`, `wellfound.com`/`angellist.com`, forms targeting `/apply`, `/careers`, `/jobs`, or career URL/title keywords)
- **Fallback:** `None`

`detectApplicationForm()` scans visible candidate controls (`<input>`, `<textarea>`, `<select>`), checks `<input type="file">` for resume upload presence, and calculates `confidence` (`"high" | "medium" | "low" | "none"`).

### 5.2 8-Signal Field Classifier (`extension/autofill/fieldClassifier.ts`)

`classifyFormField(el)` classifies controls into 26 `SemanticFieldType` targets across 6 categories:
- **Personal:** `fullName`, `firstName`, `lastName`, `email`, `phone`
- **Location:** `city`, `state`, `country`, `postalCode`, `location`
- **Professional:** `currentTitle`, `currentCompany`, `previousCompany`, `experience`
- **Links:** `resumeLink`, `linkedin`, `github`, `portfolio`
- **Narrative:** `bio`, `skills`
- **Education & Admin:** `educationDegree`, `educationSchool`, `educationGradYear`, `workAuth`, `noticePeriod`, `expectedSalary`

**Classification pipeline:**
1. **`extractFieldMetadata()`** normalizes camelCase/underscores/hyphens across 8 signals: `inputType`, `autocompleteToken`, `labelText` (`aria-labelledby` → `aria-label` → `<label for>` → wrapping `<label>` → sibling), `placeholderText`, `nameAttr`, `idAttr`, `contextText` (parent form/fieldset/legend), and `combined`.
2. **`shouldSkipElement()`** strictly rejects:
   - Unsupported types (`password`, `hidden`, `file`, `submit`, `button`, `reset`, `image`, `checkbox`, `radio`, `range`, `color`, `date`, etc.)
   - Sensitive demographic / EEO fields (gender, race, ethnicity, veteran, disability, etc.)
   - Non-candidate person fields (recruiter, manager, emergency contact, reference)
   - CAPTCHA / anti-bot / honeypot fields
3. **`scoreRule()` & Confidence Thresholds:**
   - `>= 0.90` — High confidence (autofilled automatically)
   - `0.70–0.89` — Medium confidence (autofilled, undoable)
   - `0.50–0.69` — Low confidence (flagged `ambiguous` / `manual_attention`; never auto-filled)
   - `< 0.50` — Ignored
4. **`observeDynamicForms()`** attaches a `MutationObserver` for multi-step wizards and SPA re-renders.

### 5.3 Multi-Site Adapters (`extension/autofill/siteAdapters.ts`)

`classifyFieldForPlatform(el, platform)` checks resilient attribute-based site hints and modal root scoping before falling back to `classifyFormField()`:

| Adapter | Multi-Step | Scoping (`getFormRoot`) | Specialized Signals |
|---|---|---|---|
| **LinkedIn** | Yes | `.jobs-easy-apply-modal`, `[data-test-modal-id='easy-apply-modal']`, `[role='dialog']` | `phonenumber`, `email`, `city`/`location-geo` |
| **Naukri** | Yes | `document` | `totalexp`, `noticeperiod`, `expectedctc`, `currentlocation`, `keyskills` |
| **Indeed** | Yes | `#ia-container`, `[data-testid='ia-form']`, `main` | `data-testid` / `applicant.*` fields |
| **Greenhouse** | No | `#application_form`, `[data-qa='greenhouse-form']` | `first_name`, `last_name`, `email`, `phone`, `job_application_location` |
| **Lever** | No | `.application-form`, `form[action*='lever.co']` | `name`, `email`, `phone`, `org`, `location`, `urls[linkedin/github/portfolio]`, `comments` |
| **Workday** | Yes | `document` | `data-automation-id` tokens (`firstname`, `addressSection_city`, `postalCode`, `school`, `degree`, etc.) |
| **SmartRecruiters** | Yes | `document` | `data-test` / `name` tokens |
| **Generic Application** | No | `document` | Uses `classifyFormField()` directly |

*(Note: `Ashby` is detected in `detector.ts` and falls through `ADAPTER_MAP` to `genericAdapter`.)*

### 5.4 Autofill Execution, Undo & Highlights (`extension/autofill/autofillEngine.ts`)

- **Framework-Safe Value Injection:** `setNativeValue()` invokes the `HTMLInputElement`/`HTMLTextAreaElement` prototype `value` descriptor setter, followed by `dispatchInputEvents()` (`focus`, `input`, `change`, `blur`), ensuring React 18/19, Vue, Angular, and Formik controlled inputs recognize changes.
- **Smart `<select>` Matching:** `selectBestOption()` tries exact text/value match → `"Fresher"` / `0-1` normalization → numeric year range matching (`2-4` years) → substring match (skipping disabled/placeholder options).
- **Safety & Preferences Guard:** `MIN_AUTOFILL_CONFIDENCE = 0.70`. Never populates `noticePeriod` or `expectedSalary` with fallback placeholders unless explicitly configured on the user profile (or `allowDefaultPreferences: true`). Location fields (`city`, `state`, `country`, `postalCode`) are parsed from `personal.location` rather than hardcoded.
- **Duplicate Guard, Undo & Review UI:** Tracks `lastAutofilledRoot` (`resetAutofillState()`), maintains an `undoStack` (`undoLastAutofill()`), supports per-field manual override (`fillSingleField()`), and highlights elements visually: **green** (filled), **slate/neutral** (skipped), **red** (failed).

### 5.5 Zero-AI Job Analyzer (`extension/analyzer/jobAnalyzer.ts`)

`analyzeJobPage()` extracts structured `JobAnalysisResult` (`companyName`, `jobTitle`, `jobDescription`, `requiredSkills`, `preferredSkills`, `experienceRequired`, `location`, `employmentType`) purely in the browser via:
1. Per-site CSS extraction configs (`JOB_EXTRACTION_ADAPTERS` for LinkedIn, Naukri, Indeed, Greenhouse, Lever, Workday, SmartRecruiters)
2. JSON-LD `JobPosting` schema parsing & generic semantic fallbacks
3. `NOISE_SELECTOR` stripping (`nav`, `header`, `footer`, `aside`, `.similar-jobs`, `.cookie-banner`, etc.)
4. `analyzeSelectedText()` fallback when the user highlights job text manually

### 5.6 Content Script & Popup (`extension/src/content.ts`, `extension/src/popup.ts`)

- **`content.ts`**: Injects an idempotent `#applymate-extension-root` with an isolated **Shadow DOM** floating trigger button & status card, respects `ExtensionSettings` (`showFloatingButton`, `autoDetect`, `confirmBeforeFill`), watches SPA DOM/history changes, and executes `TRIGGER_AUTOFILL`, `UNDO_AUTOFILL`, `FILL_SINGLE_FIELD`, `RERUN_DETECTION`, `ANALYZE_JOB`, and `INSERT_ANSWER`.
- **`popup.ts` / `popup.html`**: Displays background health (`PING`/`PONG`), profile summary & completion %, one-click **Autofill Page**, **Review Panel** (Detected/Filled/Skipped/Failed/Manual Attention counts + per-field manual fill + Undo + Rerun), **Job Description Analyzer** (editable extracted fields + local `applymate_last_job_analysis` cache), **AI Answer Generator** (calls `POST /api/ai/answer` + inserts into active page textarea), and **Cover Letter / Application Email Generator** (works offline via `generateLocalCoverLetter()` or upgrades via `POST /api/ai/cover-letter`).

---

## 6. Dashboard ↔ Extension Sync Bridge

Because Safari Web Extensions do not support Chromium's `chrome.runtime.sendMessage(extensionId, ...)` (`externally_connectable`) from web pages, ApplyMate implements a **dual-transport bridge**:

```mermaid
sequenceDiagram
  participant Dash as Dashboard (syncClient.ts)
  participant Win as dashboardBridge.ts (Content Script)
  participant BG as background.ts / backgroundRouter.ts
  participant Ext as externalBridge.ts
  participant Store as browser.storage.local

  alt Safari / Automatic Bridge (Primary)
    Dash->>Win: window.postMessage({ channel: "APPLYMATE_DASHBOARD_BRIDGE", direction: "to_extension", requestId, payload }, origin)
    Win->>Win: Verify event.source === window & origin in allowlist & type in allowlist
    Win->>BG: runtime.sendMessage(payload)
    BG->>Ext: handleExternalBridgeMessage(msg, sender, storage)
    Ext->>Store: Validate/sanitize & write applymate_profile / applymate_settings
    BG-->>Win: Response message
    Win-->>Dash: window.postMessage({ direction: "to_dashboard", requestId, response }, origin)
  else Chromium Fallback (Explicit Extension ID)
    Dash->>BG: runtime.sendMessage(extensionId, payload)
    BG->>Ext: onMessageExternal -> handleExternalBridgeMessage()
    Ext->>Store: Persist & ack
  end
```

### Security & Validation Across the Bridge

- **Origin Allowlist (`src/lib/security/origins.ts`):** Defaults to `http://localhost:3000`, `http://127.0.0.1:3000`, and `https://applymate.app` (plus `APPLYMATE_PROD_ORIGIN` / `NEXT_PUBLIC_DASHBOARD_ORIGIN`). Kept synchronized with `extension/manifest.json` (`externally_connectable.matches` and `dashboardBridge.js` `content_scripts[1].matches`) via `scripts/build-extension.mjs`.
- **External Message Allowlist (`isAllowedBridgeForwardType`):** Only `PROFILE_SYNC_PUSH`, `SETTINGS_SYNC_PUSH`, `GET_EVENT_LOG`, and `PING` can cross the web-to-extension boundary. Internal-only commands like `TRIGGER_AUTOFILL` or `GET_PROFILE` are rejected if sent from an external page.
- **Dashboard Audit Route (`POST /api/extension/sync`):** `syncClient.ts` optionally sends sanitized sync/event payloads to `/api/extension/sync` for server-side schema verification and audit logging.

### Internal & Bridge `MessageType` Reference (`extension/src/types.ts`)

| Message Type | Direction | Purpose |
|---|---|---|
| `PING` / `PONG` | Popup or Dashboard → Background | Health check & extension version (`1.0.0`) |
| `PAGE_INFO` | Content → Background | Caches active tab `PageInfoPayload` in `tabPageInfo` Map |
| `PAGE_INFO_REQ` / `PAGE_INFO_RES` | Popup → Background | Fetches cached tab info (or queries active tab) |
| `GET_PROFILE` / `GET_PROFILE_RES` | Content/Popup → Background | Reads & sanitizes `applymate_profile` from `browser.storage.local` |
| `GET_SETTINGS` / `GET_SETTINGS_RES` | Content/Popup → Background | Reads normalized `ExtensionSettings` |
| `TRIGGER_AUTOFILL` / `AUTOFILL_RES` | Popup → Background → Content | Runs `executeAutofill()` in active tab & pushes `EVENT_LOG` |
| `UNDO_AUTOFILL` / `UNDO_AUTOFILL_RES` | Popup → Background → Content | Runs `undoLastAutofill()` & pushes `EVENT_LOG` |
| `FILL_SINGLE_FIELD` / `FILL_SINGLE_FIELD_RES` | Popup → Background → Content | Fills one field by `fieldId` & pushes `EVENT_LOG` |
| `RERUN_DETECTION` | Popup → Background → Content | Resets autofill lock & re-scans DOM |
| `ANALYZE_JOB` / `ANALYZE_JOB_RES` | Popup → Background → Content | Runs `analyzeJobPage()` or `analyzeSelectedText()` |
| `INSERT_ANSWER` / `INSERT_ANSWER_RES` | Popup → Background → Content | Inserts generated answer/cover letter into active textarea |
| `PROFILE_SYNC_PUSH` / `PROFILE_SYNC_RES` | Dashboard → Background | Validates, sanitizes & persists `CandidateProfile` + setup flag |
| `SETTINGS_SYNC_PUSH` / `SETTINGS_SYNC_RES` | Dashboard → Background | Normalizes & persists `ExtensionSettings` |
| `EVENT_LOG` | Content → Background | Enqueues `AutofillEventLog` into `EventLogQueue` (persisted) |
| `GET_EVENT_LOG` / `GET_EVENT_LOG_RES` | Dashboard/Popup → Background | Drains/reads queued `AutofillEventLog[]` |

---

## 7. Next.js Dashboard, Parsers & Optional AI APIs

### Dashboard Pages (`src/app/`)

| Route | File | Capabilities |
|---|---|---|
| `/` | `src/app/page.tsx` | Profile completion progress (`computeProfileCompletion`), active resume summary, application status stats, recent activity, extension autofill event logs, and first-run setup banner |
| `/setup` | `src/app/setup/page.tsx` | Wraps `InitialSetupWizard.tsx` (`?mode=manual` or `?mode=resume`) for manual onboarding or local PDF resume import |
| `/profile` | `src/app/profile/page.tsx` | Two-column live editor (`PersonalInfoForm`, `ExperienceManager`, `EducationManager`, `SkillsManager`, `ApplicationPreferencesForm`) + `ProfilePreview` + reset confirmation |
| `/resume` | `src/app/resume/page.tsx` | IndexedDB PDF upload, `.pdf` / `<= 10 MB` validation, set default, replace, download, and delete confirmation modals |
| `/applications` | `src/app/applications/page.tsx` | Search & status filter across 6 statuses, `ApplicationFormModal`, explicit submission confirmation, stats cards, activity feed, and extension autofill logs |
| `/settings` | `src/app/settings/page.tsx` | Automation toggles (`showFloatingButton`, `autoDetect`, `confirmBeforeFill`), Extension ID override & bridge sync status, JSON profile export/import, and confirmation-gated **Delete All Local Data** |

### Deterministic PDF Resume Parser (`src/lib/resume/resumeParser.ts`)

`extractTextFromPdfBuffer()` parses PDF content streams locally using native `DecompressionStream("deflate")` (no external PDF library), and `parseResumeTextToProfile()` extracts emails, phone numbers, LinkedIn/GitHub/portfolio URLs, sections (`Experience`, `Education`, `Skills`), and `KNOWN_SKILLS` without network calls. `/api/ai/parse-resume` uses this deterministic output as its baseline and optionally enriches fields with OpenAI when `OPENAI_API_KEY` is configured.

### API Routes & Security Guard (`src/app/api/` & `src/lib/security/`)

All API routes run through `guardApiRequest()` (`src/lib/security/apiGuard.ts`), which composes `apiCore.ts` and `cors.ts`:
1. **Trusted Origin & `Sec-Fetch-Site` check** (`isRequestOriginAllowed` + `getCorsHeaders` allowing configured Dashboard origins and `safari-web-extension://`, `chrome-extension://`, `moz-extension://` origins).
2. **Optional Bearer Auth** (`checkOptionalBearerAuth` against `APPLYMATE_API_TOKEN` using `timingSafeEqual`).
3. **In-Memory Sliding-Window Rate Limiter** (`InMemoryRateLimiter`).
4. **JSON Body Size Limit** (`parseJsonWithSizeLimit` — 64 KB default, 128 KB for `/api/ai/parse-resume`).

| Endpoint | Methods | Rate Limit | Behavior |
|---|---|---|---|
| `/api/extension/sync` | `POST`, `OPTIONS` | 60 req/min | Validates/sanitizes `CandidateProfile` or `AutofillEventLog` payloads and returns audited result |
| `/api/ai/answer` | `GET`, `POST`, `OPTIONS` | 20 req/min | `GET` reports `{ aiEnabled }`; `POST` validates question (3–500 chars) + profile and calls OpenAI (`OPENAI_API_KEY` required, 503 if unset) |
| `/api/ai/cover-letter` | `POST`, `OPTIONS` | 20 req/min | Generates cover letter or application email (`cover_letter` \| `application_email`) via OpenAI if configured, or seamlessly falls back to `generateLocalCoverLetter()` |
| `/api/ai/parse-resume` | `POST`, `OPTIONS` | 15 req/min | Runs deterministic `parseResumeTextToProfile()` (up to 30,000 chars) and optionally refines via OpenAI JSON mode |

---

## 8. Environment Variables, Build Pipeline & Scripts

### Environment Variables (`.env.local`)

| Variable | Scope | Default | Description |
|---|---|---|---|
| `OPENAI_API_KEY` | Server only | *(unset)* | Enables OpenAI generation in `/api/ai/answer`, `/api/ai/cover-letter`, and `/api/ai/parse-resume` |
| `OPENAI_MODEL` | Server only | `"gpt-4o-mini"` | Overrides the OpenAI chat completion model in `src/lib/ai/openaiClient.ts` |
| `APPLYMATE_API_TOKEN` | Server only | *(unset)* | When set, requires `Authorization: Bearer <token>` or `x-applymate-token` on all `/api/*` routes |
| `APPLYMATE_PROD_ORIGIN` | Server & extension build | `"https://applymate.app"` | Production Dashboard origin for CORS and `build-extension.mjs` manifest/HTML injection |
| `NEXT_PUBLIC_DASHBOARD_ORIGIN` | Client/Build | *(fallback to above)* | Alternative env var for production Dashboard origin |
| `APPLYMATE_TRUSTED_EXTENSION_IDS` | Server only | *(unset)* | Comma-separated extension IDs allowed to call `/api/*` from extension origin |
| `NEXT_PUBLIC_EXTENSION_ID` | Client | *(unset)* | Optional default Chromium extension ID for `externally_connectable` |

### Available `npm` Scripts (`package.json`)

| Script | Command | Description |
|---|---|---|
| `npm run dev` | `next dev` | Start the Next.js development server (`http://localhost:3000`) |
| `npm run build` | `next build` | Build the Next.js production application |
| `npm run start` | `next start` | Run the built Next.js production server |
| `npm run build:ext:check` | `tsc -p extension/tsconfig.json` | Strict TypeScript check across `extension/` |
| `npm run build:ext:bundle` | `node scripts/build-extension.mjs` | Bundle `background.ts`, `content.ts`, `popup.ts`, and `dashboardBridge.ts` into `extension/dist/` (IIFE, `safari16`), copy `popup.html` + `icons/`, and emit self-contained `extension/dist/manifest.json` |
| `npm run build:extension` | `build:ext:check && build:ext:bundle` | Type-check and build the extension bundle |
| `npm run build:all` | `build && build:extension` | Build both Next.js dashboard and Safari extension |
| `npm run test` | `node --experimental-strip-types --test tests/*.test.ts` | Run the full Node test suite (`tests/*.test.ts`) |
| `npm run typecheck` | `tsc --noEmit` | TypeScript check for the Next.js project (`extension/` excluded) |
| `npm run lint` | `eslint` | Run ESLint across the repository |

For macOS Xcode wrapper generation (`xcrun safari-web-extension-converter`), signing, and loading the unpacked extension in Safari, see [extension/SAFARI_INSTRUCTIONS.md](file:///Users/naitik/Project/extension/applymate/extension/SAFARI_INSTRUCTIONS.md).

---

## 9. Testing Architecture

Tests run directly with Node's native test runner and `--experimental-strip-types` (18 `.test.ts` files, 122 tests total; shared mock fixture in `tests/fixtures/sampleProfile.ts`):

| Test File | What It Verifies |
|---|---|
| `tests/aiAnswer.test.ts` | Preset application questions, request validation, grounded prompt construction, OpenAI success/error/missing-key handling |
| `tests/coverLetter.test.ts` | Local cover letter/email generation, signature accuracy, request validation, OpenAI fallback behavior |
| `tests/applicationTracker.test.ts` | 6 application statuses, URL/input validation, `ApplicationStorageService` CRUD, confirmation timestamps, stats, search/filter, activity logs |
| `tests/autofill.test.ts` | Placeholder/header classification, action control exclusion, profile value resolution, `selectBestOption()` matching |
| `tests/autofillIntegration.test.ts` | End-to-end `executeAutofill()` / `runAutofill()`, React prototype value setter, honeypot skipping, empty-field preservation, undo, single-field fill |
| `tests/fieldDetection.test.ts` | `normalizeFieldText()`, `extractFieldMetadata()`, `classifyFormField()`, `classifyAllFields()`, `observeDynamicForms()` |
| `tests/siteAdapters.test.ts` | Platform-specific hints & scoping for LinkedIn, Naukri, Indeed, Greenhouse, Lever, Workday, SmartRecruiters, and generic fallback |
| `tests/detector.test.ts` | `detectJobPlatform()` and `isSupportedJobSite()` across ATS domains and generic career URLs |
| `tests/jobAnalyzer.test.ts` | `analyzeJobPage()`, `analyzeSelectedText()`, `normalizeJobText()`, skill/experience/employment type extraction |
| `tests/backgroundRouter.test.ts` | `isTrustedInternalSender()`, `makeRelayFallback()`, and `routeInternalMessage()` across all internal extension message types |
| `tests/syncBridge.test.ts` | Origin allowlist sync with `manifest.json`, `externalBridge.ts`, `dashboardBridge.ts` `window.postMessage` relay, `syncClient.ts`, `EventLogQueue`, `SETTINGS_SYNC_PUSH` |
| `tests/security.test.ts` | `isTrustedOrigin()`, `getCorsHeaders()`, `InMemoryRateLimiter`, `checkOptionalBearerAuth()`, `parseJsonWithSizeLimit()`, `isRequestOriginAllowed()` |
| `tests/storage.test.ts` | `MemoryStorageAdapter`, `LocalStorageAdapter`, `WebExtensionStorageAdapter`, `createStorageAdapter()`, `sanitizeProfileData()`, `ProfileStorageService` |
| `tests/profileStorage.test.ts` | `loadProfile()`, `resetProfile()`, `deleteProfile()`, `loadSetupCompleted()`, SSR server snapshots, `computeCompletion()` |
| `tests/profile.test.ts` | `validatePersonal()`, `validateSocial()`, `validateExperience()`, `validateEducation()`, `isValid()` |
| `tests/initialSetup.test.ts` | Clean `EMPTY_PROFILE` initialization, PDF buffer extraction (`extractTextFromPdfBuffer`), and `parseResumeTextToProfile()` |
| `tests/resumeStorage.test.ts` | `validatePdfFile()`, `formatFileSize()`, `MAX_RESUME_SIZE_BYTES`, and IndexedDB `ResumeStorageService` CRUD |
| `tests/utils.test.ts` | `validateEmail()`, `truncate()`, `formatMonthYear()`, `toSafeHttpUrl()`, `isValidHttpUrl()`, `cn()` |

---

## 10. Feature Modification Playbook

Use this checklist when implementing new features so all layers stay in sync:

### Adding a New Candidate Profile Field & Autofill Support
1. **Schema & Defaults:** Add the field to `src/types/profile.ts` and `EMPTY_PROFILE` in `src/lib/profile/defaultProfile.ts`.
2. **Validation & Healing:** Update `src/lib/validation/profileValidation.ts` and `src/lib/storage/sanitizer.ts` (and `src/lib/profile/completion.ts` if it contributes to profile completion).
3. **Dashboard UI:** Add inputs to the relevant editor component in `src/components/profile/`, `src/components/setup/InitialSetupWizard.tsx`, and `src/components/profile/ProfilePreview.tsx`.
4. **Extension Classification & Autofill:**
   - Add a `SemanticFieldType` union member in `extension/src/types.ts` (if new).
   - Add weighted rules to `DETECTION_RULES` in `extension/autofill/fieldClassifier.ts` (and any ATS-specific hints in `extension/autofill/siteAdapters.ts`).
   - Map the field in `resolveValueForField()` inside `extension/autofill/autofillEngine.ts`.
5. **Verify:** Run `npm run test`, `npm run typecheck`, `npm run build:extension`, and `npm run lint`.

### Adding a New ATS / Job Portal Adapter
1. **Platform ID:** Add the new platform name to `JobPlatform` in `extension/src/types.ts`.
2. **URL/DOM Detection:** Add detection logic to `PLATFORM_PATTERNS` in `extension/src/detector.ts`.
3. **Form Adapter:** Create a `SiteAdapter` in `extension/autofill/siteAdapters.ts` and register it in `ADAPTER_MAP`.
4. **Job Extractor (Optional):** Add title/company/location/description selectors to `JOB_EXTRACTION_ADAPTERS` in `extension/analyzer/jobAnalyzer.ts`.
5. **Tests:** Add coverage in `tests/detector.test.ts`, `tests/siteAdapters.test.ts`, and `tests/jobAnalyzer.test.ts`.

### Adding a New Extension Message or Bridge Command
1. **Contracts:** Add the message type & payload interfaces to `extension/src/types.ts` (automatically re-exported by `src/types/extension.ts`).
2. **Internal Routing:** Add the message type to `ROUTABLE_INTERNAL_TYPES` in `extension/src/background.ts` and handle it in `routeInternalMessage()` (`extension/src/backgroundRouter.ts`).
3. **Content / Popup Handlers:** Handle or dispatch the message in `extension/src/content.ts` and/or `extension/src/popup.ts`.
4. **External Web-to-Extension Exposure (Only if needed from Dashboard):** Explicitly allowlist it in `isAllowedBridgeForwardType()` and handle it in `handleExternalBridgeMessage()` in `extension/src/externalBridge.ts`, then add a helper in `src/lib/extension/syncClient.ts`.

### Adding a New Dashboard Page or API Route
- **Dashboard Page:** Create `src/app/<route>/page.tsx` and add a navigation entry in `src/components/layout/Sidebar.tsx`. If storing new local keys, include them in the wipe flow in `src/app/settings/page.tsx`.
- **API Route:** Create `src/app/api/<route>/route.ts`, export `OPTIONS` using `handleCorsPreflight(req)`, and wrap `POST` handlers with `guardApiRequest(req, { rateLimitKey, maxRequestsPerMinute, maxBodyBytes })` from `src/lib/security/apiGuard.ts`.

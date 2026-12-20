import { NextResponse } from "next/server";
import { guardApiRequest, handleCorsPreflight } from "@/lib/security/apiGuard";
import { sanitizeProfileData } from "@/lib/storage/sanitizer";
import { validateCandidateProfile } from "@/lib/validation/profileValidation";
import { toSafeHttpUrl } from "@/utils";
import type { SanitizationResult, ValidationResult } from "@/types/storage";
import type { AutofillEventLog } from "@/types/extension";

const MAX_EVENT_BATCH = 50;

function sanitizeLogValue(raw: string, maxLen = 120): string {
  return raw.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, maxLen);
}

function isNonNegativeInt(val: unknown): val is number {
  return typeof val === "number" && Number.isInteger(val) && val >= 0 && val <= 10_000;
}

function validateEventLogPayload(
  raw: unknown
): { valid: true; event: AutofillEventLog } | { valid: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, error: "Event log payload must be an object." };
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.tabHost !== "string" ||
    typeof obj.timestamp !== "string" ||
    !isNonNegativeInt(obj.fieldsFilledCount) ||
    typeof obj.success !== "boolean"
  ) {
    return {
      valid: false,
      error:
        "Event log missing or invalid required fields (tabHost, timestamp, fieldsFilledCount, success).",
    };
  }

  const detectedCount =
    obj.detectedFieldsCount === undefined ? obj.fieldsFilledCount : obj.detectedFieldsCount;
  if (!isNonNegativeInt(detectedCount)) {
    return {
      valid: false,
      error: "Event log 'detectedFieldsCount' must be a non-negative integer.",
    };
  }

  const safeTabUrl =
    typeof obj.tabUrl === "string" && obj.tabUrl.trim()
      ? toSafeHttpUrl(obj.tabUrl.slice(0, 1024)) || undefined
      : undefined;

  return {
    valid: true,
    event: {
      id:
        typeof obj.id === "string" && obj.id.trim()
          ? sanitizeLogValue(obj.id, 80)
          : `evt-${Date.now()}`,
      eventType:
        obj.eventType === "undo" || obj.eventType === "manual_fill"
          ? obj.eventType
          : "autofill",
      tabHost: sanitizeLogValue(obj.tabHost, 255),
      tabUrl: safeTabUrl,
      timestamp: sanitizeLogValue(obj.timestamp, 64),
      fieldsFilledCount: obj.fieldsFilledCount,
      detectedFieldsCount: detectedCount,
      success: obj.success,
      message: typeof obj.message === "string" ? sanitizeLogValue(obj.message, 240) : "",
    },
  };
}

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}

export async function POST(req: Request) {
  const guard = await guardApiRequest(req, {
    rateLimitKey: "extension-sync",
    maxRequestsPerMinute: 60,
    maxBodyBytes: 65_536,
  });
  if (!guard.ok) return guard.response;

  const { body, corsHeaders } = guard;

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Sync body must be a JSON object." },
      { status: 400, headers: corsHeaders }
    );
  }

  const record = body as Record<string, unknown>;
  const rawKind = record.kind;
  const auditedAt = new Date().toISOString();

  if (rawKind === "event_log") {
    const check = validateEventLogPayload(record.payload);
    if (!check.valid) {
      return NextResponse.json(
        { error: check.error },
        { status: 400, headers: corsHeaders }
      );
    }
    console.info(
      `[ApplyMate Extension Sync] Event logged: ${check.event.eventType} on ${check.event.tabHost} (filled=${check.event.fieldsFilledCount}, success=${check.event.success})`
    );
    return NextResponse.json(
      { ok: true, kind: "event_log", event: check.event, auditedAt },
      { headers: corsHeaders }
    );
  }

  if (rawKind === "event_log_batch") {
    const rawEvents = record.payload;
    if (!Array.isArray(rawEvents)) {
      return NextResponse.json(
        { error: "Event log batch payload must be an array." },
        { status: 400, headers: corsHeaders }
      );
    }
    if (rawEvents.length > MAX_EVENT_BATCH) {
      return NextResponse.json(
        { error: `Event log batch exceeds maximum of ${MAX_EVENT_BATCH} items.` },
        { status: 400, headers: corsHeaders }
      );
    }
    const events: AutofillEventLog[] = [];
    for (const item of rawEvents) {
      const check = validateEventLogPayload(item);
      if (!check.valid) {
        return NextResponse.json(
          { error: check.error },
          { status: 400, headers: corsHeaders }
        );
      }
      events.push(check.event);
    }
    console.info(`[ApplyMate Extension Sync] Audited event batch (count=${events.length})`);
    return NextResponse.json(
      { ok: true, kind: "event_log_batch", count: events.length, auditedAt },
      { headers: corsHeaders }
    );
  }

  if (rawKind === "profile_summary") {
    const summary = record.payload;
    if (!summary || typeof summary !== "object" || Array.isArray(summary)) {
      return NextResponse.json(
        { error: "Profile summary payload must be an object." },
        { status: 400, headers: corsHeaders }
      );
    }
    const s = summary as Record<string, unknown>;
    const skillsCount = isNonNegativeInt(s.skillsCount) ? s.skillsCount : 0;
    const experienceCount = isNonNegativeInt(s.experienceCount) ? s.experienceCount : 0;
    const educationCount = isNonNegativeInt(s.educationCount) ? s.educationCount : 0;
    const hasIdentity = s.hasIdentity === true;
    console.info(
      `[ApplyMate Extension Sync] Profile sync summary (hasIdentity=${hasIdentity}, skills=${skillsCount}, exp=${experienceCount}, edu=${educationCount})`
    );
    return NextResponse.json(
      {
        ok: true,
        kind: "profile_summary",
        summary: { hasIdentity, skillsCount, experienceCount, educationCount },
        auditedAt,
      },
      { headers: corsHeaders }
    );
  }

  // Legacy full profile sync validation boundary
  const candidatePayload = record.payload ?? record.profile ?? record;
  if (
    !candidatePayload ||
    typeof candidatePayload !== "object" ||
    Array.isArray(candidatePayload) ||
    !(candidatePayload as Record<string, unknown>).personal
  ) {
    return NextResponse.json(
      { error: "Malformed CandidateProfile payload: missing required 'personal' field." },
      { status: 400, headers: corsHeaders }
    );
  }

  const sanitization: SanitizationResult = sanitizeProfileData(candidatePayload);
  const validation: ValidationResult = validateCandidateProfile(sanitization.profile);

  if (!validation.valid) {
    return NextResponse.json(
      {
        ok: false,
        error: "CandidateProfile failed validation.",
        validation,
        sanitization,
      },
      { status: 400, headers: corsHeaders }
    );
  }

  console.info(
    `[ApplyMate Extension Sync] Audited profile sync (healed=${sanitization.healed}, skills=${sanitization.profile.skills.length})`
  );

  return NextResponse.json(
    {
      ok: true,
      kind: "profile",
      profile: sanitization.profile,
      sanitization,
      validation,
      auditedAt,
    },
    { headers: corsHeaders }
  );
}


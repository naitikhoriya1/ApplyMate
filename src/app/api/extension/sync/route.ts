import { NextResponse } from "next/server";
import { guardApiRequest, handleCorsPreflight } from "@/lib/security/apiGuard";
import { sanitizeProfileData } from "@/lib/storage/sanitizer";
import { validateCandidateProfile } from "@/lib/validation/profileValidation";
import type { SanitizationResult, ValidationResult } from "@/types/storage";
import type { AutofillEventLog } from "@/types/extension";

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
    typeof obj.fieldsFilledCount !== "number" ||
    typeof obj.success !== "boolean"
  ) {
    return {
      valid: false,
      error: "Event log missing required fields (tabHost, timestamp, fieldsFilledCount, success).",
    };
  }
  return {
    valid: true,
    event: {
      id: typeof obj.id === "string" && obj.id ? obj.id : `evt-${Date.now()}`,
      eventType:
        obj.eventType === "undo" || obj.eventType === "manual_fill"
          ? obj.eventType
          : "autofill",
      tabHost: obj.tabHost,
      tabUrl: typeof obj.tabUrl === "string" ? obj.tabUrl : undefined,
      timestamp: obj.timestamp,
      fieldsFilledCount: obj.fieldsFilledCount,
      detectedFieldsCount:
        typeof obj.detectedFieldsCount === "number"
          ? obj.detectedFieldsCount
          : obj.fieldsFilledCount,
      success: obj.success,
      message: typeof obj.message === "string" ? obj.message : "",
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
  const kind = record.kind === "event_log" ? "event_log" : "profile";
  const auditedAt = new Date().toISOString();

  if (kind === "event_log") {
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

  // Profile sync validation boundary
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


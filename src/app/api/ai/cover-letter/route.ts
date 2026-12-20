import { NextResponse } from "next/server";
import {
  generateCoverLetter,
  validateCoverLetterRequest,
} from "@/lib/ai/coverLetterGenerator";
import { guardApiRequest, handleCorsPreflight } from "@/lib/security/apiGuard";

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}

export async function POST(req: Request) {
  const guard = await guardApiRequest(req, {
    rateLimitKey: "ai-cover-letter",
    maxRequestsPerMinute: 20,
    maxBodyBytes: 65_536,
  });
  if (!guard.ok) return guard.response;

  const { body, corsHeaders } = guard;
  const validation = validateCoverLetterRequest(body);
  if (!validation.valid) {
    return NextResponse.json(
      { error: validation.error },
      { status: 400, headers: corsHeaders }
    );
  }

  try {
    const result = await generateCoverLetter(validation.data);
    return NextResponse.json(result, { headers: corsHeaders });
  } catch (err) {
    console.error("[ApplyMate Cover Letter] Generation failed:", err);
    return NextResponse.json(
      { error: "Failed to generate cover letter." },
      { status: 500, headers: corsHeaders }
    );
  }
}

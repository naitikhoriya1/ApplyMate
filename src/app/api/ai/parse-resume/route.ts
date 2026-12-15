import { NextResponse } from "next/server";
import { parseResumeTextToProfile } from "@/lib/resume/resumeParser";
import { sanitizeProfileData } from "@/lib/storage/sanitizer";
import { guardApiRequest, handleCorsPreflight } from "@/lib/security/apiGuard";
import { callOpenAIChatCompletion } from "@/lib/ai/openaiClient";

const MAX_RESUME_TEXT_CHARS = 30_000;

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}

export async function POST(req: Request) {
  const guard = await guardApiRequest(req, {
    rateLimitKey: "ai-parse-resume",
    maxRequestsPerMinute: 15,
    maxBodyBytes: 131_072,
  });
  if (!guard.ok) return guard.response;

  const { body, corsHeaders } = guard;
  const rawText =
    body && typeof body === "object" && typeof (body as { text?: unknown }).text === "string"
      ? (body as { text: string }).text.slice(0, MAX_RESUME_TEXT_CHARS)
      : "";

  if (!rawText.trim()) {
    return NextResponse.json(
      { error: "Resume text is required." },
      { status: 400, headers: corsHeaders }
    );
  }

  const deterministic = parseResumeTextToProfile(rawText);
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      { profile: deterministic, mode: "local" },
      { headers: corsHeaders }
    );
  }

  try {
    const { content } = await callOpenAIChatCompletion({
      apiKey,
      temperature: 0.1,
      responseFormat: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "Extract ONLY explicitly stated candidate fields from the resume text into JSON matching { personal: { firstName, lastName, professionalTitle, email, phone, location, bio }, social: { linkedin, github, portfolio }, skills: string[], education: [{ degree, fieldOfStudy, institution, startDate, endDate }], experience: [{ role, company, startDate, endDate, current, description, skills }] }. Never invent information.",
        },
        { role: "user", content: rawText.slice(0, 6000) },
      ],
    });

    const parsed = JSON.parse(content) as Record<string, unknown>;
    const merged = {
      ...deterministic,
      personal: {
        ...deterministic.personal,
        ...((parsed.personal as object) ?? {}),
      },
      social: {
        ...deterministic.social,
        ...((parsed.social as object) ?? {}),
      },
      skills: Array.isArray(parsed.skills)
        ? parsed.skills
        : deterministic.skills,
      education: Array.isArray(parsed.education)
        ? parsed.education
        : deterministic.education,
      experience: Array.isArray(parsed.experience)
        ? parsed.experience
        : deterministic.experience,
    };
    const sanitized = sanitizeProfileData(merged);

    return NextResponse.json(
      {
        profile: sanitized.profile,
        mode: "ai",
      },
      { headers: corsHeaders }
    );
  } catch {
    return NextResponse.json(
      { profile: deterministic, mode: "local" },
      { headers: corsHeaders }
    );
  }
}


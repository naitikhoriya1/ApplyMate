/**
 * ApplyMate — Next.js Route Security & Rate-Limit Guard
 */

import { NextResponse } from "next/server";
import { getCorsHeaders } from "./cors.ts";
import {
  InMemoryRateLimiter,
  defaultApiRateLimiter,
  checkOptionalBearerAuth,
  parseJsonWithSizeLimit,
  isRequestOriginAllowed,
} from "./apiCore.ts";

export {
  InMemoryRateLimiter,
  defaultApiRateLimiter,
  checkOptionalBearerAuth,
  parseJsonWithSizeLimit,
  isRequestOriginAllowed,
};

export function handleCorsPreflight(req: Request): NextResponse {
  if (!isRequestOriginAllowed(req)) {
    return new NextResponse(null, { status: 403 });
  }
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(req) });
}

export interface GuardOptions {
  rateLimitKey: string;
  maxRequestsPerMinute?: number;
  maxBodyBytes?: number;
  limiter?: InMemoryRateLimiter;
}

export async function guardApiRequest(
  req: Request,
  options: GuardOptions
): Promise<
  | { ok: true; body: unknown; corsHeaders: Record<string, string> }
  | { ok: false; response: NextResponse }
> {
  if (!isRequestOriginAllowed(req)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Untrusted origin." }, { status: 403 }),
    };
  }

  const corsHeaders = getCorsHeaders(req);

  if (!checkOptionalBearerAuth(req)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized API request." },
        { status: 401, headers: corsHeaders }
      ),
    };
  }

  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const originTag = req.headers.get("origin")?.trim() || "same-origin";
  const limiter = options.limiter ?? defaultApiRateLimiter;
  const decision = limiter.check(
    `${options.rateLimitKey}:${clientIp}:${originTag}`,
    options.maxRequestsPerMinute ?? 30,
    60_000
  );

  if (!decision.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Too many requests. Please wait a moment and try again." },
        {
          status: 429,
          headers: {
            ...corsHeaders,
            "Retry-After": String(decision.retryAfterSeconds),
          },
        }
      ),
    };
  }

  const parsed = await parseJsonWithSizeLimit(req, options.maxBodyBytes ?? 65_536);
  if (!parsed.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: parsed.error },
        { status: parsed.status, headers: corsHeaders }
      ),
    };
  }

  return { ok: true, body: parsed.data, corsHeaders };
}

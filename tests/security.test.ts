import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isTrustedOrigin, getCorsHeaders } from "../src/lib/security/cors.ts";
import {
  InMemoryRateLimiter,
  checkOptionalBearerAuth,
  parseJsonWithSizeLimit,
  isRequestOriginAllowed,
} from "../src/lib/security/apiCore.ts";

test("Manifest enforces minimum required permissions and strict CSP", () => {
  const manifestPath = path.resolve("extension/manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    permissions: string[];
    content_security_policy?: { extension_pages?: string };
  };

  assert.deepStrictEqual(manifest.permissions, ["storage", "activeTab"]);
  assert.ok(!manifest.permissions.includes("tabs"));
  assert.ok(!manifest.permissions.includes("history"));
  assert.ok(manifest.content_security_policy?.extension_pages?.includes("script-src 'self'"));
});

test("Trusted-origin CORS allows localhost and extension origins, rejects third-party sites", () => {
  assert.strictEqual(isTrustedOrigin("http://localhost:3000"), true);
  assert.strictEqual(isTrustedOrigin("safari-web-extension://abc-123"), true);
  assert.strictEqual(isTrustedOrigin("chrome-extension://xyz-789"), true);
  assert.strictEqual(isTrustedOrigin("https://evil.example.com"), false);

  const evilReq = new Request("http://localhost:3000/api/ai/answer", {
    headers: { origin: "https://evil.example.com" },
  });
  assert.deepStrictEqual(getCorsHeaders(evilReq), {});

  const extReq = new Request("http://localhost:3000/api/ai/answer", {
    headers: { origin: "safari-web-extension://abc-123" },
  });
  assert.strictEqual(
    getCorsHeaders(extReq)["Access-Control-Allow-Origin"],
    "safari-web-extension://abc-123"
  );
});

test("Extension scripts contain no hardcoded OpenAI keys or secrets", () => {
  const files = [
    "extension/src/background.ts",
    "extension/src/content.ts",
    "extension/src/popup.ts",
    "extension/autofill/autofillEngine.ts",
  ];
  for (const f of files) {
    const content = fs.readFileSync(path.resolve(f), "utf8");
    assert.ok(!/sk-[a-zA-Z0-9]{20,}/.test(content), `Found key-like token in ${f}`);
    assert.ok(!content.includes("OPENAI_API_KEY"), `Found OPENAI_API_KEY reference in ${f}`);
  }
});

test("Trusted-origin extension ID allowlist restricts extension callers when configured", () => {
  const prev = process.env.APPLYMATE_TRUSTED_EXTENSION_IDS;
  process.env.APPLYMATE_TRUSTED_EXTENSION_IDS = "allowed-id-1,allowed-id-2";

  try {
    assert.strictEqual(isTrustedOrigin("safari-web-extension://allowed-id-1"), true);
    assert.strictEqual(isTrustedOrigin("chrome-extension://allowed-id-2"), true);
    assert.strictEqual(isTrustedOrigin("safari-web-extension://rogue-extension"), false);
  } finally {
    if (prev !== undefined) {
      process.env.APPLYMATE_TRUSTED_EXTENSION_IDS = prev;
    } else {
      delete process.env.APPLYMATE_TRUSTED_EXTENSION_IDS;
    }
  }
});

test("API guard enforces rate limiting, optional bearer auth, body size cap, and cross-site blocks", async () => {
  const limiter = new InMemoryRateLimiter();
  assert.strictEqual(limiter.check("ai:test", 2, 60_000, 1000).allowed, true);
  assert.strictEqual(limiter.check("ai:test", 2, 60_000, 1001).allowed, true);
  const blocked = limiter.check("ai:test", 2, 60_000, 1002);
  assert.strictEqual(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  assert.strictEqual(
    checkOptionalBearerAuth(
      new Request("http://localhost:3000/api/ai/answer", {
        headers: { authorization: "Bearer secret-123" },
      }),
      "secret-123"
    ),
    true
  );
  assert.strictEqual(
    checkOptionalBearerAuth(
      new Request("http://localhost:3000/api/ai/answer", {
        headers: { authorization: "Bearer wrong-key" },
      }),
      "secret-123"
    ),
    false
  );

  const crossSiteReq = new Request("http://localhost:3000/api/ai/answer", {
    headers: { "sec-fetch-site": "cross-site" },
  });
  assert.strictEqual(isRequestOriginAllowed(crossSiteReq), false);

  const oversized = await parseJsonWithSizeLimit(
    new Request("http://localhost:3000/api/ai/answer", {
      method: "POST",
      body: JSON.stringify({ data: "x".repeat(500) }),
    }),
    100
  );
  assert.strictEqual(oversized.ok, false);
  if (!oversized.ok) {
    assert.strictEqual(oversized.status, 413);
  }
});

test("CORS preflight headers permit token auth headers", () => {
  const req = new Request("http://localhost:3000/api/ai/answer", {
    headers: { origin: "safari-web-extension://abc-123" },
  });
  const headers = getCorsHeaders(req);
  assert.match(headers["Access-Control-Allow-Headers"] ?? "", /Authorization/i);
  assert.match(headers["Access-Control-Allow-Headers"] ?? "", /X-ApplyMate-Token/i);
});

test("InMemoryRateLimiter caps active keys and parseJsonWithSizeLimit enforces streaming byte cap", async () => {
  const limiter = new InMemoryRateLimiter(3);
  limiter.check("k1", 5, 60_000, 1000);
  limiter.check("k2", 5, 60_000, 1001);
  limiter.check("k3", 5, 60_000, 1002);
  limiter.check("k4", 5, 60_000, 1003);
  assert.strictEqual(limiter.size(), 3);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('{"a":"' + "x".repeat(80)));
      controller.enqueue(encoder.encode("y".repeat(80) + '"}'));
      controller.close();
    },
  });
  const streamedReq = new Request("http://localhost:3000/api/ai/answer", {
    method: "POST",
    body: stream,
    duplex: "half",
  } as RequestInit);
  const res = await parseJsonWithSizeLimit(streamedReq, 100);
  assert.strictEqual(res.ok, false);
  if (!res.ok) {
    assert.strictEqual(res.status, 413);
  }
});


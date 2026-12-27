import type { Request, Response } from "express";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import assert from "node:assert/strict";
import test, { before, beforeEach } from "node:test";

process.env.DEV_MODE_BYPASS_AUTH = "false";
process.env.AUTH0_DOMAIN = "tenant.auth.test";
process.env.AUTH0_AUDIENCE = "https://api.test";

const { requireAuth } = await import("./auth.js");

const owner = "owner@example.test";
const second = "second@example.test";
const claim = "https://interviews-tracker/email_verified";
let sign: (claims: Record<string, unknown>) => Promise<string>;

before(async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "test", alg: "RS256", use: "sig" };
  globalThis.fetch = (async (input: string | URL | Request) => {
    assert.equal(String(input), "https://tenant.auth.test/.well-known/jwks.json");
    return Response.json({ keys: [jwk] });
  }) as typeof fetch;
  sign = (claims) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuer("https://tenant.auth.test/")
      .setAudience("https://api.test")
      .setExpirationTime("5m")
      .sign(privateKey);
});

beforeEach(() => {
  process.env.ALLOWED_EMAIL = "Owner@Example.test";
  process.env.ALLOWED_EMAILS = "";
  process.env.AUTH_REQUIRE_VERIFIED_EMAIL = "";
});

async function authenticate(claims: Record<string, unknown>) {
  const token = await sign(claims);
  const request = { header: () => `Bearer ${token}`, path: "/", method: "GET" } as unknown as Request;
  let status = 200;
  let body: unknown;
  let passed = false;
  const response = {
    status(code: number) {
      status = code;
      return this;
    },
    json(value: unknown) {
      body = value;
      return this;
    },
  } as unknown as Response;
  await requireAuth(request, response, () => {
    passed = true;
  });
  return { status, body, email: passed ? request.auth?.email : undefined };
}

const accepted = async (claims: Record<string, unknown>) => (await authenticate(claims)).email !== undefined;

test("without ALLOWED_EMAILS only the owner is allowed, case-insensitively", async () => {
  assert.equal((await authenticate({ email: "OWNER@example.test" })).email, owner);
  const denied = await authenticate({ email: second });
  assert.equal(denied.status, 403);
  assert.deepEqual(denied.body, { message: "Access denied", code: "ACCESS_DENIED" });
});

test("ALLOWED_EMAILS adds users and never removes the owner", async () => {
  process.env.ALLOWED_EMAILS = ` Second@Example.test , third@example.test`;
  assert.equal(await accepted({ email: second }), true);
  assert.equal(await accepted({ "https://interviews-tracker/email": second }), true);
  assert.equal(await accepted({ email: owner }), true);
  assert.equal(await accepted({ email: "stranger@example.test" }), false);
});

test("with no allowlist at all nobody is allowed", async () => {
  process.env.ALLOWED_EMAIL = "";
  assert.equal(await accepted({ email: owner }), false);
});

test("an explicitly unverified email is always refused", async () => {
  for (const claims of [{ email_verified: false }, { [claim]: false }, { [claim]: "false" }]) {
    assert.equal(await accepted({ email: owner, ...claims }), false, JSON.stringify(claims));
  }
});

test("a missing verification claim is refused only when required", async () => {
  assert.equal(await accepted({ email: owner }), true);
  process.env.AUTH_REQUIRE_VERIFIED_EMAIL = "true";
  assert.equal(await accepted({ email: owner }), false);
  assert.equal(await accepted({ email: owner, email_verified: true }), true);
  assert.equal(await accepted({ email: owner, [claim]: true }), true);
});

import express from "express";
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";

import { prisma } from "../lib/prisma.js";
import { signState } from "../services/gmail/gmail-crypto.js";
import { createGmailAuthUrl } from "../services/gmail/gmail-service.js";
import { callAs, stubOutboundFetch } from "../test-support/isolation.js";

import { gmailRouter } from "./gmail.js";
import { gmailCallbackHandler } from "./gmail-callback.js";

process.env.DATABASE_URL = "postgresql://x:x@127.0.0.1:1/x";
process.env.GMAIL_CLIENT_ID = "client-id-123456";
process.env.GMAIL_CLIENT_SECRET = "client-secret";
process.env.GMAIL_REDIRECT_URI = "http://localhost:4000/api/gmail/callback";
process.env.GMAIL_TOKEN_ENCRYPTION_KEY = "test-secret";
process.env.FRONTEND_ORIGIN = "https://web.example.test";

const userA = "a@example.test";
const userB = "b@example.test";

const prismaCalls: Array<{ call: string; args: any }> = [];
prisma.$use(async (params) => {
  prismaCalls.push({ call: `${params.model}.${params.action}`, args: params.args });
  return null;
});

const fetchCalls = stubOutboundFetch((url) => {
  if (url === "https://oauth2.googleapis.com/token") return { access_token: "access", refresh_token: "refresh" };
  if (url === "https://gmail.googleapis.com/gmail/v1/users/me/profile") return { emailAddress: "a@gmail.test" };
  return undefined;
});

beforeEach(() => {
  prismaCalls.length = 0;
  fetchCalls.length = 0;
});

const stateFor = (auth0Email: string, returnTo = "/settings", expiresAt = Date.now() + 60_000) =>
  signState({ auth0Email, returnTo, expiresAt, nonce: "n" }, "test-secret");

/** Run the unauthenticated callback route and return where it sends the browser. */
function callback(query: Record<string, string>) {
  let location = "";
  const response = { redirect: (url: string) => (location = url) } as unknown as express.Response;
  gmailCallbackHandler({ query } as unknown as express.Request, response);
  return new URL(location);
}

test("the callback stores nothing and hands code and state to the web app", () => {
  const state = stateFor(userA);
  const location = callback({ code: "google-code", state });
  assert.equal(location.origin + location.pathname, "https://web.example.test/settings");
  assert.equal(location.searchParams.get("gmailCode"), "google-code");
  assert.equal(location.searchParams.get("gmailState"), state);
  assert.equal(location.searchParams.has("code") || location.searchParams.has("state"), false);
  assert.deepEqual(fetchCalls, []);
  assert.deepEqual(prismaCalls, []);
});

test("the callback never sends the code to another origin", () => {
  for (const returnTo of ["//evil.test/x", "/\\evil.test/x", "https://evil.test/x"]) {
    const location = callback({ code: "google-code", state: stateFor(userA, returnTo) });
    assert.equal(location.origin, "https://web.example.test", returnTo);
  }
  const fromAuthUrl = new URL(createGmailAuthUrl(userA, "//evil.test/x")).searchParams.get("state")!;
  assert.equal(callback({ code: "c", state: fromAuthUrl }).origin, "https://web.example.test");
});

test("callback errors reach the web app", () => {
  assert.equal(
    callback({ error: "access_denied", state: stateFor(userA) }).searchParams.get("gmailError"),
    "access_denied"
  );
  assert.match(callback({}).searchParams.get("gmailError")!, /Missing Gmail OAuth/);
});

const complete = (user: string, state: string) =>
  callAs(gmailRouter, user, "POST", "/connect/complete", { code: "google-code", state });

test("another user's authorization is refused before any exchange or write", async () => {
  const response = await complete(userB, stateFor(userA));
  assert.equal(response.status, 403);
  assert.match(response.body.message, /different account/);
  assert.equal(response.body.code, undefined);
  assert.deepEqual(fetchCalls, []);
  assert.deepEqual(prismaCalls, []);
});

test("tampered and expired states are refused", async () => {
  const [body] = stateFor(userB).split(".");
  for (const state of [`${body}.forged`, stateFor(userB, "/settings", Date.now() - 1)]) {
    assert.equal((await complete(userB, state)).status, 400, state);
  }
  assert.deepEqual(fetchCalls, []);
  assert.deepEqual(prismaCalls, []);
});

test("the user who started the flow gets the connection", async () => {
  const response = await complete(userA, stateFor(userA));
  assert.equal(response.status, 200, JSON.stringify(response.body));
  const upsert = prismaCalls.find(({ call }) => call === "GmailConnection.upsert");
  assert.equal(upsert?.args.where.auth0Email, userA);
  assert.equal(upsert?.args.create.auth0Email, userA);
});

import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { prisma } from "../lib/prisma.js";
import { encryptText } from "../services/gmail/gmail-crypto.js";
import { callAs } from "../test-support/isolation.js";

import { gmailRouter } from "./gmail.js";

process.env.DATABASE_URL = "postgresql://x:x@127.0.0.1:1/x";
process.env.GMAIL_CLIENT_ID = "client-id-123456";
process.env.GMAIL_CLIENT_SECRET = "client-secret";
process.env.GMAIL_REDIRECT_URI = "http://localhost:4000/api/gmail/callback";
process.env.GMAIL_TOKEN_ENCRYPTION_KEY = "test-secret";

type Row = { refreshTokenEncrypted: string; needsReconnect: boolean; [key: string]: unknown };
let row: Row | null = null;

prisma.$use(async ({ model, action, args }) => {
  assert.equal(model, "GmailConnection");
  if (action === "findUnique") return row && { ...row };
  if (action === "updateMany") {
    if (row?.refreshTokenEncrypted !== args.where.refreshTokenEncrypted) return { count: 0 };
    Object.assign(row!, args.data);
    return { count: 1 };
  }
  throw new Error(`Unexpected ${action}`);
});

const connection = (user: string): Row => ({
  auth0Email: user,
  googleEmail: "linked@gmail.test",
  refreshTokenEncrypted: encryptText("old-token", "test-secret"),
  needsReconnect: false,
  lastError: null,
  scope: "",
  connectedAt: new Date(),
  updatedAt: new Date(),
});

/** Answer Google's token endpoint. Each test uses its own user, because checks are remembered per user. */
function google(t: TestContext, answer: () => Response | Promise<Response>) {
  const mock = t.mock.method(globalThis, "fetch", async () => answer());
  return () => mock.mock.callCount();
}
const accepted = () => Response.json({ access_token: "access" });
const refused = () => Response.json({ error: "invalid_grant" }, { status: 400 });

const status = async (user: string) => (await callAs(gmailRouter, user, "GET", "/status")).body;

test("status finds a revoked authorization before Gmail is used, then stops asking", async (t) => {
  row = connection("revoked@example.test");
  const calls = google(t, refused);
  for (let i = 0; i < 2; i += 1) {
    const body = await status("revoked@example.test");
    assert.equal(body.needsReconnect, true);
    assert.equal(body.connected, false);
  }
  assert.equal(calls(), 1);
});

test("a working connection is checked at most once an hour", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  row = connection("healthy@example.test");
  const calls = google(t, accepted);
  await status("healthy@example.test");
  t.mock.timers.tick(59 * 60 * 1000);
  assert.equal((await status("healthy@example.test")).connected, true);
  assert.equal(calls(), 1);
  t.mock.timers.tick(2 * 60 * 1000);
  await status("healthy@example.test");
  assert.equal(calls(), 2);
});

test("network and Google failures do not report a disconnection, and are retried sooner", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  row = connection("flaky@example.test");
  let answer = (): Response => {
    throw new TypeError("fetch failed");
  };
  const calls = google(t, () => answer());
  assert.equal((await status("flaky@example.test")).connected, true);
  t.mock.timers.tick(6 * 60 * 1000);
  answer = () => Response.json({ error: "internal_failure" }, { status: 500 });
  assert.equal((await status("flaky@example.test")).connected, true);
  assert.equal(calls(), 2);
});

test("status does not wait for a Google that never answers", async (t) => {
  row = connection("slow@example.test");
  google(t, () => new Promise<Response>(() => {}));
  assert.equal((await status("slow@example.test")).connected, true);
});

test("a late refusal of the old authorization does not flag its replacement", async (t) => {
  row = connection("replaced@example.test");
  google(t, () => {
    row = { ...connection("replaced@example.test"), refreshTokenEncrypted: encryptText("new-token", "test-secret") };
    return refused();
  });
  assert.equal((await status("replaced@example.test")).connected, true);
});

test("a user without a connection is never checked", async (t) => {
  row = null;
  const calls = google(t, accepted);
  const body = await status("none@example.test");
  assert.deepEqual([body.connected, body.needsReconnect], [false, false]);
  assert.equal(calls(), 0);
});

test("connecting suggests the linked Gmail account, or the sign-in email the first time", async () => {
  const hint = async () => {
    const { body } = await callAs(gmailRouter, "signin@example.test", "POST", "/connect", { returnTo: "/companies" });
    return new URL(body.authUrl).searchParams.get("login_hint");
  };
  row = { ...connection("signin@example.test"), needsReconnect: true };
  assert.equal(await hint(), "linked@gmail.test");
  row = null;
  assert.equal(await hint(), "signin@example.test");
});

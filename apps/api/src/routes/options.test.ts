import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { prisma } from "../lib/prisma.js";
import { callAs } from "../test-support/isolation.js";

import { optionsRouter } from "./options.js";

process.env.DATABASE_URL = "postgresql://x:x@127.0.0.1:1/x";

const owner = `owner-${randomUUID()}@example.test`;
const userB = `b-${randomUUID()}@example.test`;
const kinds = ["domain", "company-size", "company-stage", "work-model", "interaction-type", "interview-stage"];

const writes: string[] = [];
prisma.$use(async (params) => {
  if (params.action === "findMany") return [];
  writes.push(`${params.model}.${params.action}`);
  return { id: "x", label: "x" };
});

test("only the catalog owner can delete options", async () => {
  process.env.ALLOWED_EMAIL = `  ${owner.toUpperCase()} `;
  for (const kind of kinds) {
    writes.length = 0;
    const denied = await callAs(optionsRouter, userB, "DELETE", `/${kind}/x`);
    assert.equal(denied.status, 403, kind);
    assert.deepEqual(writes, [], kind);

    const allowed = await callAs(optionsRouter, owner, "DELETE", `/${kind}/x`);
    assert.equal(allowed.status, 204, kind);
    assert.ok(writes.length > 0, kind);
  }
});

test("deletion is denied for everyone when ALLOWED_EMAIL is unset", async () => {
  process.env.ALLOWED_EMAIL = "";
  writes.length = 0;
  for (const kind of kinds) {
    assert.equal((await callAs(optionsRouter, owner, "DELETE", `/${kind}/x`)).status, 403, kind);
    assert.equal((await callAs(optionsRouter, "", "DELETE", `/${kind}/x`)).status, 403, kind);
  }
  assert.deepEqual(writes, []);
});

test("adding options stays open and the delete flag is per caller, not cached", async () => {
  process.env.ALLOWED_EMAIL = owner;
  assert.equal((await callAs(optionsRouter, userB, "POST", "/domain", { label: "x" })).status, 201);
  for (const kind of kinds.slice(1)) {
    assert.equal((await callAs(optionsRouter, userB, "POST", `/${kind}`, { label: "x" })).status, 201, kind);
  }
  assert.equal((await callAs(optionsRouter, owner, "GET", "/")).body.canDeleteOptions, true);
  assert.equal((await callAs(optionsRouter, userB, "GET", "/")).body.canDeleteOptions, false);
  assert.equal((await callAs(optionsRouter, owner, "GET", "/")).body.canDeleteOptions, true);
});

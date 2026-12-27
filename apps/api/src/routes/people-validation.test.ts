import assert from "node:assert/strict";
import test from "node:test";

import { prisma } from "../lib/prisma.js";
import { callAs } from "../test-support/isolation.js";

import { peopleRouter } from "./people.js";

process.env.DATABASE_URL = "postgresql://x:x@127.0.0.1:1/x";

const user = "b@example.test";
const writes: string[] = [];
prisma.$use(async (params) => {
  if (params.action.startsWith("find")) return params.action === "findMany" ? [] : { id: "person-1" };
  writes.push(`${params.model}.${params.action}`);
  return { id: "person-1" };
});

const relationPayloads = [
  { connect: { id: "company-of-a" } },
  { update: { name: "renamed" } },
  { create: { ownerEmail: "a@example.test", name: "x", slug: "x" } },
  { delete: true },
];

test("PUT /:personId rejects a Prisma relation payload in company before any write", async () => {
  for (const company of relationPayloads) {
    writes.length = 0;
    const response = await callAs(peopleRouter, user, "PUT", "/person-1", { title: "CTO", company });
    assert.equal(response.status, 400, JSON.stringify(company));
    assert.deepEqual(writes, []);
  }
});

test("apply-job-update rejects a non-text company before any write", async () => {
  for (const company of relationPayloads) {
    writes.length = 0;
    const response = await callAs(peopleRouter, user, "POST", "/person-1/apply-job-update", {
      updatedTimeline: [{ company, positions: [{ title: "CTO" }] }],
    });
    assert.equal(response.status, 400, JSON.stringify(company));
    assert.deepEqual(writes, []);
  }
});

import type { Request, Response } from "express";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { prisma } from "../lib/prisma.js";

import { opportunitiesRouter } from "./opportunities.js";

test("collection routes return owner-scoped full records or list summaries", async () => {
  const ownerEmail = randomUUID();
  const slug = randomUUID();
  const domain = randomUUID();
  prisma.$use(async (params) => {
    assert.equal(params.model, "JobOpportunity");
    assert.equal(params.action, "findMany");
    assert.equal(params.args.where.ownerEmail, ownerEmail);
    if (params.args.select) return [{ id: slug, slug }];
    assert.equal(params.args.where.status, "RESEARCH_LEAD");
    assert.ok(params.args.include.company.select.domains);
    return [{ id: slug, slug, company: { domains: [{ domain: { label: domain } }] }, interactions: [] }];
  });
  function get(url: string, query: Record<string, string>) {
    return new Promise<any>((resolve, reject) => {
      const request = { method: "GET", url, query, auth: { email: ownerEmail } } as unknown as Request;
      (opportunitiesRouter as import("express").RequestHandler)(
        request,
        { json: resolve } as unknown as Response,
        (error) => reject(error ?? new Error("Unmatched collection route"))
      );
    });
  }
  const [record] = await get("/", { status: "RESEARCH_LEAD" });
  assert.equal(record.slug, slug);
  assert.equal(record.company.domains[0].domain.label, domain);
  assert.equal(record.id, undefined);
  assert.deepEqual(await get("/list", {}), [{ id: slug, slug }]);
});

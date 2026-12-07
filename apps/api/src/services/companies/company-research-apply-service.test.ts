import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import type { CompanyResearchResult } from "@interviews-tracker/ai";

import { prisma } from "../../lib/prisma.js";
import { serializeCompanyDetail } from "../../lib/serializers.js";

import { applyCompanyResearch } from "./company-research-apply-service.js";
import { getCompanyService } from "./company-service.js";

test("reviewed research replaces conflicting company facts and round details survive a reload", {
  skip: !process.env.COMPANY_RESEARCH_TEST_DATABASE_URL,
}, async (t) => {
  process.env.DATABASE_URL = process.env.COMPANY_RESEARCH_TEST_DATABASE_URL;
  const ownerEmail = `research-${randomUUID()}@example.test`;
  const company = await prisma.company.create({
    data: {
      ownerEmail,
      name: "4M Analytics",
      slug: "4m-analytics",
      linkedinUrl: "https://linkedin.com/company/sps_3",
      location: "Old HQ",
      latestRound: "Seed",
      productDescription: "Known product",
    },
  });
  t.after(() => prisma.company.delete({ where: { id: company.id } }));
  const research: CompanyResearchResult = {
    companyName: company.name,
    companySearchName: null,
    linkedinUrl: "https://www.linkedin.com/company/4m-analytics/home/",
    employees: "51-200",
    location: "New HQ",
    funding: "Series C",
    totalRaised: "$147.32M",
    latestRound: "Series C ($65M)",
    roundsCount: 5,
    investmentRounds: "Series C ($65M), Series A ($30M)",
    investors: ["Example investor"],
    domains: ["4manalytics.com"],
    customersTraction: null,
    companyDescription: null,
    productDescription: null,
    sourceUrls: [],
    confidence: "MEDIUM",
    rawImportantNotes: [],
  };
  await applyCompanyResearch(company.id, ownerEmail, research, "reviewed");
  await applyCompanyResearch(
    company.id,
    ownerEmail,
    {
      ...research,
      linkedinUrl: company.linkedinUrl,
      location: company.location,
      roundsCount: 1,
      investmentRounds: "Seed",
      investors: ["Other investor"],
      employees: "1-10",
    },
    "automatic"
  );
  const saved = await getCompanyService().get(company.slug, ownerEmail);
  assert.ok(saved);
  const detail = serializeCompanyDetail(saved);
  assert.equal(detail.linkedinUrl, research.linkedinUrl);
  assert.equal(detail.location, research.location);
  assert.equal(detail.productDescription, company.productDescription);
  assert.equal(detail.employeesRange?.label, research.employees);
  assert.equal(detail.latestRound, research.latestRound);
  assert.equal(detail.totalRaised, research.totalRaised);
  assert.equal(detail.roundsCount, 5);
  assert.equal(detail.investmentRounds, research.investmentRounds);
  assert.deepEqual(detail.investors, research.investors);
  assert.deepEqual(
    detail.domains.map(({ domain }) => domain.label),
    research.domains
  );
});

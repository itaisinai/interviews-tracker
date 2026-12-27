import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before, describe } from "node:test";

import { prisma } from "../../lib/prisma.js";
import { stubOutboundFetch, useIsolationDatabase } from "../../test-support/isolation.js";
import { companyResearchJobService } from "../background-jobs/company-research-job-service.js";

import {
  extractLinkedinJobIdFromUrl,
  linkedinJobImportInputSchema,
  LinkedinJobImportService,
  type NormalizedLinkedinJob,
} from "./linkedin-job-import-service.js";

const enabled = useIsolationDatabase();

const normalized: NormalizedLinkedinJob = {
  company: {
    name: "Example Company",
    linkedinUrl: "https://www.linkedin.com/company/example/",
    website: null,
    description: "Builds useful developer tools.",
    industry: "Developer Tools",
  },
  opportunity: {
    title: "Senior Full Stack Engineer",
    location: "Tel Aviv District, Israel",
    workplaceType: "hybrid",
    employmentType: "Full-time",
    seniority: "Senior",
    description: "Work on product engineering.",
    requirements: ["TypeScript", "Node.js"],
    niceToHave: ["React"],
    responsibilities: ["Build APIs"],
    technologies: ["TypeScript", "Node.js", "React"],
    summary: "Senior full-stack role on developer tooling.",
    originalJobDescription: "Original LinkedIn description",
  },
  metadata: {
    source: "LINKEDIN",
    sourceUrl: "https://www.linkedin.com/jobs/view/4428934873/",
    linkedinJobId: "4428934873",
    extractedAt: "2026-06-28T12:00:00.000Z",
  },
  warnings: ["Check compensation manually"],
};

test("linkedin import validation extracts currentJobId when missing", () => {
  const parsed = linkedinJobImportInputSchema.parse({
    sourceUrl: "https://www.linkedin.com/jobs/search/?currentJobId=123",
    rawText: "Useful job content",
  });
  assert.equal(parsed.linkedinJobId, "123");
});

test("linkedin import validation rejects requests without useful content", () => {
  assert.throws(
    () => linkedinJobImportInputSchema.parse({ sourceUrl: "https://www.linkedin.com/jobs/view/123/" }),
    /useful job field/
  );
});

test("extractLinkedinJobIdFromUrl supports view and search URLs", () => {
  assert.equal(extractLinkedinJobIdFromUrl("https://www.linkedin.com/jobs/view/4428934873/"), "4428934873");
  assert.equal(extractLinkedinJobIdFromUrl("https://www.linkedin.com/jobs/search/?currentJobId=777"), "777");
});

test("valid LinkedIn import maps LLM output into createOpportunity input", async () => {
  let createInput: unknown;
  let createOwner: string | undefined;
  const service = new LinkedinJobImportService({
    normalizer: { normalize: async () => normalized },
    findDuplicate: async () => null,
    findExistingByCompanyRole: async () => null,
    createOpportunity: async (input, ownerEmail) => {
      createInput = input;
      createOwner = ownerEmail;
      return {
        id: "opp_1",
        companyName: input.companyName,
        sourceUrl: input.sourceUrl ?? null,
        linkedinJobId: input.linkedinJobId ?? null,
      };
    },
  });

  const result = await service.importFromLinkedin(
    {
      sourceUrl: "https://www.linkedin.com/jobs/view/4428934873/",
      rawText: "Senior Full Stack Engineer at Example Company",
      extractedAt: "2026-06-28T12:00:00.000Z",
    },
    "user@example.com"
  );

  assert.equal(createOwner, "user@example.com");
  assert.deepEqual(createInput, {
    companyName: "Example Company",
    roleTitle: "Senior Full Stack Engineer",
    pipelineType: "POTENTIAL",
    status: "RESEARCH_LEAD",
    source: "LINKEDIN",
    jobUrl: "https://www.linkedin.com/jobs/view/4428934873/",
    sourceUrl: "https://www.linkedin.com/jobs/view/4428934873/",
    linkedinJobId: "4428934873",
    notes:
      "Senior full-stack role on developer tooling.\n\nEmployment type: Full-time\n\nSeniority: Senior\n\nWorkplace type: hybrid\n\nWork on product engineering.\n\nResponsibilities:\n- Build APIs\n\nRequirements:\n- TypeScript\n- Node.js\n\nNice to have:\n- React\n\nOriginal job description:\nOriginal LinkedIn description",
    nextStep: "Review imported LinkedIn job details",
    domainIds: [],
    companySearchName: "example company",
    companyLinkedinUrl: "https://www.linkedin.com/company/example/",
    location: "Tel Aviv District, Israel",
    companyDescription: "Builds useful developer tools.",
    productDescription: "Industry: Developer Tools",
    techStack: "TypeScript, Node.js, React",
  });
  assert.equal(result.created, true);
  assert.equal(result.duplicate, false);
  assert.deepEqual(result.warnings, ["Check compensation manually"]);
});

test("valid LinkedIn import passes extracted company details to createOpportunity", async () => {
  let createInput: Record<string, unknown> = {};
  const service = new LinkedinJobImportService({
    normalizer: { normalize: async () => normalized },
    findDuplicate: async () => null,
    findExistingByCompanyRole: async () => null,
    createOpportunity: async (input) => {
      createInput = input;
      return { id: "opp_1" };
    },
  });
  await service.importFromLinkedin(
    { sourceUrl: "https://www.linkedin.com/jobs/view/4428934873/", rawText: "Senior Full Stack Engineer" },
    "user@example.com"
  );
  assert.equal(createInput.location, "Tel Aviv District, Israel");
  assert.equal(createInput.companyDescription, "Builds useful developer tools.");
  assert.equal(createInput.techStack, "TypeScript, Node.js, React");
});

test("duplicate LinkedIn import returns existing opportunity without normalizing or creating", async () => {
  let normalizedCalled = false;
  let createCalled = false;
  const service = new LinkedinJobImportService({
    normalizer: {
      normalize: async () => {
        normalizedCalled = true;
        return normalized;
      },
    },
    findDuplicate: async () => ({
      id: "opp_existing",
      companyName: "Example Company",
      sourceUrl: "https://www.linkedin.com/jobs/view/4428934873/",
      linkedinJobId: "4428934873",
    }),
    createOpportunity: async () => {
      createCalled = true;
      throw new Error("should not create");
    },
  });

  const result = await service.importFromLinkedin(
    { sourceUrl: "https://www.linkedin.com/jobs/view/4428934873/", rawText: "Useful content" },
    "user@example.com"
  );

  assert.equal(normalizedCalled, false);
  assert.equal(createCalled, false);
  assert.equal(result.created, false);
  assert.equal(result.duplicate, true);
  assert.equal(result.opportunityId, "opp_existing");
});

test("missing optional normalized fields do not break import", async () => {
  const minimal: NormalizedLinkedinJob = {
    company: { name: "Minimal Co", linkedinUrl: null, website: null, description: null, industry: null },
    opportunity: {
      title: "Engineer",
      location: null,
      workplaceType: null,
      employmentType: null,
      seniority: null,
      description: null,
      requirements: [],
      niceToHave: [],
      responsibilities: [],
      technologies: [],
      summary: null,
      originalJobDescription: null,
    },
    metadata: {
      source: "LINKEDIN",
      sourceUrl: "https://www.linkedin.com/jobs/view/1/",
      linkedinJobId: "1",
      extractedAt: "2026-06-28T12:00:00.000Z",
    },
    warnings: [],
  };
  const service = new LinkedinJobImportService({
    normalizer: { normalize: async () => minimal },
    findDuplicate: async () => null,
    findExistingByCompanyRole: async () => null,
    createOpportunity: async (input) => ({
      id: "opp_min",
      companyName: input.companyName,
      sourceUrl: input.sourceUrl ?? null,
      linkedinJobId: input.linkedinJobId ?? null,
    }),
  });

  const result = await service.importFromLinkedin(
    { sourceUrl: "https://www.linkedin.com/jobs/view/1/", title: "Engineer" },
    "user@example.com"
  );
  assert.equal(result.created, true);
  assert.equal(result.companyName, "Minimal Co");
});

test("OpenAiLinkedinJobNormalizer keeps extractor metadata even if model returns different source metadata", async () => {
  const { OpenAiLinkedinJobNormalizer } = await import("./linkedin-job-import-service.js");
  const normalizer = new OpenAiLinkedinJobNormalizer({
    createStructuredOutput: async () =>
      JSON.stringify({
        ...normalized,
        metadata: {
          source: "LINKEDIN",
          sourceUrl: "https://evil.example/jobs/1",
          linkedinJobId: "evil",
          extractedAt: "2020-01-01T00:00:00.000Z",
        },
      }),
  });

  const result = await normalizer.normalize(
    linkedinJobImportInputSchema.parse({
      sourceUrl: "https://www.linkedin.com/jobs/view/4428934873/",
      rawText: "Useful content",
      extractedAt: "2026-06-28T12:00:00.000Z",
    })
  );

  assert.equal(result.metadata.sourceUrl, "https://www.linkedin.com/jobs/view/4428934873/");
  assert.equal(result.metadata.linkedinJobId, "4428934873");
  assert.equal(result.metadata.extractedAt, "2026-06-28T12:00:00.000Z");
});

test("LinkedIn import returns duplicate when normalized company and role match an existing manual opportunity", async () => {
  let createCalled = false;
  const service = new LinkedinJobImportService({
    normalizer: { normalize: async () => normalized },
    findDuplicate: async () => null,
    findExistingByCompanyRole: async (input, ownerEmail) => {
      assert.deepEqual(input, { companyName: "Example Company", roleTitle: "Senior Full Stack Engineer" });
      assert.equal(ownerEmail, "user@example.com");
      return { id: "manual_opp", companyName: input.companyName, roleTitle: input.roleTitle };
    },
    createOpportunity: async () => {
      createCalled = true;
      throw new Error("should not create when manual opportunity exists");
    },
  });

  const result = await service.importFromLinkedin(
    {
      sourceUrl: "https://www.linkedin.com/jobs/view/4428934873/",
      rawText: "Senior Full Stack Engineer at Example Company",
    },
    "user@example.com"
  );

  assert.equal(createCalled, false);
  assert.equal(result.created, false);
  assert.equal(result.duplicate, true);
  assert.equal(result.opportunityId, "manual_opp");
  assert.match(result.warnings.join("\n"), /same company and role title/);
});

describe("LinkedIn import company details (database)", { skip: !enabled }, () => {
  const run = randomUUID().slice(0, 8);
  const owner = `li-a-${run}@example.test`;
  const other = `li-b-${run}@example.test`;
  const owners = [owner, other];
  const enqueue = companyResearchJobService.enqueue;
  const imported = {
    searchName: "example company",
    linkedinUrl: "https://www.linkedin.com/company/example/",
    location: "Tel Aviv District, Israel",
    description: "Builds useful developer tools.",
    productDescription: "Industry: Developer Tools",
    techStack: "TypeScript, Node.js, React",
  };
  const saved = {
    searchName: "saved search name",
    linkedinUrl: "https://www.linkedin.com/company/saved/",
    location: "Saved HQ",
    description: "Saved description",
    productDescription: "Saved product",
    techStack: "Saved stack",
  };

  before(() => {
    stubOutboundFetch();
    companyResearchJobService.enqueue = () => {};
  });

  after(async () => {
    companyResearchJobService.enqueue = enqueue;
    await prisma.jobOpportunity.deleteMany({ where: { ownerEmail: { in: owners } } });
    await prisma.company.deleteMany({ where: { ownerEmail: { in: owners } } });
    await prisma.$disconnect();
  });

  async function runImport(ownerEmail: string, result: NormalizedLinkedinJob, jobId: string) {
    const service = new LinkedinJobImportService({ normalizer: { normalize: async () => result } });
    const response = await service.importFromLinkedin(
      { sourceUrl: `https://www.linkedin.com/jobs/view/${jobId}/`, rawText: "Useful content" },
      ownerEmail
    );
    assert.equal(response.created, true);
  }

  const job = (companyName: string, roleTitle = "Engineer"): NormalizedLinkedinJob => ({
    ...normalized,
    company: { ...normalized.company, name: companyName },
    opportunity: { ...normalized.opportunity, title: roleTitle },
  });

  const read = (ownerEmail: string, name: string) =>
    prisma.company.findFirstOrThrow({
      where: { ownerEmail, name },
      select: {
        searchName: true,
        linkedinUrl: true,
        location: true,
        description: true,
        productDescription: true,
        techStack: true,
      },
    });

  test("a new company is created with the imported details", async () => {
    await runImport(owner, job("Example Company"), "1001");
    assert.deepEqual(await read(owner, "Example Company"), imported);
  });

  test("saved details are never overwritten, and another user's company is untouched", async () => {
    await prisma.company.create({ data: { ownerEmail: owner, name: "Saved Co", slug: "saved-co", ...saved } });
    await prisma.company.create({ data: { ownerEmail: other, name: "Saved Co", slug: "saved-co" } });

    await runImport(owner, job("Saved Co"), "2001");

    assert.deepEqual(await read(owner, "Saved Co"), saved);
    assert.deepEqual(await read(other, "Saved Co"), {
      searchName: null,
      linkedinUrl: null,
      location: null,
      description: null,
      productDescription: null,
      techStack: null,
    });
    assert.equal(await prisma.company.count({ where: { ownerEmail: owner, name: "Saved Co" } }), 1);
  });

  test("only the empty details of an existing company are filled", async () => {
    await prisma.company.create({
      data: { ownerEmail: owner, name: "Partial Co", slug: "partial-co", location: "Saved HQ", techStack: "" },
    });

    await runImport(owner, job("partial co"), "3001");

    assert.deepEqual(await read(owner, "Partial Co"), {
      ...imported,
      searchName: "partial co",
      location: "Saved HQ",
    });
  });

  test("an import without details clears nothing", async () => {
    await prisma.company.create({ data: { ownerEmail: owner, name: "Kept Co", slug: "kept-co", ...saved } });
    const bare = job("Kept Co");
    bare.company = { name: "Kept Co", linkedinUrl: null, website: null, description: null, industry: null };
    bare.opportunity = { ...bare.opportunity, location: null, technologies: [] };

    await runImport(owner, bare, "4001");

    assert.deepEqual(await read(owner, "Kept Co"), saved);
  });
});

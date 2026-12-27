/**
 * Creating an opportunity may only fill empty company facts, never replace or clear them.
 * Run with ISOLATION_TEST_DATABASE_URL pointing at a migrated local *_test database.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before, describe } from "node:test";

import { prisma } from "../lib/prisma.js";
import { companyResearchJobService } from "../services/background-jobs/company-research-job-service.js";
import { createOpportunityFromText } from "../services/opportunities/opportunity-text-ingestion-service.js";
import { callAs, stubOutboundFetch, useIsolationDatabase } from "../test-support/isolation.js";

import { opportunitiesRouter } from "./opportunities.js";

const enabled = useIsolationDatabase();

const textFields = [
  "location",
  "funding",
  "description",
  "productDescription",
  "customersTraction",
  "techStack",
  "backendFrontendSplit",
] as const;
const relationFields = ["employeesRangeId", "companyStageId"] as const;

describe("company facts on opportunity creation (database)", { skip: !enabled }, () => {
  const run = randomUUID().slice(0, 8);
  const owner = `facts-a-${run}@example.test`;
  const other = `facts-b-${run}@example.test`;
  const owners = [owner, other];
  const enqueue = companyResearchJobService.enqueue;
  let sizes: string[];
  let stages: string[];
  let parsed: unknown;

  before(async () => {
    companyResearchJobService.enqueue = () => {};
    // Never the developer's provider or key: the only outbound call is answered by the stub.
    process.env.AI_PROVIDER = "openai";
    process.env.OPENAI_API_KEY = "test-not-a-key";
    stubOutboundFetch((url) =>
      url === "https://api.openai.com/v1/chat/completions"
        ? { choices: [{ message: { content: JSON.stringify(parsed) } }] }
        : undefined
    );
    sizes = await Promise.all(
      ["saved", "new"].map(
        async (tag) => (await prisma.companySizeOption.create({ data: { label: `${tag}-size-${run}` } })).id
      )
    );
    stages = await Promise.all(
      ["saved", "new"].map(
        async (tag) => (await prisma.companyStageOption.create({ data: { label: `${tag}-stage-${run}` } })).id
      )
    );
  });

  after(async () => {
    companyResearchJobService.enqueue = enqueue;
    await prisma.jobOpportunity.deleteMany({ where: { ownerEmail: { in: owners } } });
    await prisma.company.deleteMany({ where: { ownerEmail: { in: owners } } });
    await prisma.companySizeOption.deleteMany({ where: { id: { in: sizes } } });
    await prisma.companyStageOption.deleteMany({ where: { id: { in: stages } } });
    await prisma.$disconnect();
  });

  /** The fields as the web form sends them. */
  const formFacts = () => ({
    location: "New City",
    funding: "New funding",
    companyDescription: "New description",
    productDescription: "New product",
    customersTraction: "New traction",
    techStack: "New stack",
    backendFrontendSplit: "New split",
    employeesRangeId: sizes[1],
    companyStageId: stages[1],
  });
  const newFacts = () => {
    const { companyDescription, ...rest } = formFacts();
    return { ...rest, description: companyDescription };
  };
  const savedFacts = () => ({
    location: "Saved HQ",
    funding: "Saved funding",
    description: "Saved description",
    productDescription: "Saved product",
    customersTraction: "Saved traction",
    techStack: "Saved stack",
    backendFrontendSplit: "Saved split",
    employeesRangeId: sizes[0],
    companyStageId: stages[0],
  });
  const noFacts = () => Object.fromEntries([...textFields, ...relationFields].map((field) => [field, null]));
  const emptyValues = (value: string | null) =>
    Object.fromEntries(Object.keys(formFacts()).map((field) => [field, value]));

  const read = (ownerEmail: string, name: string) =>
    prisma.company.findFirstOrThrow({
      where: { ownerEmail, name },
      select: Object.fromEntries([...textFields, ...relationFields].map((field) => [field, true])),
    });

  const seed = (ownerEmail: string, name: string, facts: object = {}) =>
    prisma.company.create({
      data: { ownerEmail, name, slug: name.toLowerCase().replaceAll(" ", "-"), ...facts },
    });

  const post = (body: object) =>
    callAs(opportunitiesRouter, owner, "POST", "/", {
      roleTitle: "Engineer",
      pipelineType: "POTENTIAL",
      status: "RESEARCH_LEAD",
      ...body,
    });

  test("web: a new company gets every submitted detail", async () => {
    assert.equal((await post({ companyName: "Form New", ...formFacts() })).status, 201);
    assert.deepEqual(await read(owner, "Form New"), newFacts());
  });

  test("web: saved details are never replaced, by name or by companyId", async () => {
    const company = await seed(owner, "Form Full", savedFacts());
    await seed(other, "Form Full");

    assert.equal((await post({ companyName: "form full", ...formFacts() })).status, 201);
    assert.equal((await post({ companyId: company.id, roleTitle: "Lead", ...formFacts() })).status, 201);

    assert.deepEqual(await read(owner, "Form Full"), savedFacts());
    assert.deepEqual(await read(other, "Form Full"), noFacts());
  });

  test("web: only empty details are filled, and nulls beside a value clear nothing", async () => {
    await seed(owner, "Form Partial", { location: "Saved HQ", techStack: "", employeesRangeId: sizes[0] });
    const body = { ...emptyValues(null), techStack: "New stack", funding: "New funding", companyStageId: stages[1] };

    assert.equal((await post({ companyName: "Form Partial", ...body })).status, 201);

    assert.deepEqual(await read(owner, "Form Partial"), {
      ...noFacts(),
      location: "Saved HQ",
      techStack: "New stack",
      funding: "New funding",
      employeesRangeId: sizes[0],
      companyStageId: stages[1],
    });
  });

  test("web: null, empty and blank values never clear or fill", async () => {
    await seed(owner, "Form Kept", savedFacts());
    for (const [index, value] of [null, "", "   "].entries()) {
      const body = { ...emptyValues(value), location: "New City", roleTitle: `Role ${index}` };
      assert.equal((await post({ companyName: "Form Kept", ...body })).status, 201);
      assert.equal(
        (await post({ companyName: `Form Blank ${index}`, ...emptyValues(value), funding: "F" })).status,
        201
      );
      assert.deepEqual(await read(owner, `Form Blank ${index}`), { ...noFacts(), funding: "F" });
    }
    assert.deepEqual(await read(owner, "Form Kept"), savedFacts());
  });

  test("web: another user's companyId is refused and left unchanged", async () => {
    const company = await seed(other, "Form Foreign");
    assert.equal((await post({ companyId: company.id, ...formFacts() })).status, 404);
    assert.deepEqual(await read(other, "Form Foreign"), noFacts());
  });

  const parsedJob = (companyName: string | null, roleTitle = "Engineer") => ({
    companyName,
    product: null,
    roleTitle,
    pipelineType: null,
    status: null,
    company: {
      employees: null,
      stage: null,
      domains: [],
      workModel: null,
      location: "Text City",
      funding: "Text funding",
      customersTraction: "Text traction",
      companyDescription: "Text description",
      productDescription: "Text product",
    },
    role: {
      techStack: ["Node.js", "React"],
      backendFrontendSplit: "Text split",
      responsibilities: [],
      requirements: [],
      niceToHave: [],
      compensation: null,
    },
    process: { knownNextInteraction: null, knownContact: null, suggestedNextStep: null },
    rawImportantNotes: [],
  });
  const textFacts = {
    location: "Text City",
    funding: "Text funding",
    description: "Text description",
    productDescription: "Text product",
    customersTraction: "Text traction",
    techStack: "Node.js, React",
    backendFrontendSplit: "Text split",
    employeesRangeId: null,
    companyStageId: null,
  };

  test("text: a new company gets the parsed details", async () => {
    parsed = parsedJob("Text New");
    await createOpportunityFromText("a job", owner);
    assert.deepEqual(await read(owner, "Text New"), textFacts);
  });

  test("text: an existing company only has empty details filled", async () => {
    await seed(owner, "Text Full", savedFacts());
    await seed(owner, "Text Partial", { location: "Saved HQ" });

    parsed = parsedJob("Text Full");
    await createOpportunityFromText("a job", owner, "TELEGRAM");
    parsed = parsedJob("Text Partial");
    await createOpportunityFromText("a job", owner);

    assert.deepEqual(await read(owner, "Text Full"), savedFacts());
    assert.deepEqual(await read(owner, "Text Partial"), { ...textFacts, location: "Saved HQ" });
  });

  test("text: the placeholder company collects no details", async () => {
    parsed = parsedJob(null);
    await createOpportunityFromText("a job", owner);
    assert.deepEqual(await read(owner, "Unknown company"), noFacts());
  });
});

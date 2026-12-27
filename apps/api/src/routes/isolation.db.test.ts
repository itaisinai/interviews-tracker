/**
 * Per-user isolation against a real Postgres database.
 * Run with ISOLATION_TEST_DATABASE_URL pointing at a migrated local *_test database.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before, describe } from "node:test";

import { prisma } from "../lib/prisma.js";
import { companyResearchJobService } from "../services/background-jobs/company-research-job-service.js";
import { getInteractionDetails } from "../services/telegram/tools/get-interaction-details.js";
import { callAs, stubOutboundFetch, useIsolationDatabase } from "../test-support/isolation.js";

import { interactionsRouter } from "./interactions.js";
import { opportunitiesRouter } from "./opportunities.js";
import { peopleRouter } from "./people.js";

const enabled = useIsolationDatabase();

describe("per-user isolation (database)", { skip: !enabled }, () => {
  const run = randomUUID().slice(0, 8);
  const a = `a-${run}@example.test`;
  const b = `b-${run}@example.test`;
  const owners = [a, b];
  const sharedSlug = `shared-${run}`;
  let fetchCalls: ReturnType<typeof stubOutboundFetch>;

  async function seed(ownerEmail: string, tag: string) {
    const company = await prisma.company.create({
      data: { ownerEmail, name: "Acme", searchName: "acme", slug: `acme-${run}`, location: `${tag} HQ` },
    });
    const opportunity = await prisma.jobOpportunity.create({
      data: {
        ownerEmail,
        slug: sharedSlug,
        companyId: company.id,
        roleTitle: "Engineer",
        pipelineType: "POTENTIAL",
        status: "RESEARCH_LEAD",
      },
    });
    const person = await prisma.person.create({
      data: {
        ownerEmail,
        slug: `contact-${run}`,
        name: `${tag} contact`,
        email: `${tag}-${run}@contact.test`,
        companyId: company.id,
        research: { create: { experience: [{ company: "Old", positions: [{ title: "Dev" }] }] } },
      },
    });
    const interaction = await prisma.interaction.create({
      data: {
        ownerEmail,
        slug: `call-${run}`,
        jobOpportunityId: opportunity.id,
        date: new Date("2030-01-01T10:00:00Z"),
        type: "Intro call",
        status: "SCHEDULED",
        notes: `${tag} secret notes`,
      },
    });
    const email = await prisma.interactionEmail.create({
      data: { interactionId: interaction.id, gmailMessageId: `gmail-${tag}-${run}` },
    });
    return { company, opportunity, person, interaction, email };
  }

  let A: Awaited<ReturnType<typeof seed>>;
  let B: Awaited<ReturnType<typeof seed>>;

  /** Everything A owns, to prove B's requests changed nothing. */
  function snapshotA() {
    return prisma.$transaction([
      prisma.company.findMany({ where: { ownerEmail: a }, orderBy: { id: "asc" } }),
      prisma.jobOpportunity.findMany({ where: { ownerEmail: a }, orderBy: { id: "asc" } }),
      prisma.person.findMany({ where: { ownerEmail: a }, include: { research: true }, orderBy: { id: "asc" } }),
      prisma.interaction.findMany({
        where: { ownerEmail: a },
        include: { attachedEmails: true },
        orderBy: { id: "asc" },
      }),
    ]);
  }

  before(async () => {
    fetchCalls = stubOutboundFetch();
    companyResearchJobService.enqueue = () => {};
    A = await seed(a, "a");
    B = await seed(b, "b");
  });

  after(async () => {
    const where = { ownerEmail: { in: owners } };
    await prisma.jobOpportunity.deleteMany({ where });
    await prisma.person.deleteMany({ where });
    await prisma.company.deleteMany({ where });
    await prisma.$disconnect();
  });

  test("contacts are scoped to the caller", async () => {
    // A contact of B that points at A's company must not appear for A.
    const stray = await prisma.person.create({
      data: { ownerEmail: b, slug: `stray-${run}`, name: "stray", companyId: A.company.id },
    });
    const get = (user: string, id: string) => callAs(opportunitiesRouter, user, "GET", `/${id}/contacts`);
    const names = (response: { body: Array<{ name: string }> }) => response.body.map((p) => p.name);

    assert.equal((await get(b, A.opportunity.id)).status, 404);
    assert.deepEqual(names(await get(b, sharedSlug)), ["b contact"]);
    assert.deepEqual(names(await get(a, sharedSlug)), ["a contact"]);
    assert.deepEqual(names(await get(a, A.opportunity.id)), ["a contact"]);
    await prisma.person.delete({ where: { id: stray.id } });
  });

  test("a person is readable only by its owner", async () => {
    assert.equal((await callAs(peopleRouter, b, "GET", `/${A.person.id}`)).status, 404);
    assert.equal((await callAs(peopleRouter, b, "GET", `/contact-${run}`)).body.name, "b contact");
    assert.equal((await callAs(peopleRouter, a, "GET", `/${A.person.id}`)).body.name, "a contact");
    assert.equal((await callAs(peopleRouter, a, "GET", `/contact-${run}`)).body.name, "a contact");
  });

  const companyOf = async (id: string) => (await prisma.person.findUniqueOrThrow({ where: { id } })).companyId;
  const countCompanies = () => prisma.company.count({ where: { ownerEmail: { in: owners } } });

  test("PUT /people keeps an existing company and creates no other", async () => {
    const companies = await countCompanies();
    for (const company of [`Acme Inc. ${run}`, `Initech ${run}`]) {
      const response = await callAs(peopleRouter, a, "PUT", `/${A.person.id}`, { company, title: "Lead" });
      assert.equal(response.status, 200);
      assert.equal(await companyOf(A.person.id), A.company.id, company);
    }
    assert.equal(await countCompanies(), companies);
    assert.equal((await prisma.person.findUniqueOrThrow({ where: { id: A.person.id } })).title, "Lead");
  });

  test("PUT /people links a person without a company to the caller's own", async () => {
    const unlink = () => prisma.person.update({ where: { id: A.person.id }, data: { companyId: null } });

    await unlink();
    const linked = await callAs(peopleRouter, a, "PUT", `/${A.person.id}`, { company: "Acme" });
    assert.equal(linked.status, 200);
    assert.equal(await companyOf(A.person.id), A.company.id);

    await unlink();
    const created = await callAs(peopleRouter, a, "PUT", `/${A.person.id}`, { company: `Globex ${run}` });
    assert.equal(created.status, 200);
    const globex = await prisma.company.findUniqueOrThrow({ where: { id: (await companyOf(A.person.id))! } });
    assert.equal(globex.ownerEmail, a);
  });

  test("apply-job-update moves a person to the caller's own company", async () => {
    const other = await prisma.company.create({ data: { ownerEmail: a, name: `Hooli ${run}`, slug: `hooli-${run}` } });
    await prisma.person.update({ where: { id: A.person.id }, data: { companyId: other.id } });

    const timeline = [{ company: "Acme", positions: [{ title: "CTO" }] }];
    const applied = await callAs(peopleRouter, a, "POST", `/${A.person.id}/apply-job-update`, {
      updatedTimeline: timeline,
    });
    assert.equal(applied.status, 200);
    const person = await prisma.person.findUniqueOrThrow({
      where: { id: A.person.id },
      include: { research: true },
    });
    assert.equal(person.companyId, A.company.id);
    assert.equal(person.title, "CTO");
    assert.deepEqual(person.research?.experience, timeline);

    const beforeB = await snapshotA();
    assert.equal((await callAs(peopleRouter, b, "PUT", `/${A.person.id}`, { company: "Acme" })).status, 404);
    assert.deepEqual(await snapshotA(), beforeB);
  });

  test("a foreign companyId is rejected before any write", async () => {
    const beforeA = await snapshotA();
    const countB = () => prisma.jobOpportunity.count({ where: { ownerEmail: b } });
    const opportunitiesBefore = await countB();
    const base = { roleTitle: "Intruder", pipelineType: "POTENTIAL", status: "RESEARCH_LEAD" };

    for (const extra of [{}, { location: "Moved by B" }]) {
      const response = await callAs(opportunitiesRouter, b, "POST", "/", {
        ...base,
        ...extra,
        companyId: A.company.id,
      });
      assert.equal(response.status, 404, JSON.stringify(response.body));
    }
    const update = await callAs(opportunitiesRouter, b, "PUT", `/${B.opportunity.id}`, {
      companyId: A.company.id,
      notes: "should not be saved",
    });
    assert.equal(update.status, 404);
    assert.equal((await prisma.jobOpportunity.findUniqueOrThrow({ where: { id: B.opportunity.id } })).notes, null);
    assert.equal(await countB(), opportunitiesBefore);
    assert.deepEqual(await snapshotA(), beforeA);
  });

  test("the owner can still use their own companyId and update their opportunity", async () => {
    const response = await callAs(opportunitiesRouter, a, "POST", "/", {
      roleTitle: "Second role",
      pipelineType: "POTENTIAL",
      status: "RESEARCH_LEAD",
      companyId: A.company.id,
      location: "New a HQ",
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    // A saved company fact is never replaced by creating an opportunity
    assert.equal(response.body.company.location, "a HQ");
    const update = await callAs(opportunitiesRouter, a, "PUT", `/${A.opportunity.id}`, {
      companyId: A.company.id,
      notes: "mine",
    });
    assert.equal(update.status, 200);
    assert.equal(update.body.notes, "mine");
  });

  test("POST /people accepts only the caller's jobOpportunityId", async () => {
    const beforeA = await snapshotA();
    const loose = await prisma.person.create({
      data: { ownerEmail: b, slug: `loose-${run}`, name: "loose", email: `loose-${run}@contact.test` },
    });
    const post = (user: string, body: object) => callAs(peopleRouter, user, "POST", "/", body);

    for (const body of [
      { name: "new person", jobOpportunityId: A.opportunity.id },
      { name: "loose", email: loose.email, jobOpportunityId: A.opportunity.id },
    ]) {
      assert.equal((await post(b, body)).status, 404);
    }
    assert.equal(await prisma.person.count({ where: { ownerEmail: b, name: "new person" } }), 0);
    assert.equal((await prisma.person.findUniqueOrThrow({ where: { id: loose.id } })).companyId, null);
    assert.deepEqual(await snapshotA(), beforeA);

    assert.equal(
      (await post(b, { name: "loose", email: loose.email, jobOpportunityId: B.opportunity.id })).status,
      200
    );
    assert.equal((await prisma.person.findUniqueOrThrow({ where: { id: loose.id } })).companyId, B.company.id);
  });

  test("interaction details are scoped to the caller", async () => {
    const stray = await prisma.person.create({
      data: { ownerEmail: b, slug: `stray2-${run}`, name: "stray", companyId: A.company.id },
    });
    assert.equal(await getInteractionDetails(A.interaction.id, b), null);
    const details = await getInteractionDetails(A.interaction.id, a);
    assert.equal(details?.notes, "a secret notes");
    assert.ok(!details.participants.some((p) => p.name === "stray"));
    await prisma.person.delete({ where: { id: stray.id } });
  });

  test("an email can only be removed through its own interaction", async () => {
    const beforeA = await snapshotA();
    const remove = (user: string, interactionId: string, emailId: string) =>
      callAs(interactionsRouter, user, "DELETE", `/${interactionId}/emails/${emailId}`);

    assert.equal((await remove(b, B.interaction.id, A.email.id)).status, 404);
    assert.deepEqual(await snapshotA(), beforeA);
    assert.deepEqual(fetchCalls, []);

    assert.equal((await remove(a, A.interaction.id, A.email.id)).status, 204);
    assert.equal(await prisma.interactionEmail.count({ where: { id: A.email.id } }), 0);
  });
});

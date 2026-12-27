import type { Request } from "express";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { prisma } from "../lib/prisma.js";
import { telegramRouter } from "../routes/telegram.js";
import { companyResearchJobService } from "../services/background-jobs/company-research-job-service.js";
import { callAs, stubOutboundFetch } from "../test-support/isolation.js";

import { createOpportunityFromWebhookHandler } from "./webhooks-controller.js";

process.env.DATABASE_URL = "postgresql://x:x@127.0.0.1:1/x";
process.env.NODE_ENV = "test";
process.env.AI_PROVIDER = "openai";
process.env.OPENAI_API_KEY = "test-key";

const owner = `owner-${randomUUID()}@example.test`;
const userB = `b-${randomUUID()}@example.test`;
process.env.ALLOWED_EMAIL = owner;

const writes: Array<{ model?: string; action: string; args: any }> = [];
prisma.$use(async (params) => {
  writes.push({ model: params.model, action: params.action, args: params.args });
  if (params.action === "findMany") return [];
  if (params.model === "Company") {
    // The lookup by name finds nothing; the lookup by id finds the company just created
    return params.action === "findFirst" && !params.args.where.id ? null : { id: "company-1", name: "Acme" };
  }
  if (params.action === "create") return { id: "opp-1", slug: "acme", company: { name: "Acme" }, interactions: [] };
  return null;
});

const enqueued: string[] = [];
companyResearchJobService.enqueue = (input) => void enqueued.push(input.ownerEmail);

const parsedJob = {
  companyName: "Acme",
  product: null,
  roleTitle: "Engineer",
  pipelineType: null,
  status: null,
  company: {
    employees: null,
    stage: null,
    domains: [],
    workModel: null,
    location: null,
    funding: null,
    customersTraction: null,
    companyDescription: null,
    productDescription: null,
  },
  role: {
    techStack: [],
    backendFrontendSplit: null,
    responsibilities: [],
    requirements: [],
    niceToHave: [],
    compensation: null,
  },
  process: { knownNextInteraction: null, knownContact: null, suggestedNextStep: null },
  rawImportantNotes: [],
};

let intent: "QUERY" | "CREATE_OPPORTUNITY" = "QUERY";
let queryTurn = 0;
const reply = (message: object) => ({ choices: [{ message }] });
const json = (value: object) => reply({ content: JSON.stringify(value) });

stubOutboundFetch((url, body) => {
  if (url !== "https://api.openai.com/v1/chat/completions") return undefined;
  const schema = body.response_format?.json_schema?.name;
  if (schema === "classify_message_intent") return json({ intent, confidence: 1, reasoning: "test" });
  if (schema === "parsed_job_description") return json(parsedJob);
  if (schema === "answer_opportunity_query") {
    return json({ answer: "ok", needsClarification: false, clarificationQuestion: null, relevantOpportunities: [] });
  }
  queryTurn += 1;
  if (queryTurn > 1) return reply({ content: "ok" });
  const toolCall = (name: string, args: object) => ({
    id: name,
    type: "function",
    function: { name, arguments: JSON.stringify(args) },
  });
  return reply({
    tool_calls: [
      toolCall("getNextInteractions", {}),
      toolCall("getOpportunitiesByStatus", {}),
      toolCall("searchOpportunities", { companyName: "Acme" }),
      toolCall("getNextInteractionForCompany", { companyName: "Acme" }),
      toolCall("getInteractionDetails", { interactionId: "interaction-of-someone-else" }),
    ],
  });
});

/** Every call must filter (or, for creates, write) by the owner itself, not only somewhere nested. */
function assertAllScopedTo(email: string, expectedCalls: string[]) {
  // The query answerer swallows tool errors, so also require that each expected lookup happened
  assert.deepEqual(writes.map((call) => `${call.model}.${call.action}`).sort(), [...expectedCalls].sort());
  for (const call of writes) {
    const owner =
      call.action === "create"
        ? call.args.data.ownerEmail
        : (call.args.where.ownerEmail ?? call.args.where.jobOpportunity?.ownerEmail);
    assert.equal(owner, email, `${call.model}.${call.action} is not scoped: ${JSON.stringify(call.args)}`);
  }
}

const creationCalls = [
  "Company.findFirst", // by name
  "Company.findMany", // slug collisions
  "Company.create",
  "Company.findFirst", // by id
  "JobOpportunity.findMany", // slug collisions
  "JobOpportunity.create",
];

test("POST /query answers with the authenticated user's records only", async () => {
  writes.length = 0;
  queryTurn = 0;
  intent = "QUERY";
  const response = await callAs(telegramRouter, userB, "POST", "/query", { text: "what are my processes?" });
  assert.equal(response.body.success, true);
  assertAllScopedTo(userB, [
    "Interaction.findMany", // getNextInteractions
    "JobOpportunity.findMany", // getOpportunitiesByStatus
    "JobOpportunity.findMany", // searchOpportunities
    "Interaction.findFirst", // getNextInteractionForCompany
    "Interaction.findFirst", // getInteractionDetails
  ]);
  const details = writes.find((call) => call.args.where.id === "interaction-of-someone-else");
  assert.equal(details?.args.include.jobOpportunity.select.company.select.contacts.where.ownerEmail, userB);
});

test("POST /query creates the opportunity for the authenticated user", async () => {
  writes.length = 0;
  enqueued.length = 0;
  intent = "CREATE_OPPORTUNITY";
  const response = await callAs(telegramRouter, userB, "POST", "/query", { text: "Engineer at Acme" });
  assert.equal(response.body.success, true);
  assertAllScopedTo(userB, creationCalls);
  assert.deepEqual(enqueued, [userB]);
});

test("webhook creation is still owned by ALLOWED_EMAIL", async () => {
  writes.length = 0;
  enqueued.length = 0;
  await createOpportunityFromWebhookHandler({ body: { text: "Senior engineer role at Acme, remote" } } as Request);
  assertAllScopedTo(owner, creationCalls);
  assert.deepEqual(enqueued, [owner]);
});

import assert from "node:assert/strict";
import test from "node:test";

import { interactionInputSchema } from "./contracts.js";
import { classifyInteractionType } from "./interaction-type.js";

test("classifies a phone call using the interviewer's stated role", () => {
  assert.equal(classifyInteractionType("Phone Call", "Engineering Manager"), "Hiring Manager Interview");
  assert.equal(classifyInteractionType("Phone Interview", "Senior Frontend Developer"), "Hiring Manager Interview");
  assert.equal(classifyInteractionType("Phone Call", "Technical Recruiter"), "Phone Call");
  assert.equal(classifyInteractionType("Phone Call", null), "Phone Call");
  assert.equal(classifyInteractionType("Technical Interview", "Engineering Manager"), "Technical Interview");
});

test("interaction writes classify technical phone calls and accept the explicit type", () => {
  const input = { date: "2026-12-15T11:30:00.000Z", status: "SCHEDULED" };
  const inferred = interactionInputSchema.parse({
    ...input,
    type: "Phone Call",
    personRole: "Senior Software Engineer",
  });
  const explicit = interactionInputSchema.parse({ ...input, type: "Hiring Manager Interview" });
  assert.equal(inferred.type, "Hiring Manager Interview");
  assert.equal(explicit.type, "Hiring Manager Interview");
});

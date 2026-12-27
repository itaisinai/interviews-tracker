import type { ParsedJobDescription } from "@interviews-tracker/ai";

import { opportunityInputSchema } from "../../lib/schemas.js";
import { getAiParserService } from "../ai/ai-parser-service.js";
import { createDomainOption } from "../options/option-catalog-service.js";

import { createOpportunity } from "./opportunity-service.js";

export type OpportunityTextInput = Parameters<typeof createOpportunity>[0];

function joinLines(lines: string[]) {
  return lines
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

export async function buildOpportunityInputFromParsedJobDescription(
  parsed: ParsedJobDescription,
  source: "TELEGRAM" | "CHATBOT" = "CHATBOT"
): Promise<OpportunityTextInput> {
  const domainIds = await Promise.all(
    parsed.company.domains
      .map((label) => label.trim())
      .filter(Boolean)
      .map(async (label) => (await createDomainOption(label)).id)
  );

  // Enhance product description with product/division name if present
  const productDescriptionEnhanced = [
    parsed.product ? `Product/Division: ${parsed.product}` : null,
    parsed.company.productDescription,
  ]
    .filter(Boolean)
    .join("\n\n");

  // The schema strips company facts, so they are added after it validates the opportunity
  const opportunity = opportunityInputSchema.parse({
    companyName: parsed.companyName ?? "Unknown company",
    roleTitle: parsed.roleTitle ?? "Software Engineer",
    pipelineType: parsed.pipelineType ?? "POTENTIAL",
    status: parsed.status ?? "RESEARCH_LEAD",
    referrerOrConnection: parsed.process.knownContact,
    source,
    nextStep: parsed.process.suggestedNextStep,
    notes: joinLines(parsed.rawImportantNotes),
    compensationNotes: parsed.role.compensation,
    domainIds,
  });

  // The placeholder stands for every unnamed company, so it must not collect one job's facts
  if (!parsed.companyName) return opportunity;

  return {
    ...opportunity,
    location: parsed.company.location,
    funding: parsed.company.funding,
    companyDescription: parsed.company.companyDescription,
    productDescription: productDescriptionEnhanced || parsed.company.productDescription,
    customersTraction: parsed.company.customersTraction,
    techStack: parsed.role.techStack.join(", "),
    backendFrontendSplit: parsed.role.backendFrontendSplit,
  };
}

export async function createOpportunityFromText(
  text: string,
  ownerEmail: string,
  source: "TELEGRAM" | "CHATBOT" = "CHATBOT"
) {
  const parsed = await getAiParserService().parseJobDescription(text);
  const input = await buildOpportunityInputFromParsedJobDescription(parsed, source);

  return createOpportunity(input, ownerEmail);
}

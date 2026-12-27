import type { z } from "zod";

import { logger } from "../../lib/logger.js";
import type { opportunityInputSchema } from "../../lib/schemas.js";
import {
  fillEmptyCompanyFields,
  findOrCreateCompanyByName,
  requireOwnedCompanyId,
} from "../../repositories/company-repository.js";
import {
  createOpportunityRecord,
  deleteOpportunityRecord,
  getOpportunityRecord,
  listOpportunityRecords,
  updateOpportunityRecord,
} from "../../repositories/opportunity-repository.js";
import { companyResearchJobService } from "../background-jobs/company-research-job-service.js";

type OpportunityInput = z.infer<typeof opportunityInputSchema>;

export function listOpportunities(ownerEmail: string) {
  return listOpportunityRecords(ownerEmail);
}

export function getOpportunity(id: string, ownerEmail: string) {
  return getOpportunityRecord(id, ownerEmail);
}

export async function createOpportunity(
  input: OpportunityInput & {
    location?: string | null;
    funding?: string | null;
    employeesRangeId?: string | null;
    companyStageId?: string | null;
    companyDescription?: string | null;
    productDescription?: string | null;
    customersTraction?: string | null;
    techStack?: string | null;
    backendFrontendSplit?: string | null;
    companyLinkedinUrl?: string | null;
    companySearchName?: string | null;
  },
  ownerEmail: string
) {
  // Resolve companyId: use provided companyId, or create/find company by name
  let companyId: string;

  if (input.companyId) {
    companyId = await requireOwnedCompanyId(input.companyId, ownerEmail);
    logger.operational("create_opportunity_called", { source: "api", companyId });
  } else if (input.companyName) {
    // Auto-create or find company by name for backward compatibility
    companyId = await findOrCreateCompanyByName(input.companyName, ownerEmail);
    logger.operational("create_opportunity_called", {
      source: "api",
      companyName: input.companyName,
      autoCreatedCompanyId: companyId,
    });
  } else {
    throw new Error("Either companyId or companyName must be provided");
  }

  // Company facts that came with the opportunity only fill what the company does not have yet
  const {
    location,
    funding,
    employeesRangeId,
    companyStageId,
    companyDescription,
    productDescription,
    customersTraction,
    techStack,
    backendFrontendSplit,
    companyLinkedinUrl,
    companySearchName,
    ...opportunityInput
  } = input;

  const filled = await fillEmptyCompanyFields(
    companyId,
    {
      location,
      funding,
      employeesRangeId,
      companyStageId,
      description: companyDescription,
      productDescription,
      customersTraction,
      techStack,
      backendFrontendSplit,
      linkedinUrl: companyLinkedinUrl,
      searchName: companySearchName,
    },
    ownerEmail
  );
  if (filled) logger.operational("company_enriched_from_opportunity_creation", { companyId });

  logger.operational("create_opportunity_started", { companyId });
  const opportunity = await createOpportunityRecord(opportunityInput, ownerEmail, companyId);
  logger.operational("create_opportunity_completed", {
    opportunityId: opportunity.id,
    companyId,
    companyName: opportunity.company.name,
  });
  companyResearchJobService.enqueue({
    companyId,
    companyName: opportunity.company.name,
    opportunityId: opportunity.id,
    roleTitle: opportunity.roleTitle,
    ownerEmail,
  });
  return opportunity;
}

export async function updateOpportunity(id: string, input: Partial<OpportunityInput>, ownerEmail: string) {
  // Handle company change if companyName provided (optional for partial updates)
  let companyId: string | undefined;

  const suppliedCompanyId = input.companyId ? await requireOwnedCompanyId(input.companyId, ownerEmail) : undefined;

  if (input.companyName) {
    companyId = await findOrCreateCompanyByName(input.companyName, ownerEmail);
  } else {
    companyId = suppliedCompanyId;
  }

  const opportunity = await updateOpportunityRecord(id, input, ownerEmail, companyId);
  logger.operational("opportunity_updated", {
    opportunityId: id,
    companyId: opportunity.company.id,
    companyName: opportunity.company.name,
  });
  return opportunity;
}

export function deleteOpportunity(id: string, ownerEmail: string) {
  return deleteOpportunityRecord(id, ownerEmail);
}

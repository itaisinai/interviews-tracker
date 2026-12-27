import type { Request } from "express";
import { z } from "zod";

import { createTimer } from "../lib/logger.js";
import { interactionInputSchema, jobStatusSchema, opportunitySourceSchema } from "../lib/schemas.js";
import { requireOwnedCompanyId } from "../repositories/company-repository.js";
import {
  getOpportunityRecord,
  getOpportunitySummaryRecord,
  listFullOpportunityRecords,
  listOpportunityInteractionsRecord,
} from "../repositories/opportunity-repository.js";
import { getAiParserService } from "../services/ai/ai-parser-service.js";
import { isInterviewSchedulingRequest } from "../services/gmail/gmail-message-parser.js";
import {
  hideGmailMessage,
  ignoreGmailMessage,
  listTrackedGmailMessages,
  parseGmailEmailToInteraction,
  restoreHiddenGmailMessage,
  searchGmailMessages,
  syncAttachedGmailInteractionData,
  unignoreGmailMessage,
  unpickGmailMessage,
} from "../services/gmail/gmail-service.js";
import { createInteraction as createInteractionRecord } from "../services/interactions/interaction-service.js";
import {
  createOpportunity,
  deleteOpportunity,
  getOpportunity,
  listOpportunities,
  updateOpportunity,
} from "../services/opportunities/opportunity-service.js";

type AuthenticatedRequest = Request & { auth: { email: string } };

const collectionQuery = z.object({
  search: z.string().optional(),
  status: jobStatusSchema.optional(),
  domainId: z.string().optional(),
  pipeline: z.enum(["POTENTIAL", "ACTIVE_PROCESS", "ARCHIVED"]).optional(),
  sort: z.string().optional(),
});

export function getOpportunityCollection(request: AuthenticatedRequest) {
  const { search, status, domainId, pipeline, sort } = collectionQuery.parse(request.query);
  return listFullOpportunityRecords(
    request.auth.email,
    {
      status: status ?? (pipeline === "ACTIVE_PROCESS" ? { not: "REJECTED" } : undefined),
      pipelineType: pipeline === "ACTIVE_PROCESS" ? undefined : pipeline,
      interactions: pipeline === "ACTIVE_PROCESS" ? { some: {} } : pipeline === "POTENTIAL" ? { none: {} } : undefined,
      domains: domainId ? { some: { domainId } } : undefined,
      OR: search
        ? [
            { company: { name: { contains: search, mode: "insensitive" } } },
            { roleTitle: { contains: search, mode: "insensitive" } },
          ]
        : undefined,
    },
    sort === "nextInteraction" ? { interactions: { _count: "desc" } } : { updatedAt: "desc" }
  );
}

export function listOpportunitiesHandler(request: AuthenticatedRequest) {
  return listOpportunities(request.auth.email);
}

export function createOpportunityHandler(request: AuthenticatedRequest) {
  // Parse with extended schema that allows company enrichment fields
  // We need to manually define the schema since opportunityInputSchema uses .refine() which doesn't support .extend()
  const extendedSchema = z
    .object({
      companyId: z.string().min(1).optional(),
      companyName: z.string().min(1).optional(),
      roleTitle: z.string().min(1),
      pipelineType: z.enum(["POTENTIAL", "ACTIVE_PROCESS", "ARCHIVED"]),
      status: z.string(),
      referrerOrConnection: z.string().nullish(),
      source: z.string().nullish(),
      jobUrl: z.string().nullish(),
      linkedinUrl: z.string().url().nullish(),
      linkedinJobId: z.string().nullish(),
      sourceUrl: z.string().url().nullish(),
      nextStep: z.string().nullish(),
      notes: z.string().nullish(),
      workModelId: z.string().nullish(),
      compensationNotes: z.string().nullish(),
      domainIds: z.array(z.string()).default([]),
      // Company enrichment fields (these will be used to update the company entity)
      location: z.string().nullish(),
      funding: z.string().nullish(),
      employeesRangeId: z.string().nullish(),
      companyStageId: z.string().nullish(),
      companyDescription: z.string().nullish(),
      productDescription: z.string().nullish(),
      customersTraction: z.string().nullish(),
      techStack: z.string().nullish(),
      backendFrontendSplit: z.string().nullish(),
    })
    .refine((data) => data.companyId || data.companyName, {
      message: "Either companyId or companyName must be provided",
      path: ["companyId"],
    });

  const input = extendedSchema.parse(request.body) as any;
  return createOpportunity(input, request.auth.email);
}

export function getOpportunityHandler(request: AuthenticatedRequest) {
  return getOpportunity(request.params.slugOrId, request.auth.email);
}

export async function updateOpportunityHandler(request: AuthenticatedRequest) {
  // Support partial updates (PATCH-style)
  // Don't validate companyId/companyName requirement for updates - repository will use existing
  const partialSchema = z.object({
    roleTitle: z.string().min(1).optional(),
    pipelineType: z.enum(["POTENTIAL", "ACTIVE_PROCESS", "ARCHIVED"]).optional(),
    status: jobStatusSchema.optional(),
    referrerOrConnection: z.string().nullish(),
    source: opportunitySourceSchema.nullish(),
    jobUrl: z.string().nullish(),
    linkedinUrl: z.string().url().nullish(),
    linkedinJobId: z.string().nullish(),
    sourceUrl: z.string().url().nullish(),
    nextStep: z.string().nullish(),
    notes: z.string().nullish(),
    workModelId: z.string().nullish(),
    compensationNotes: z.string().nullish(),
    domainIds: z.array(z.string()).optional(),
  });

  const input = partialSchema.parse(request.body);

  // companyId is not an updatable field here (the schema drops it), but a foreign one is still refused
  const { companyId } = z.object({ companyId: z.string().nullish() }).parse(request.body);
  if (companyId) await requireOwnedCompanyId(companyId, request.auth.email);

  return updateOpportunity(request.params.slugOrId, input, request.auth.email);
}

export function deleteOpportunityHandler(request: AuthenticatedRequest) {
  return deleteOpportunity(request.params.slugOrId, request.auth.email);
}

export function listOpportunityInteractionsHandler(request: AuthenticatedRequest) {
  return listOpportunityInteractionsRecord(request.params.slugOrId, request.auth.email);
}

export async function createOpportunityInteractionHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);
  if (!opportunity) return null;
  const input = interactionInputSchema.parse(request.body);
  const { gmailMessageIds } = z.object({ gmailMessageIds: z.array(z.string().min(1)).optional() }).parse(request.body);
  return createInteractionRecord({ ...input, jobOpportunityId: opportunity.id }, request.auth.email, gmailMessageIds);
}

export async function searchOpportunityGmailHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  const timer = createTimer("gmail", "search opportunity emails", { company: opportunity.company.name });
  const result = await searchGmailMessages({
    companyId: opportunity.company.id,
    auth0Email: request.auth.email,
    jobOpportunityId: opportunity.id,
    companyName: opportunity.company.name,
    companySearchName: opportunity.company.searchName,
    roleTitle: opportunity.roleTitle,
    companyDomains: opportunity.domains.map((item) => item.domain.label),
  });
  timer.end({ candidates: result.candidates.length });
  return result;
}

export async function listTrackedOpportunityGmailMessagesHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  return listTrackedGmailMessages({
    companyId: opportunity.company.id,
    auth0Email: request.auth.email,
    jobOpportunityId: opportunity.id,
  });
}

export async function parseOpportunityGmailEmailHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  // Support both single messageId and array of messageIds
  const body = z
    .union([z.object({ messageId: z.string().min(1) }), z.object({ messageIds: z.array(z.string().min(1)).min(1) })])
    .parse(request.body);

  const messageIds = "messageIds" in body ? body.messageIds : [body.messageId];

  const timer = createTimer("gmail", "parse opportunity email", {
    company: opportunity.company.name,
    messageIds: messageIds.join(","),
    count: messageIds.length,
  });

  // Parse all emails and merge their data
  const parsedResults = await Promise.all(
    messageIds.map((messageId) =>
      parseGmailEmailToInteraction({
        auth0Email: request.auth.email,
        companyName: opportunity.company.name,
        roleTitle: opportunity.roleTitle,
        messageId,
        jobOpportunityId: opportunity.id,
      })
    )
  );

  // If only one email, return it with the message ID list
  if (parsedResults.length === 1) {
    timer.end({ company: opportunity.company.name, count: 1 });
    return {
      ...parsedResults[0],
      allGmailMessageIds: messageIds,
    };
  }

  // Merge the parsed interactions into one
  // Strategy: take the most complete data from all emails
  // Collect all Gmail message IDs from all parsed results
  const isBooking = (result: (typeof parsedResults)[number]) =>
    isInterviewSchedulingRequest(result.email, result.analysis.dateSource);

  // Prefer the actual event when a user selects both a scheduling email and its confirmation.
  const primaryIndex = parsedResults.findIndex((result) => result.analysis.dateSource !== "header");
  const orderedResults =
    primaryIndex > 0 && isBooking(parsedResults[0])
      ? [parsedResults[primaryIndex], ...parsedResults.filter((_, index) => index !== primaryIndex)]
      : parsedResults;
  const mergedInteraction = orderedResults.reduce((merged, current) => {
    // Merge personName lists (comma-separated)
    const mergedPersonNames = new Set(
      [
        ...(merged.interaction.personName?.split(",").map((n) => n.trim()) || []),
        ...(current.interaction.personName?.split(",").map((n) => n.trim()) || []),
      ].filter(Boolean)
    );

    // Merge personRole lists (comma-separated)
    const mergedPersonRoles = new Set(
      [
        ...(merged.interaction.personRole?.split(",").map((r) => r.trim()) || []),
        ...(current.interaction.personRole?.split(",").map((r) => r.trim()) || []),
      ].filter(Boolean)
    );

    return {
      interaction: {
        ...merged.interaction,
        // Keep the earliest date or first non-null date
        date: merged.interaction.date || current.interaction.date,
        // Keep the latest endDate or first non-null endDate
        endDate: merged.interaction.endDate || current.interaction.endDate,
        // Prefer non-null/non-empty values
        type: merged.interaction.type || current.interaction.type,
        stage: merged.interaction.stage || current.interaction.stage,
        status: merged.interaction.status || current.interaction.status,
        // Merge all participant names
        personName: mergedPersonNames.size > 0 ? Array.from(mergedPersonNames).join(", ") : null,
        // Merge all participant roles
        personRole: mergedPersonRoles.size > 0 ? Array.from(mergedPersonRoles).join(", ") : null,
        meetingLink: merged.interaction.meetingLink || current.interaction.meetingLink,
        // Concatenate notes/agendas if both exist
        notes: [merged.interaction.notes, current.interaction.notes].filter(Boolean).join("\n\n") || null,
        agenda: [merged.interaction.agenda, current.interaction.agenda].filter(Boolean).join("\n\n") || null,
        // Keep first non-null outcome/followUp
        outcome: merged.interaction.outcome || current.interaction.outcome,
        followUp:
          primaryIndex >= 0 && isBooking(current)
            ? merged.interaction.followUp
            : merged.interaction.followUp || current.interaction.followUp,
        // Use the first Gmail message ID (primary)
        gmailMessageId: orderedResults[0].interaction.gmailMessageId,
      },
      // Also pass through the email metadata from the first result
      email: merged.email || current.email,
      analysis: merged.analysis || current.analysis,
    };
  });

  timer.end({ company: opportunity.company.name, count: messageIds.length });

  // Return the merged interaction along with the list of all message IDs
  return {
    ...mergedInteraction,
    allGmailMessageIds: messageIds,
  };
}

export async function syncOpportunityAttachedGmailDataHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  const result = await syncAttachedGmailInteractionData({
    auth0Email: request.auth?.email ?? "",
    jobOpportunityId: opportunity.id,
  });
  return result;
}

export async function hideOpportunityGmailMessageHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  const { messageId } = z.object({ messageId: z.string().min(1) }).parse(request.params);
  await hideGmailMessage({
    auth0Email: request.auth.email,
    messageId,
    jobOpportunityId: opportunity.id,
  });

  return { ok: true };
}

export async function restoreOpportunityGmailMessageHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  const { messageId } = z.object({ messageId: z.string().min(1) }).parse(request.params);
  await restoreHiddenGmailMessage({
    auth0Email: request.auth.email,
    messageId,
    jobOpportunityId: opportunity.id,
  });

  return { ok: true };
}

export async function unpickOpportunityGmailMessageHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  const { messageId } = z.object({ messageId: z.string().min(1) }).parse(request.params);
  await unpickGmailMessage({
    auth0Email: request.auth.email,
    messageId,
    jobOpportunityId: opportunity.id,
  });

  return { ok: true };
}

export async function ignoreOpportunityGmailMessageHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  const { messageId } = z.object({ messageId: z.string().min(1) }).parse(request.params);
  await ignoreGmailMessage({
    auth0Email: request.auth.email,
    messageId,
    jobOpportunityId: opportunity.id,
  });

  return { ok: true };
}

export async function unignoreOpportunityGmailMessageHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunitySummaryRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  const { messageId } = z.object({ messageId: z.string().min(1) }).parse(request.params);
  await unignoreGmailMessage({
    auth0Email: request.auth.email,
    messageId,
  });

  return { ok: true };
}

export async function parseOpportunityInteractionTextHandler(request: AuthenticatedRequest) {
  const opportunity = await getOpportunityRecord(request.params.slugOrId, request.auth.email);

  if (!opportunity) {
    return null;
  }

  const { text } = z.object({ text: z.string().min(20) }).parse(request.body);
  const timer = createTimer("ai", "parse opportunity interaction text", {
    company: opportunity.company.name,
    role: opportunity.roleTitle,
  });
  const result = await getAiParserService().parseInteractionText({
    companyName: opportunity.company.name,
    roleTitle: opportunity.roleTitle,
    opportunityContext: `Status: ${opportunity.status} · Pipeline: ${opportunity.pipelineType} · Next step: ${opportunity.nextStep ?? "None"}${opportunity.notes ? ` · Notes: ${opportunity.notes}` : ""}`,
    text,
    nowIso: new Date().toISOString(),
  });
  timer.end({ company: opportunity.company.name });
  return { interaction: result };
}

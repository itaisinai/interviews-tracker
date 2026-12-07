import type { z } from "zod";

import { logger } from "../../lib/logger.js";
import type { interactionInputSchema } from "../../lib/schemas.js";
import { promoteOverdueInteractionStatusForRead } from "../../repositories/interaction-read-normalizer.js";
import {
  createInteractionRecord,
  deleteInteractionRecord,
  listInteractionRecords,
  updateInteractionRecord,
} from "../../repositories/interaction-repository.js";
import { syncOpportunityStatusRecord } from "../../repositories/opportunity-repository.js";
import { getAccessTokenForEmail } from "../gmail/gmail-auth.js";
import { unmarkUsedGmailMessageState } from "../gmail/gmail-service.js";

import { createExtractedData, fetchAndParseGmailMessage } from "./email-fetch-utils.js";

type InteractionInput = z.infer<typeof interactionInputSchema>;

export function listInteractions(ownerEmail: string) {
  return listInteractionRecords(ownerEmail);
}

export async function createInteraction(
  input: InteractionInput & { jobOpportunityId: string },
  ownerEmail: string,
  gmailMessageIds: string[] = []
) {
  const attachments = [];
  if (gmailMessageIds.length) {
    const access = await getAccessTokenForEmail(ownerEmail);
    if (!access) throw new Error("Gmail is not connected.");
    for (const gmailMessageId of new Set(gmailMessageIds)) {
      const parsed = await fetchAndParseGmailMessage(gmailMessageId, access);
      attachments.push({
        gmailMessageId,
        subject: parsed.structured.subject,
        from: parsed.structured.fromRaw,
        receivedDate: new Date(parsed.structured.internalDate),
        extractedData: createExtractedData(parsed),
      });
    }
  }
  const interaction = await createInteractionRecord(input, ownerEmail, attachments);
  logger.operational("interaction_added", { opportunityId: input.jobOpportunityId, interactionId: interaction.id });
  await syncOpportunityStatusRecord(input.jobOpportunityId, ownerEmail);
  return promoteOverdueInteractionStatusForRead(interaction);
}

export async function updateInteraction(id: string, input: InteractionInput, ownerEmail: string) {
  const interaction = await updateInteractionRecord(id, input, ownerEmail);
  await syncOpportunityStatusRecord(interaction.jobOpportunityId, ownerEmail);
  return promoteOverdueInteractionStatusForRead(interaction);
}

export async function deleteInteraction(id: string, ownerEmail: string, input?: { auth0Email?: string | null }) {
  const interaction = await deleteInteractionRecord(id, ownerEmail);
  if (interaction.gmailMessageId && input?.auth0Email) {
    await unmarkUsedGmailMessageState({
      auth0Email: input.auth0Email,
      messageId: interaction.gmailMessageId,
      jobOpportunityId: interaction.jobOpportunityId,
    });
  }
  logger.operational("interaction_deleted", {
    opportunityId: interaction.jobOpportunityId,
    interactionId: interaction.id,
  });
  await syncOpportunityStatusRecord(interaction.jobOpportunityId, ownerEmail);
  return interaction;
}

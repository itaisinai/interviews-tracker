import { z } from "zod";

import { classifyInteractionDraft, interactionStatusSchema, interactionTypeSchema } from "@interviews-tracker/core";

export const interactionDraftSchema = z
  .object({
    date: z.string().min(1),
    endDate: z.string().min(1).nullish(),
    type: interactionTypeSchema,
    stage: z.string().nullish(),
    status: interactionStatusSchema,
    personName: z.string().nullable(),
    personRole: z.string().nullable(),
    agenda: z.string().nullable(),
    meetingLink: z.string().url().nullish(),
    gmailMessageId: z.string().min(1).nullish(),
    notes: z.string().nullable(),
    outcome: z.string().nullable(),
    followUp: z.string().nullable(),
  })
  .transform(classifyInteractionDraft);

export type InteractionDraft = z.infer<typeof interactionDraftSchema>;

export const gmailInteractionDraftSchema = interactionDraftSchema;

import type { Prisma } from "@prisma/client";

import { prisma } from "../../lib/prisma.js";

import { getAccessTokenForEmail } from "./gmail-auth.js";
import { fetchJson } from "./gmail-http.js";
import { sortGmailSearchCandidatesByDate } from "./gmail-message-parser.js";
import { type GmailMessageResponse, mapMessageCandidate } from "./gmail-message-utils.js";

export type GmailTrackedMessage = {
  id: string;
  subject: string;
  date: string;
};

function buildOpportunityScopedGmailMessageStateWhere(jobOpportunityId?: string | null) {
  if (!jobOpportunityId) {
    return {};
  }

  // A legacy row without an opportunity is global/ambiguous. Including it here made
  // an email ignored for one company appear ignored (and suppressed) for every
  // company. Keep opportunity searches strictly scoped; legacy rows remain
  // available through the all-ignored view.
  return { jobOpportunityId } satisfies Prisma.GmailMessageStateWhereInput;
}

type CompanyGmailScope = { auth0Email: string; companyId: string; jobOpportunityId: string };

export async function getOpportunityMessageStates(input: CompanyGmailScope) {
  const opportunities = await prisma.jobOpportunity.findMany({
    where: { ownerEmail: input.auth0Email, companyId: input.companyId },
    select: { id: true },
  });
  const jobOpportunityId = { in: opportunities.map((opportunity) => opportunity.id) };
  const [states, interactions] = await Promise.all([
    prisma.gmailMessageState.findMany({
      where: {
        auth0Email: input.auth0Email,
        jobOpportunityId,
        OR: [{ status: { not: "HIDDEN" } }, { jobOpportunityId: input.jobOpportunityId }],
      },
      select: { messageId: true, status: true },
    }),
    prisma.interaction.findMany({
      where: { ownerEmail: input.auth0Email, jobOpportunityId },
      select: { gmailMessageId: true, attachedEmails: { select: { gmailMessageId: true } } },
    }),
  ]);

  const byId = new Map(states.map((state) => [state.messageId, state.status]));
  for (const interaction of interactions) {
    const ids = [interaction.gmailMessageId, ...interaction.attachedEmails.map((email) => email.gmailMessageId)];
    for (const id of ids) {
      if (id && !byId.has(id)) byId.set(id, "USED");
    }
  }
  return [...byId].filter(([, status]) => status !== "UNPICKED").map(([messageId, status]) => ({ messageId, status }));
}

export async function unpickGmailMessage(input: { auth0Email: string; jobOpportunityId: string; messageId: string }) {
  await markGmailMessageState({ ...input, status: "UNPICKED" });
}

async function markGmailMessageState(input: {
  auth0Email: string;
  messageId: string;
  status: "USED" | "HIDDEN" | "IGNORED" | "UNPICKED";
  jobOpportunityId?: string | null;
}) {
  return prisma.gmailMessageState.upsert({
    where: {
      auth0Email_messageId: {
        auth0Email: input.auth0Email,
        messageId: input.messageId,
      },
    },
    create: input,
    update: { status: input.status, jobOpportunityId: input.jobOpportunityId ?? undefined },
  });
}

export async function hideGmailMessage(input: {
  auth0Email: string;
  messageId: string;
  jobOpportunityId?: string | null;
}) {
  await markGmailMessageState({ ...input, status: "HIDDEN" });
}

export async function restoreHiddenGmailMessage(input: {
  auth0Email: string;
  messageId: string;
  jobOpportunityId?: string | null;
}) {
  await prisma.gmailMessageState.deleteMany({
    where: {
      auth0Email: input.auth0Email,
      messageId: input.messageId,
      status: "HIDDEN",
      ...buildOpportunityScopedGmailMessageStateWhere(input.jobOpportunityId),
    },
  });
}

export async function unmarkUsedGmailMessageState(input: {
  auth0Email: string;
  messageId: string;
  jobOpportunityId?: string | null;
}) {
  await prisma.gmailMessageState.deleteMany({
    where: {
      auth0Email: input.auth0Email,
      messageId: input.messageId,
      status: "USED",
      ...buildOpportunityScopedGmailMessageStateWhere(input.jobOpportunityId),
    },
  });
}

export async function ignoreGmailMessage(input: {
  auth0Email: string;
  messageId: string;
  jobOpportunityId?: string | null;
}) {
  await markGmailMessageState({ ...input, status: "IGNORED" });
}

export async function unignoreGmailMessage(input: { auth0Email: string; messageId: string }) {
  await prisma.gmailMessageState.deleteMany({
    where: {
      auth0Email: input.auth0Email,
      messageId: input.messageId,
      status: "IGNORED",
    },
  });
}

export async function listTrackedGmailMessages(input: CompanyGmailScope) {
  const access = await getAccessTokenForEmail(input.auth0Email);

  if (!access) {
    throw new Error("Gmail is not connected.");
  }

  const states = await getOpportunityMessageStates(input);
  const removedEmails: GmailTrackedMessage[] = [];
  const pickedEmails: GmailTrackedMessage[] = [];
  const ignoredEmails: GmailTrackedMessage[] = [];

  for (const state of states) {
    const detailParams = new URLSearchParams();
    detailParams.set("format", "metadata");
    detailParams.append("metadataHeaders", "Subject");
    detailParams.append("metadataHeaders", "Date");

    try {
      const detail = await fetchJson<GmailMessageResponse>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${state.messageId}?${detailParams.toString()}`,
        {
          headers: { Authorization: `Bearer ${access.accessToken}` },
        }
      );
      const candidate = mapMessageCandidate({
        ...detail,
        id: detail.id ?? state.messageId,
      });
      const trackedMessage = {
        id: candidate.id,
        subject: candidate.subject,
        date: candidate.date,
      };

      if (state.status === "HIDDEN") {
        removedEmails.push(trackedMessage);
      } else if (state.status === "IGNORED") {
        ignoredEmails.push(trackedMessage);
      } else {
        pickedEmails.push(trackedMessage);
      }
    } catch {
      // Ignore message metadata fetch failures for deleted/expired mail.
    }
  }

  return {
    removedEmails: sortGmailSearchCandidatesByDate(removedEmails),
    pickedEmails: sortGmailSearchCandidatesByDate(pickedEmails),
    ignoredEmails: sortGmailSearchCandidatesByDate(ignoredEmails),
  };
}

export async function listAllIgnoredGmailMessages(input: { auth0Email: string }) {
  const access = await getAccessTokenForEmail(input.auth0Email);

  if (!access) {
    throw new Error("Gmail is not connected.");
  }

  const states = await prisma.gmailMessageState.findMany({
    where: {
      auth0Email: input.auth0Email,
      status: "IGNORED",
    },
    orderBy: { updatedAt: "desc" },
    select: { messageId: true, jobOpportunityId: true },
  });

  const ignoredEmails: Array<GmailTrackedMessage & { opportunityId: string | null }> = [];

  for (const state of states) {
    const detailParams = new URLSearchParams();
    detailParams.set("format", "metadata");
    detailParams.append("metadataHeaders", "Subject");
    detailParams.append("metadataHeaders", "Date");

    try {
      const detail = await fetchJson<GmailMessageResponse>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${state.messageId}?${detailParams.toString()}`,
        {
          headers: { Authorization: `Bearer ${access.accessToken}` },
        }
      );
      const candidate = mapMessageCandidate({
        ...detail,
        id: detail.id ?? state.messageId,
      });
      ignoredEmails.push({
        id: candidate.id,
        subject: candidate.subject,
        date: candidate.date,
        opportunityId: state.jobOpportunityId,
      });
    } catch {
      // Ignore message metadata fetch failures for deleted/expired mail.
    }
  }

  return sortGmailSearchCandidatesByDate(ignoredEmails);
}

export { buildOpportunityScopedGmailMessageStateWhere };

import { z } from "zod";

import { createTimer, logInfo } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import {
  gmailEmailClassificationSchema,
  gmailEmailExtractionAnalysisSchema,
  gmailInteractionDraftSchema,
} from "../../lib/schemas.js";
import { promoteOverdueInteractionStatusForRead } from "../../repositories/interaction-read-normalizer.js";
import { getAiParserService } from "../ai/ai-parser-service.js";

import { fetchGmailAttachment, getAccessTokenForEmail } from "./gmail-auth.js";
import { fetchJson } from "./gmail-http.js";
import {
  buildCompanySearchVariants,
  buildGmailSearchQueries,
  buildRelatedSenderDomainSearchQueries,
  classifySearchCandidateFallback,
  deriveInteractionFromStructuredEmail,
  isInterviewSchedulingRequest,
  parseStructuredGmailEmail,
  sortGmailSearchCandidatesByDate,
} from "./gmail-message-parser.js";
import { getOpportunityMessageStates } from "./gmail-message-state.js";
import {
  extractPayloadText,
  type GmailListResponse,
  type GmailMessageResponse,
  headerValue,
  mapMessageCandidate,
  senderDomainFromHeader,
} from "./gmail-message-utils.js";
import { hasCompanyParticipant, isSchedulingPlatformDomain } from "./scheduling-platform.js";

export function hasMeaningfulJobRelatedSubject(subject: string) {
  const normalizedSubject = subject.toLowerCase();
  const meaningfulKeywords = [
    "opportunity",
    "position",
    "role",
    "application",
    "applying",
    "offer",
    "interview",
    "assignment",
    "assessment",
    "take-home",
    "challenge",
    "recruiter",
    "hiring",
    "join our team",
    "we're looking for",
  ];

  return meaningfulKeywords.some((keyword) => normalizedSubject.includes(keyword));
}

function subjectPhrase(value: string) {
  return (value.toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? []).join(" ");
}

export function matchesOpportunitySubject(
  subject: string,
  opportunity: { companyName: string; companySearchName?: string | null; roleTitle?: string | null }
) {
  const rolePhrase = (value: string) =>
    subjectPhrase(value)
      .replace(/\bfull stack\b/g, "fullstack")
      .replace(/\bsoftware engineer\b/g, "engineer");
  const role = rolePhrase(opportunity.roleTitle ?? "");
  if (!role || !` ${rolePhrase(subject)} `.includes(` ${role} `)) return false;

  const words = ` ${subjectPhrase(subject)} `;
  return buildCompanySearchVariants(opportunity.companyName, [opportunity.companySearchName]).some((name) => {
    const company = subjectPhrase(name);
    return company.length > 0 && words.includes(` ${company} `);
  });
}

/** Gmail also searches quoted mail, calendar boilerplate and meeting links. Scope the
 * results to the employer before handing any candidates to the classifier or UI. */
export function belongsToOpportunityCompany(
  candidate: { from: string; subject: string; snippet: string },
  opportunity: { companyName: string; companySearchName?: string | null; roleTitle?: string | null }
) {
  const sender = ` ${subjectPhrase(candidate.from)} `;
  const stripMeetingTools = (value: string) => value.replace(/\b(?:Microsoft Teams|Google Meet)\b/gi, " ");
  const subject = stripMeetingTools(candidate.subject);
  if (matchesOpportunitySubject(subject, opportunity)) return true;

  const fields = [subject, stripMeetingTools(candidate.snippet)].map((value) => ` ${subjectPhrase(value)} `);
  return buildCompanySearchVariants(opportunity.companyName, [opportunity.companySearchName]).some((name) => {
    const brand = subjectPhrase(name);
    if (!brand) return false;
    if (sender.includes(` ${brand} `)) return true;
    // Match employer wording in third-party recruiter mail. A product reference
    // such as "join via Microsoft Teams" does not identify the hiring company.
    return fields.some((field) =>
      [
        ` at ${brand} `,
        ` interview with ${brand} `,
        ` ${brand} invitation to interview `,
        ` interview ${brand} `,
        ` on behalf of ${brand} `,
        ` applying to ${brand} `,
        ` application to ${brand} `,
        ` interest in ${brand} `,
        ` ${brand} interview `,
        ` ${brand} recruiting `,
        ` ${brand} careers `,
      ].some((phrase) => field.includes(phrase))
    );
  });
}

export async function searchGmailMessages(input: {
  companyId: string;
  auth0Email: string;
  jobOpportunityId: string;
  companyName: string;
  companySearchName?: string | null;
  roleTitle?: string | null;
  companyDomains?: Array<string | null | undefined>;
}) {
  const access = await getAccessTokenForEmail(input.auth0Email);

  if (!access) {
    throw new Error("Gmail is not connected.");
  }

  const timer = createTimer("gmail", "search emails", { company: input.companyName });
  const queries = buildGmailSearchQueries(
    input.companyName,
    input.roleTitle,
    [input.companySearchName],
    input.companyDomains ?? []
  );
  try {
    const messageMap = new Map<string, GmailMessageResponse & { query: string }>();
    const states = await getOpportunityMessageStates(input);
    const suppressedMessageIds = new Set(states.map((state) => state.messageId));

    const fetchMessagesForQuery = async (query: string) => {
      const listResponse = await fetchJson<GmailListResponse>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?${new URLSearchParams({
          q: query,
          maxResults: "50",
          includeSpamTrash: "false",
        }).toString()}`,
        {
          headers: { Authorization: `Bearer ${access.accessToken}` },
        }
      );

      const listMessages = (listResponse.messages ?? []).filter(
        (message): message is { id: string; threadId?: string } => Boolean(message.id)
      );

      for (const message of listMessages) {
        if (messageMap.has(message.id) || suppressedMessageIds.has(message.id)) {
          continue;
        }

        const detailParams = new URLSearchParams();
        detailParams.set("format", "metadata");
        detailParams.append("metadataHeaders", "Subject");
        detailParams.append("metadataHeaders", "From");
        detailParams.append("metadataHeaders", "Date");
        const detail = await fetchJson<GmailMessageResponse>(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${message.id}?${detailParams.toString()}`,
          {
            headers: { Authorization: `Bearer ${access.accessToken}` },
          }
        );

        messageMap.set(message.id, {
          ...detail,
          threadId: detail.threadId ?? message.threadId ?? "",
          query,
        });
      }
    };

    for (const query of queries) {
      await fetchMessagesForQuery(query);
    }

    const relatedDomainQueries = buildRelatedSenderDomainSearchQueries(
      input.companyName,
      Array.from(messageMap.values()).map((message) =>
        senderDomainFromHeader(headerValue(message.payload?.headers, "From"))
      ),
      [input.companySearchName]
    ).filter((query) => !queries.includes(query));

    for (const query of relatedDomainQueries) {
      await fetchMessagesForQuery(query);
    }

    const executedQueries = [...queries, ...relatedDomainQueries];

    // Booking headers and snippets name only the people, so check the participants in the body.
    const companyBookingIds = new Set<string>();
    for (const [messageId, message] of messageMap) {
      const candidate = mapMessageCandidate(message);
      if (!isSchedulingPlatformDomain(senderDomainFromHeader(candidate.from))) continue;
      if (belongsToOpportunityCompany(candidate, input)) continue;

      const fullMessage = await fetchJson<GmailMessageResponse>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=full`,
        { headers: { Authorization: `Bearer ${access.accessToken}` } }
      );
      if (hasCompanyParticipant(extractPayloadText(fullMessage.payload), input)) companyBookingIds.add(messageId);
    }

    const candidates = Array.from(messageMap.values())
      .map((message) => {
        const candidate = mapMessageCandidate(message);
        const senderDomain = senderDomainFromHeader(candidate.from);
        return {
          ...candidate,
          threadId: candidate.threadId || message.threadId || "",
          senderDomain,
          relevance: classifySearchCandidateFallback({
            messageId: candidate.id,
            companyName: input.companyName,
            companyAliases: [input.companySearchName],
            roleTitle: input.roleTitle ?? null,
            subject: candidate.subject,
            from: candidate.from,
            snippet: candidate.snippet,
            date: candidate.date,
            senderDomain,
            searchQuery: message.query,
          }),
        };
      })
      .filter((candidate) => {
        if (companyBookingIds.has(candidate.id)) return true;
        if (!belongsToOpportunityCompany(candidate, input)) return false;

        // Pre-filter: Remove obvious automated emails before AI classification
        const from = candidate.from.toLowerCase();
        const subject = candidate.subject.toLowerCase();
        const senderDomain = candidate.senderDomain?.toLowerCase() ?? "";

        // Helper: Check if subject has meaningful job-related content
        const hasMeaningfulContent = () => hasMeaningfulJobRelatedSubject(subject);

        // 1. Google Calendar notifications - filter only pure notifications/reminders
        // Allow interview invitations through to AI classification
        if (from.includes("calendar-notification@google.com") || from.includes("calendar@google.com")) {
          // Keep if it looks like an interview invitation
          if (subject.toLowerCase().includes("invitation:") && hasMeaningfulContent()) {
            logInfo("gmail", "kept google calendar interview invitation", {
              company: input.companyName,
              subject: candidate.subject,
              from: candidate.from,
              reason: "calendar invitation with interview content",
            });
            return true;
          }
          // Filter out pure reminders/notifications
          logInfo("gmail", "pre-filtered google calendar notification", {
            company: input.companyName,
            subject: candidate.subject,
            from: candidate.from,
            reason: "google calendar notification without interview content",
          });
          return false;
        }

        // 2. Pure reminder/notification subjects - filter regardless of sender
        if (subject.startsWith("notification:") || subject.startsWith("reminder:") || subject.startsWith("alert:")) {
          logInfo("gmail", "pre-filtered notification subject", {
            company: input.companyName,
            subject: candidate.subject,
            from: candidate.from,
            reason: "notification/reminder subject prefix",
          });
          return false;
        }

        // 3. Vendor notification platforms (e.g., comeet-notifications.com)
        // Only filter if it's from the "notifications@" sender AND has no meaningful content
        if (senderDomain.includes("-notifications.com") || senderDomain.includes("-notification.com")) {
          const hasJobContext = hasMeaningfulContent() || matchesOpportunitySubject(subject, input);
          if ((from.includes("notifications@") || from.includes("notification@")) && !hasJobContext) {
            logInfo("gmail", "pre-filtered vendor notification sender", {
              company: input.companyName,
              subject: candidate.subject,
              from: candidate.from,
              reason: "vendor notifications@ sender",
            });
            return false;
          }
          // For other senders on notification domains (like no-reply@), check content
          // If it has meaningful keywords, keep it (it's actual recruiting content)
          if (hasJobContext) {
            logInfo("gmail", "kept vendor platform email with content", {
              company: input.companyName,
              subject: candidate.subject,
              from: candidate.from,
              reason: "has meaningful job-related content",
            });
            return true;
          }
        }

        // 4. Generic automated senders - but only if no meaningful content
        const strictAutomatedPatterns = ["donotreply@", "do-not-reply@", "alerts@", "mailer@", "automated@", "system@"];
        if (strictAutomatedPatterns.some((pattern) => from.includes(pattern))) {
          // Check if it has meaningful job-related content
          if (hasMeaningfulContent()) {
            logInfo("gmail", "kept automated sender with content", {
              company: input.companyName,
              subject: candidate.subject,
              from: candidate.from,
              reason: "automated sender but has meaningful job-related content",
            });
            return true;
          }
          logInfo("gmail", "pre-filtered strict automated sender", {
            company: input.companyName,
            subject: candidate.subject,
            from: candidate.from,
            reason: "automated sender without meaningful content",
          });
          return false;
        }

        // 5. Common unrelated patterns
        const unrelatedPatterns = ["receipt", "invoice", "order confirmation", "shipping", "delivery"];
        if (
          unrelatedPatterns.some((pattern) => subject.includes(pattern)) &&
          !subject.includes("interview") &&
          !subject.includes("recruiter")
        ) {
          logInfo("gmail", "pre-filtered unrelated content", {
            company: input.companyName,
            subject: candidate.subject,
            from: candidate.from,
            reason: "unrelated subject pattern",
          });
          return false;
        }

        // Keep everything else (including noreply@ if it might be recruiting)
        return true;
      });

    let classifications: Array<z.infer<typeof gmailEmailClassificationSchema>> = [];

    try {
      classifications = await getAiParserService().classifyGmailEmails({
        companyName: input.companyName,
        aliases: buildCompanySearchVariants(input.companyName, [input.companySearchName]).filter(
          (name) => name !== input.companyName
        ),
        roleTitle: input.roleTitle ?? null,
        candidates: candidates.map((candidate) => ({
          messageId: candidate.id,
          subject: candidate.subject,
          from: candidate.from,
          snippet: candidate.snippet,
          date: candidate.date,
          senderDomain: senderDomainFromHeader(candidate.from),
        })),
      });
    } catch (error) {
      logInfo("gmail", "candidate classification fallback", {
        company: input.companyName,
        error: error instanceof Error ? error.message : "unknown",
      });
    }

    const classificationMap = new Map(classifications.map((item) => [item.messageId, item]));
    const rankedCandidates = sortGmailSearchCandidatesByDate(
      candidates.map((candidate) => ({
        ...candidate,
        // The classifier sees only the snippet, which cannot show who the booking is with.
        relevance: companyBookingIds.has(candidate.id)
          ? {
              messageId: candidate.id,
              isRelevant: true,
              confidence: 0.88,
              emailType: "INTERVIEW_INVITATION" as const,
              reason: `Booking with a participant from ${input.companyName}.`,
            }
          : preferExplicitCompanyMatch({
              fallback: candidate.relevance,
              ai: classificationMap.get(candidate.id),
              subject: candidate.subject,
              from: candidate.from,
              companyName: input.companyName,
              companySearchName: input.companySearchName,
              companyDomains: input.companyDomains,
            }),
      }))
    );

    timer.end({
      candidates: rankedCandidates.length,
      suggested: rankedCandidates.filter((candidate) => candidate.relevance.isRelevant).length,
      queries: executedQueries.length,
    });
    return {
      companyName: input.companyName,
      roleTitle: input.roleTitle ?? null,
      query: executedQueries.join(" | "),
      candidates: rankedCandidates,
    };
  } catch (error) {
    timer.fail(error, { company: input.companyName });
    throw error;
  }
}

export function preferExplicitCompanyMatch(input: {
  fallback: z.infer<typeof gmailEmailClassificationSchema>;
  ai?: z.infer<typeof gmailEmailClassificationSchema>;
  subject: string;
  from: string;
  companyName: string;
  companySearchName?: string | null;
  companyDomains?: Array<string | null | undefined>;
}) {
  const fromLower = input.from.toLowerCase();
  const domains = (input.companyDomains ?? [])
    .map((domain) => domain?.trim().toLowerCase().replace(/^@/, ""))
    .filter((domain): domain is string => Boolean(domain));

  const hasDomainMatch = domains.some((domain) => senderDomainFromHeader(fromLower) === domain);
  const subjectWords = input.subject.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const normalizedSubject = " " + subjectWords.join(" ") + " ";
  const directHiringSubject = buildCompanySearchVariants(input.companyName, [input.companySearchName]).some((name) => {
    const brand = (name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
    if (!brand) return false;
    return (
      normalizedSubject.endsWith(` interview ${brand} `) ||
      normalizedSubject.endsWith(` interview at ${brand} `) ||
      normalizedSubject.endsWith(` interview with ${brand} `) ||
      normalizedSubject.endsWith(` opportunity at ${brand} `) ||
      normalizedSubject.includes(` ${brand} invitation to interview `)
    );
  });
  if ((directHiringSubject || hasDomainMatch) && input.fallback.isRelevant && !input.ai?.isRelevant) {
    return input.fallback;
  }

  // Otherwise, trust AI classification (or fallback if AI unavailable)
  return input.ai ?? input.fallback;
}

export async function findGmailOpportunityCandidates(input: {
  auth0Email: string;
  pageToken?: string | null;
  maxResults?: number;
  includeSupressed?: boolean;
  daysBack?: number;
}) {
  const access = await getAccessTokenForEmail(input.auth0Email);

  if (!access) {
    throw new Error("Gmail is not connected.");
  }

  const maxResults = Math.min(Math.max(input.maxResults ?? 50, 5), 50);
  const daysBack = Math.max(1, Math.min(input.daysBack ?? 7, 365));

  // Build query based on includeSupressed flag
  // When includeSupressed=true, use a more relaxed search to catch more emails
  const query = input.includeSupressed
    ? [
        `newer_than:${daysBack}d`,
        // More relaxed: any email that might be job-related
        "(recruiter OR hiring OR founder OR co-founder OR opportunity OR role OR position OR job OR interview OR candidate OR application OR offer OR team OR engineer OR developer OR designer)",
        // Still exclude obvious spam/notifications
        "-from:noreply",
        "-from:no-reply",
        "-from:donotreply",
        "-from:notifications@",
        "-from:calendar-notification@",
        "-from:notification@",
      ].join(" ")
    : [
        `newer_than:${daysBack}d`,
        "(recruiter OR hiring OR founder OR co-founder OR opportunity OR role OR position OR job)",
        "-category:promotions",
        "-category:updates",
        "-from:noreply",
        "-from:no-reply",
        "-from:donotreply",
        "-from:notifications@",
        "-from:calendar-notification@",
        "-from:notification@",
        "-subject:reminder",
        "-subject:notification",
        "-subject:alert",
        "-subject:error",
        "-subject:invited",
        "-subject:invitation",
      ].join(" ");

  // Get already processed emails to filter them out (or just track their status if includeSupressed=true)
  const messageStates = await prisma.gmailMessageState.findMany({
    where: {
      auth0Email: input.auth0Email,
      status: { in: ["USED", "HIDDEN", "IGNORED"] },
    },
    select: {
      messageId: true,
      status: true,
      jobOpportunityId: true,
    },
  });

  // Get opportunity slugs for USED messages
  const opportunityIds = [
    ...new Set(messageStates.map((s) => s.jobOpportunityId).filter((id): id is string => id !== null)),
  ];
  const opportunities = await prisma.jobOpportunity.findMany({
    where: { id: { in: opportunityIds } },
    select: { id: true, slug: true },
  });
  const opportunitySlugById = new Map(opportunities.map((opp) => [opp.id, opp.slug]));

  console.log(
    `[Gmail Search] Found ${messageStates.length} suppressed messages (USED/HIDDEN/IGNORED) for ${input.auth0Email}${input.includeSupressed ? " - including them in results" : ""}`
  );

  const suppressedMessageIds = new Set(messageStates.map((state) => state.messageId));
  const messageStatusMap = new Map(messageStates.map((state) => [state.messageId, state.status]));
  const messageOpportunitySlugMap = new Map(
    messageStates.map((state) => [
      state.messageId,
      state.jobOpportunityId ? (opportunitySlugById.get(state.jobOpportunityId) ?? null) : null,
    ])
  );

  const params = new URLSearchParams({ q: query, maxResults: String(maxResults), includeSpamTrash: "false" });
  if (input.pageToken) params.set("pageToken", input.pageToken);

  const listResponse = await fetchJson<GmailListResponse & { nextPageToken?: string }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    { headers: { Authorization: `Bearer ${access.accessToken}` } }
  );

  console.log(`[Gmail Search] Gmail API returned ${listResponse.messages?.length ?? 0} messages`);

  const candidates = [];
  for (const message of listResponse.messages ?? []) {
    if (!message.id) continue;

    const isSuppressed = suppressedMessageIds.has(message.id);
    const suppressionStatus = messageStatusMap.get(message.id);

    // Skip already processed emails (unless includeSupressed is true)
    if (isSuppressed && !input.includeSupressed) {
      console.log(
        `[Gmail Search] ❌ SUPPRESSED message ${message.id} (status: ${suppressionStatus}) - hiding from results`
      );
      continue;
    }

    if (isSuppressed) {
      console.log(
        `[Gmail Search] ⚠️  SUPPRESSED message ${message.id} (status: ${suppressionStatus}) - including due to includeSupressed=true`
      );
    }

    const detailParams = new URLSearchParams();
    detailParams.set("format", "metadata");
    detailParams.append("metadataHeaders", "Subject");
    detailParams.append("metadataHeaders", "From");
    detailParams.append("metadataHeaders", "Date");
    const detail = await fetchJson<GmailMessageResponse>(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${message.id}?${detailParams.toString()}`,
      { headers: { Authorization: `Bearer ${access.accessToken}` } }
    );
    const candidate = mapMessageCandidate({ ...detail, threadId: detail.threadId ?? message.threadId ?? "" });

    // Pre-filter: Remove obvious automated emails before AI classification
    // Skip this for suppressed messages (they were already classified)
    if (!isSuppressed) {
      const from = candidate.from.toLowerCase();
      const subject = candidate.subject.toLowerCase();
      const senderDomain = senderDomainFromHeader(candidate.from)?.toLowerCase() ?? "";

      // Helper: Check if subject has meaningful job-related content
      const hasMeaningfulContent = () => hasMeaningfulJobRelatedSubject(subject);

      // 1. Google Calendar notifications - filter only pure notifications/reminders
      // Allow interview invitations through to AI classification
      if (from.includes("calendar-notification@google.com") || from.includes("calendar@google.com")) {
        // Keep if it looks like an interview invitation
        if (subject.toLowerCase().includes("invitation:") && hasMeaningfulContent()) {
          console.log(
            `[Gmail Search] ✅ KEPT (google calendar interview invitation): ${candidate.subject} (from: ${candidate.from})`
          );
          // Fall through - keep this email
        } else {
          // Filter out pure reminders/notifications
          console.log(
            `[Gmail Search] ❌ PRE-FILTERED (google calendar notification): ${candidate.subject} (from: ${candidate.from})`
          );
          continue;
        }
      }

      // 2. Pure reminder/notification subjects
      if (subject.startsWith("notification:") || subject.startsWith("reminder:") || subject.startsWith("alert:")) {
        console.log(
          `[Gmail Search] ❌ PRE-FILTERED (notification subject): ${candidate.subject} (from: ${candidate.from})`
        );
        continue;
      }

      // 3. Vendor notification platforms - smarter filtering
      if (senderDomain.includes("-notifications.com") || senderDomain.includes("-notification.com")) {
        // Recruiting platforms commonly send real application updates from a
        // notifications@ address. Only discard those when the subject has no
        // meaningful job context.
        if ((from.includes("notifications@") || from.includes("notification@")) && !hasMeaningfulContent()) {
          console.log(
            `[Gmail Search] ❌ PRE-FILTERED (vendor notifications@ sender): ${candidate.subject} (from: ${candidate.from})`
          );
          continue;
        }
        // For other senders (like no-reply@), check if it has meaningful content
        if (hasMeaningfulContent()) {
          console.log(
            `[Gmail Search] ✅ KEPT (vendor platform with content): ${candidate.subject} (from: ${candidate.from})`
          );
          // Fall through - keep this email
        } else {
          console.log(
            `[Gmail Search] ❌ PRE-FILTERED (vendor platform no content): ${candidate.subject} (from: ${candidate.from})`
          );
          continue;
        }
      }

      // 4. Strict automated senders - but only if no meaningful content
      const strictAutomatedPatterns = ["donotreply@", "do-not-reply@", "alerts@", "mailer@", "automated@", "system@"];
      if (strictAutomatedPatterns.some((pattern) => from.includes(pattern))) {
        // Check if it has meaningful job-related content
        if (hasMeaningfulContent()) {
          console.log(
            `[Gmail Search] ✅ KEPT (automated sender with content): ${candidate.subject} (from: ${candidate.from})`
          );
          // Fall through - keep this email
        } else {
          console.log(
            `[Gmail Search] ❌ PRE-FILTERED (strict automated): ${candidate.subject} (from: ${candidate.from})`
          );
          continue;
        }
      }

      // 5. Common unrelated patterns
      const unrelatedPatterns = ["receipt", "invoice", "order confirmation", "shipping", "delivery"];
      if (
        unrelatedPatterns.some((pattern) => subject.includes(pattern)) &&
        !subject.includes("interview") &&
        !subject.includes("recruiter")
      ) {
        console.log(`[Gmail Search] ❌ PRE-FILTERED (unrelated): ${candidate.subject} (from: ${candidate.from})`);
        continue;
      }
    }

    console.log(
      `[Gmail Search] ✅ KEPT message: ${candidate.subject} (from: ${candidate.from})${suppressionStatus ? ` [${suppressionStatus}]` : ""}`
    );
    candidates.push({
      ...candidate,
      suppressionStatus: suppressionStatus ?? null,
      usedInOpportunitySlug: suppressionStatus === "USED" ? (messageOpportunitySlugMap.get(message.id) ?? null) : null,
      relevance: classifySearchCandidateFallback({
        messageId: candidate.id,
        companyName: "job opportunity",
        companyAliases: [],
        roleTitle: null,
        subject: candidate.subject,
        from: candidate.from,
        snippet: candidate.snippet,
        date: candidate.date,
        senderDomain: senderDomainFromHeader(candidate.from),
        searchQuery: query,
      }),
    });
  }

  console.log(`[Gmail Search] Collected ${candidates.length} candidates before AI classification`);

  // Use AI to classify and filter candidates (unless includeSupressed is true)
  let classifications: Array<z.infer<typeof gmailEmailClassificationSchema>> = [];

  // IMPORTANT: If includeSupressed=true, skip AI classification entirely
  // User wants to see EVERYTHING, not just "relevant" emails
  if (input.includeSupressed) {
    console.log(`[Gmail Search] Skipping AI classification because includeSupressed=true - showing all emails`);
  } else {
    try {
      classifications = await getAiParserService().classifyGmailEmails({
        companyName: "job opportunity",
        roleTitle: null,
        candidates: candidates.map((candidate) => ({
          messageId: candidate.id,
          subject: candidate.subject,
          from: candidate.from,
          snippet: candidate.snippet,
          date: candidate.date,
          senderDomain: senderDomainFromHeader(candidate.from),
        })),
      });
    } catch (error) {
      logInfo("gmail", "opportunity candidate classification fallback", {
        error: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  const classificationMap = new Map(classifications.map((item) => [item.messageId, item]));
  const rankedCandidates = sortGmailSearchCandidatesByDate(
    candidates
      .map((candidate) => ({
        ...candidate,
        relevance: classificationMap.get(candidate.id) ?? candidate.relevance,
      }))
      // Filter out non-relevant emails (notifications, reminders, errors)
      .filter((candidate) => {
        // IMPORTANT: If this email has a suppressionStatus (USED/HIDDEN/IGNORED),
        // it was already classified when first processed. Don't re-filter it!
        if (candidate.suppressionStatus) {
          console.log(
            `[Gmail Search] ✅ KEEPING suppressed email (already classified): ${candidate.subject} [${candidate.suppressionStatus}]`
          );
          return true;
        }

        const classification = classificationMap.get(candidate.id);
        // If we have AI classification, use it; otherwise keep the candidate
        if (!classification) return true;

        // Filter out explicitly non-relevant emails and those with UNRELATED type
        if (classification.isRelevant === false || classification.emailType === "UNRELATED") {
          console.log(
            `[Gmail Search] ❌ AI FILTERED OUT: ${candidate.subject} (isRelevant: ${classification.isRelevant}, emailType: ${classification.emailType})`
          );
          return false;
        }

        // Filter out very low confidence matches (< 0.3)
        if (classification.confidence < 0.3) {
          console.log(
            `[Gmail Search] ❌ AI FILTERED OUT (low confidence): ${candidate.subject} (confidence: ${classification.confidence})`
          );
          return false;
        }

        console.log(
          `[Gmail Search] ✅ AI KEPT: ${candidate.subject} (confidence: ${classification.confidence}, emailType: ${classification.emailType})`
        );

        return true;
      })
  );

  console.log(`[Gmail Search] Final result: ${rankedCandidates.length} candidates after AI filtering`);

  return {
    companyName: "Gmail",
    roleTitle: null,
    query,
    candidates: rankedCandidates,
    nextPageToken: listResponse.nextPageToken ?? null,
  };
}

export async function parseGmailEmailToOpportunity(input: { auth0Email: string; messageId: string }) {
  const access = await getAccessTokenForEmail(input.auth0Email);

  if (!access) {
    throw new Error("Gmail is not connected.");
  }

  const detail = await fetchJson<GmailMessageResponse>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${input.messageId}?${new URLSearchParams({ format: "full" }).toString()}`,
    { headers: { Authorization: `Bearer ${access.accessToken}` } }
  );
  const email = await parseStructuredGmailEmail({
    message: detail,
    attachmentFetcher: async (messageId, attachmentId) => {
      const attachment = await fetchGmailAttachment(messageId, attachmentId, access.accessToken);
      if (!attachment.data) return "";
      return Buffer.from(attachment.data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    },
  });

  const text = [
    `Subject: ${email.subject}`,
    `From: ${email.fromRaw}`,
    `Date: ${email.dateHeader ?? email.internalDate}`,
    email.snippet ? `Snippet: ${email.snippet}` : null,
    email.plainText || email.htmlText || email.calendarText,
  ]
    .filter(Boolean)
    .join("\n\n");

  const parsed = await getAiParserService().parseJobDescription(text);

  // Mark the email as USED so it doesn't appear in future searches
  await prisma.gmailMessageState.upsert({
    where: {
      auth0Email_messageId: {
        auth0Email: input.auth0Email,
        messageId: input.messageId,
      },
    },
    create: {
      auth0Email: input.auth0Email,
      messageId: input.messageId,
      jobOpportunityId: null,
      status: "USED",
    },
    update: { status: "USED" },
  });

  return { email, parsed };
}

export async function syncAttachedGmailInteractionData(input: { auth0Email: string; jobOpportunityId: string }) {
  const access = await getAccessTokenForEmail(input.auth0Email);

  if (!access) {
    throw new Error("Gmail is not connected.");
  }

  const interactions = await prisma.interaction.findMany({
    where: {
      jobOpportunityId: input.jobOpportunityId,
      gmailMessageId: { not: null },
    },
    select: { id: true, gmailMessageId: true, endDate: true },
  });
  let updatedInteractions = 0;
  let scannedMessages = 0;

  for (const interaction of interactions) {
    if (!interaction.gmailMessageId) {
      continue;
    }

    scannedMessages += 1;

    try {
      const detail = await fetchJson<GmailMessageResponse>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${interaction.gmailMessageId}?${new URLSearchParams({
          format: "full",
        }).toString()}`,
        {
          headers: { Authorization: `Bearer ${access.accessToken}` },
        }
      );
      const email = await parseStructuredGmailEmail({
        message: detail,
        attachmentFetcher: async (messageId, attachmentId) => {
          const attachment = await fetchGmailAttachment(messageId, attachmentId, access.accessToken);
          if (!attachment.data) {
            return "";
          }
          return Buffer.from(attachment.data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
        },
      });
      const derived = deriveInteractionFromStructuredEmail(email);

      if (!interaction.endDate && derived.endDate) {
        await prisma.interaction.update({
          where: { id: interaction.id },
          data: { endDate: new Date(derived.endDate) },
        });
        updatedInteractions += 1;
      }
    } catch (error) {
      logInfo("gmail", "attached interaction sync skipped message", {
        interactionId: interaction.id,
        messageId: interaction.gmailMessageId,
        error: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  return {
    scannedMessages,
    updatedInteractions,
  };
}

export async function parseGmailEmailToInteraction(input: {
  auth0Email: string;
  companyName: string;
  roleTitle?: string | null;
  messageId: string;
  jobOpportunityId?: string | null;
}) {
  const access = await getAccessTokenForEmail(input.auth0Email);

  if (!access) {
    throw new Error("Gmail is not connected.");
  }

  const timer = createTimer("gmail", "parse email", { company: input.companyName, messageId: input.messageId });
  try {
    const detail = await fetchJson<GmailMessageResponse>(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${input.messageId}?${new URLSearchParams({
        format: "full",
      }).toString()}`,
      {
        headers: { Authorization: `Bearer ${access.accessToken}` },
      }
    );
    const email = await parseStructuredGmailEmail({
      message: detail,
      attachmentFetcher: async (messageId, attachmentId) => {
        const attachment = await fetchGmailAttachment(messageId, attachmentId, access.accessToken);
        if (!attachment.data) {
          return "";
        }
        return Buffer.from(attachment.data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
      },
    });

    const derived = deriveInteractionFromStructuredEmail(email);
    logInfo("gmail", "email parsed structured data ready", {
      company: input.companyName,
      subject: email.subject,
      dateSource: derived.dateSource,
    });

    const extracted = isInterviewSchedulingRequest(email, derived.dateSource)
      ? derived
      : await getAiParserService().parseStructuredGmailEmailToInteraction({
          companyName: input.companyName,
          roleTitle: input.roleTitle ?? null,
          email,
          derived,
        });

    const parsedInteraction = gmailInteractionDraftSchema.parse({
      ...extracted,
      date: extracted.date?.trim() ? extracted.date : derived.date,
      endDate: extracted.endDate?.trim() ? extracted.endDate : derived.endDate,
      meetingLink: extracted.meetingLink ?? derived.meetingLink,
      gmailMessageId: input.messageId,
    });

    const analysis = gmailEmailExtractionAnalysisSchema.parse({
      dateSource: derived.dateSource,
      stageSource: derived.stage ? (derived.stage === "Interview" ? "generic" : "explicit") : "null",
      typeSource: "derived",
      statusSource: derived.dateSource,
      hasCalendar: Boolean(email.calendar),
      notes: [
        `Date source: ${derived.dateSource}`,
        email.calendar?.summary ? `Calendar summary: ${email.calendar.summary}` : null,
        email.calendar?.location ? `Calendar location: ${email.calendar.location}` : null,
        email.calendar?.start ? `Calendar start: ${email.calendar.start}` : null,
        email.calendar?.end ? `Calendar end: ${email.calendar.end}` : null,
      ].filter(Boolean) as string[],
    });

    timer.end({ company: input.companyName });
    return {
      email,
      interaction: promoteOverdueInteractionStatusForRead(parsedInteraction),
      analysis,
    };
  } catch (error) {
    timer.fail(error, { company: input.companyName });
    throw error;
  }
}

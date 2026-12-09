import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import type { GmailRawMessageResponse, GmailStructuredEmail } from "./gmail-message-parser.js";
import {
  buildGmailSearchQueries,
  buildRelatedSenderDomainSearchQueries,
  classifySearchCandidateFallback,
  deriveInteractionFromStructuredEmail,
  parseStructuredGmailEmail,
  sortGmailSearchCandidatesByDate,
} from "./gmail-message-parser.js";
import {
  belongsToOpportunityCompany,
  hasMeaningfulJobRelatedSubject,
  matchesOpportunitySubject,
  preferExplicitCompanyMatch,
} from "./gmail-search.js";

const fixturePath = new URL("./__fixtures__/gmail-unframe-interview.json", import.meta.url);
const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as GmailRawMessageResponse;

test("recognizes recruiting-platform application updates as meaningful", () => {
  assert.equal(hasMeaningfulJobRelatedSubject("Full Stack Engineer opportunity at Imagen"), true);
  assert.equal(hasMeaningfulJobRelatedSubject("Your weekly account notification"), false);
});

test("admits a vendor subject naming both the opportunity role and company", () => {
  const opportunity = { companyName: "Silverfort", roleTitle: "Senior Fullstack Engineer" };
  const subject = "Senior Full Stack Software Engineer at Silverfort";
  assert.equal(hasMeaningfulJobRelatedSubject(subject), false);
  assert.equal(matchesOpportunitySubject(subject, opportunity), true);
  assert.equal(matchesOpportunitySubject(subject, { ...opportunity, companyName: "Silver" }), false);
  assert.equal(matchesOpportunitySubject(subject, { ...opportunity, roleTitle: "Senior Backend Engineer" }), false);
  assert.equal(matchesOpportunitySubject("Your Silverfort account update", opportunity), false);
  assert.equal(matchesOpportunitySubject(subject, { ...opportunity, roleTitle: null }), false);
});

test("parses Unframe interview email with calendar-safe date and generic interview stage", async () => {
  const email = await parseStructuredGmailEmail({ message: fixture });
  const derived = deriveInteractionFromStructuredEmail(email);

  assert.equal(email.subject, "Interview with Unframe @ Mon 8 Jun 2026 11:30 - 11:50 (GMT+3)");
  assert.equal(email.senderName, "Noam Shchori");
  assert.equal(email.senderEmail, "noam.shchori@unframe.ai");
  assert.equal(derived.date, "2026-06-08T08:30:00.000Z");
  assert.equal(derived.endDate, "2026-06-08T08:50:00.000Z");
  assert.equal(derived.dateSource, "text");
  assert.equal(derived.type, "Interview");
  assert.equal(derived.stage, "Interview");
  assert.ok(["SCHEDULED", "DONE"].includes(derived.status));
  assert.equal(derived.meetingLink, null);
  assert.match(derived.notes ?? "", /Interview with Unframe/);
  assert.match(derived.notes ?? "", /Noam Shchori/);
});

test("builds Gmail queries for .ai company names with both full and stripped variants", () => {
  const queries = buildGmailSearchQueries("Unframe.ai", "Software Engineer");

  // Should include both "Unframe.ai" and "Unframe" variants with job keywords
  assert.ok(
    queries.some((query) => query.includes('"Unframe.ai"') && query.includes("{interview recruiter assignment"))
  );
  assert.ok(queries.some((query) => query.includes('"Unframe"') && query.includes("{interview recruiter assignment")));
  assert.ok(queries.some((query) => query.includes('"Unframe.ai" "Software Engineer" newer_than:365d')));
  assert.ok(queries.some((query) => query.includes('"Unframe" "Software Engineer" newer_than:365d')));
});

test("builds Gmail queries with an English search alias for Hebrew company names", () => {
  const queries = buildGmailSearchQueries("טוקו", "Software Engineer", ["Toko"]);

  // Should include both Hebrew and English variants with job context
  assert.ok(queries.some((query) => query.includes("טוקו") && query.includes("{interview recruiter")));
  assert.ok(queries.some((query) => query.includes("Toko") && query.includes("{interview recruiter")));
  assert.ok(queries.some((query) => query.includes('"Toko" "Software Engineer" newer_than:365d')));
});

test("builds extra searches for sender domains that include the company token", () => {
  const queries = buildRelatedSenderDomainSearchQueries("Alta", ["altahq.com", "dialog.co.il", "gmail.com", null]);

  // Should only create domain-scoped queries (not bare word searches)
  assert.ok(queries.includes('"altahq.com" newer_than:365d'));
  assert.ok(queries.includes("from:altahq.com newer_than:365d"));
  // Should not include bare word search "altahq newer_than:365d" (removed to prevent false positives)
  assert.equal(queries.includes("altahq newer_than:365d"), false);
  assert.equal(
    queries.some((query) => query.includes("dialog")),
    false
  );
});

test("builds initial Gmail searches from known company domains", () => {
  const queries = buildGmailSearchQueries("Alta", "Senior Software Engineer", [], ["altahq.com"]);

  // Should only create domain-scoped queries (not bare word searches)
  assert.ok(queries.includes('"altahq.com" newer_than:365d'));
  assert.ok(queries.includes("from:altahq.com newer_than:365d"));
  // Should not include bare word search (removed to prevent false positives)
  assert.equal(queries.includes("altahq newer_than:365d"), false);
});

test("builds extra sender-domain searches from English aliases", () => {
  const queries = buildRelatedSenderDomainSearchQueries("טוקו", ["toku.com"], ["Toku"]);

  // Should only create domain-scoped queries (not bare word searches)
  assert.ok(queries.includes('"toku.com" newer_than:365d'));
  assert.ok(queries.includes("from:toku.com newer_than:365d"));
  // Should not include bare word search (removed to prevent false positives)
  assert.equal(queries.includes("toku newer_than:365d"), false);
});

test("fallback classification treats matching sender domains as company-related", () => {
  const classification = classifySearchCandidateFallback({
    messageId: "msg-1",
    companyName: "Alta",
    roleTitle: "Full Stack",
    subject: "Invitation from an unknown sender: Itai and Rotem Zikorel",
    from: "Google Calendar <calendar-notification@google.com>",
    snippet: "Tue 16 Jun 12:00 - 12:30 meeting invitation",
    date: "2026-06-16T09:00:00.000Z",
    senderDomain: "google.com",
    searchQuery: '"altahq.com" newer_than:365d',
  });

  assert.equal(classification.isRelevant, true);
  assert.equal(classification.emailType, "INTERVIEW_INVITATION");
  assert.match(classification.reason, /related sender-domain search for alta/i);
});

test("fallback classification uses English aliases for Hebrew company names", () => {
  const classification = classifySearchCandidateFallback({
    messageId: "msg-1",
    companyName: "טוקו",
    companyAliases: ["Toku"],
    roleTitle: "Full Stack",
    subject: "Toku interview invitation",
    from: "Recruiting <jobs@toku.com>",
    snippet: "We would like to schedule an interview.",
    date: "2026-06-16T09:00:00.000Z",
    senderDomain: "toku.com",
    searchQuery: '"Toku" interview newer_than:365d',
  });

  assert.equal(classification.isRelevant, true);
  assert.equal(classification.emailType, "INTERVIEW_INVITATION");
});

test("keeps a new email when its subject explicitly names the company", () => {
  const fallback = classifySearchCandidateFallback({
    messageId: "imagen-message",
    companyName: "Imagen",
    roleTitle: "Full Stack Engineer",
    subject: "Full Stack Engineer opportunity at Imagen",
    from: "Yam Schatzman <yam@example.com>",
    snippet: "We appreciate the time...",
    date: "2026-08-26T09:00:00.000Z",
  });

  const relevance = preferExplicitCompanyMatch({
    fallback,
    ai: { ...fallback, isRelevant: false, confidence: 0.8, reason: "AI false negative" },
    subject: "Full Stack Engineer opportunity at Imagen",
    from: "Yam Schatzman <yam@example.com>",
    companyName: "Imagen",
  });

  assert.equal(relevance.isRelevant, true);
  assert.match(relevance.reason, /imagen/i);
});

test("lets AI reject a broad match that names the company only in quoted body text", () => {
  const fallback = classifySearchCandidateFallback({
    messageId: "unrelated-message",
    companyName: "CrowdStrike",
    roleTitle: "Software Engineer",
    subject: "Onsite Interview Blocks",
    from: "Blocks Recruiting <scheduler@comeet-notifications.com>",
    snippet: "Reply above to continue. Earlier thread mentioned CrowdStrike.",
    date: "2026-08-19T09:00:00.000Z",
  });
  const ai = { ...fallback, isRelevant: false, confidence: 0.9, reason: "Different company" };

  const relevance = preferExplicitCompanyMatch({
    fallback,
    ai,
    subject: "Onsite Interview Blocks",
    from: "Blocks Recruiting <scheduler@comeet-notifications.com>",
    companyName: "CrowdStrike",
    companyDomains: ["crowdstrike.com"],
  });

  assert.equal(relevance, ai);
});

test("sorts Gmail search candidates newest first", () => {
  const sorted = sortGmailSearchCandidatesByDate([
    { id: "older", date: "2026-06-10T09:00:00.000Z" },
    { id: "newest", date: "2026-06-16T09:00:00.000Z" },
    { id: "middle", date: "2026-06-12T09:00:00.000Z" },
  ]);

  assert.deepEqual(
    sorted.map((candidate) => candidate.id),
    ["newest", "middle", "older"]
  );
});

test("adds Google Meet link from calendar location to derived notes", () => {
  const email: GmailStructuredEmail = {
    id: "msg-1",
    threadId: "thread-1",
    subject: "Interview with Alta",
    fromRaw: "Rotem <rotem@altahq.com>",
    senderName: "Rotem",
    senderEmail: "rotem@altahq.com",
    to: ["candidate@example.com"],
    cc: [],
    dateHeader: "Mon, 8 Jun 2026 10:00:00 +0300",
    internalDate: "2026-06-08T07:00:00.000Z",
    snippet: "Meet link attached.",
    plainText: "Looking forward to speaking.",
    htmlText: "",
    calendarText: "",
    calendar: {
      summary: "Alta interview",
      description: null,
      location: "https://meet.google.com/abc-defg-hij",
      start: "2026-06-16T09:00:00.000Z",
      end: "2026-06-16T09:30:00.000Z",
      timezone: null,
      attendees: [],
    },
  };

  const derived = deriveInteractionFromStructuredEmail(email);

  assert.equal(derived.meetingLink, "https://meet.google.com/abc-defg-hij");
  assert.match(derived.notes ?? "", /Meeting link: https:\/\/meet\.google\.com\/abc-defg-hij/);
});

test("adds Zoom link from email body to derived notes", () => {
  const email: GmailStructuredEmail = {
    id: "msg-1",
    threadId: "thread-1",
    subject: "Phone screen",
    fromRaw: "Recruiter <recruiter@example.com>",
    senderName: "Recruiter",
    senderEmail: "recruiter@example.com",
    to: ["candidate@example.com"],
    cc: [],
    dateHeader: "Mon, 8 Jun 2026 10:00:00 +0300",
    internalDate: "2026-06-08T07:00:00.000Z",
    snippet: "Join with Zoom.",
    plainText: "Join Zoom Meeting: https://us02web.zoom.us/j/123456789?pwd=secret.",
    htmlText: "",
    calendarText: "",
    calendar: null,
  };

  const derived = deriveInteractionFromStructuredEmail(email);

  assert.equal(derived.meetingLink, "https://us02web.zoom.us/j/123456789?pwd=secret");
  assert.match(derived.notes ?? "", /Meeting link: https:\/\/us02web\.zoom\.us\/j\/123456789\?pwd=secret/);
});

test("marks explicit rejection emails as rejected", () => {
  const email: GmailStructuredEmail = {
    id: "msg-1",
    threadId: "thread-1",
    subject: "Thank you for your time",
    fromRaw: "Recruiting Team <jobs@example.com>",
    senderName: "Recruiting Team",
    senderEmail: "jobs@example.com",
    to: ["candidate@example.com"],
    cc: [],
    dateHeader: "Mon, 8 Jun 2026 10:00:00 +0300",
    internalDate: "2026-06-08T07:00:00.000Z",
    snippet: "We decided not to move forward.",
    plainText: "Thank you for your time. Unfortunately, we will not be moving forward at this time.",
    htmlText: "",
    calendarText: "",
    calendar: null,
  };

  const derived = deriveInteractionFromStructuredEmail(email);

  assert.equal(derived.status, "REJECTED");
  assert.equal(derived.type, "Rejection");
});

test("Port.io searches the short brand as well as the full name with recruiting context", () => {
  const queries = buildGmailSearchQueries("Port.io", "Senior Full Stack Engineer");
  for (const brand of ["Port.io", "Port"]) {
    assert.ok(
      queries.includes(`subject:"${brand}" {interview recruiter assessment coding "next steps"} newer_than:365d`)
    );
  }
});

test("keeps a Port interview sent via a recruiting platform even when the classifier rejects it", () => {
  const info = {
    messageId: "test",
    subject: "Updated: Video interview @ Port",
    companyName: "Port.io",
    from: "Port Recruiting <notifications@port.comeet-notifications.com>",
    snippet: "",
    date: "2026-12-06",
  };
  const fallback = classifySearchCandidateFallback(info);
  const ai = { ...fallback, isRelevant: false };
  assert.equal(preferExplicitCompanyMatch({ ...info, fallback, ai }).isRelevant, true);
  assert.equal(
    preferExplicitCompanyMatch({ ...info, subject: "Video interview @ Portland", fallback, ai }).isRelevant,
    false
  );
});

test("imports a phone interview booking invitation as an email awaiting follow-up", async () => {
  const bookingUrl = "https://example.test/pub/scheduling?token=CaseSensitive";
  const email = {
    ...(await parseStructuredGmailEmail({ message: fixture })),
    subject: "Your Phone interview with Example",
    plainText: "Visit the link below to select your interview time.",
    htmlText: `<a href="${bookingUrl}">Select a time for your interview</a>`,
    calendarText: "",
    calendar: null,
    dateHeader: "Tue, 1 Dec 2026 12:47:00 +0200",
  };
  const draft = deriveInteractionFromStructuredEmail(email);
  assert.equal(draft.type, "Email");
  assert.equal(draft.date, "2026-12-01T10:47:00.000Z");
  assert.equal(draft.status, "NEEDS_FOLLOW_UP");
  assert.equal(draft.stage, null);
  assert.equal(draft.endDate, null);
  assert.equal(draft.meetingLink, null);
  assert.ok(draft.followUp?.includes(bookingUrl));

  const confirmed = deriveInteractionFromStructuredEmail({
    ...email,
    plainText: `Confirmed: Mon 7 Dec 2026 14:00 (GMT+2). Join https://meet.google.com/abc-defg-hij.\n${email.plainText}`,
  });
  assert.equal(confirmed.type, "Phone Call");
  assert.equal(confirmed.date, "2026-12-07T12:00:00.000Z");
  assert.equal(confirmed.meetingLink, "https://meet.google.com/abc-defg-hij");

  const hiringManagerCall = deriveInteractionFromStructuredEmail({
    ...email,
    subject: "Confirmed phone interview with Avery Example (Engineering Manager)",
    plainText: "Confirmed for Mon 7 Dec 2026 14:00 (GMT+2).",
  });
  assert.equal(hiringManagerCall.type, "Hiring Manager Interview");
  assert.equal(hiringManagerCall.personRole, "Engineering Manager");

  const recruiterCall = deriveInteractionFromStructuredEmail({
    ...email,
    subject: "Confirmed phone interview with Avery Example (Technical Recruiter)",
    plainText: "Confirmed for Mon 7 Dec 2026 14:00 (GMT+2).",
  });
  assert.equal(recruiterCall.type, "Phone Call");
});

test("keeps confirmed interviews with quoted booking requests on the meeting parsing path", async () => {
  const email = {
    ...(await parseStructuredGmailEmail({ message: fixture })),
    subject: "Phone interview",
    calendar: null,
    calendarText: "",
    plainText:
      "Confirmed for 2026-12-09 at 14:00 UTC. Join https://meet.google.com/abc-defg-hij.\n> Select a time for your interview",
    htmlText: "<blockquote>Select a time for your interview</blockquote>",
  };
  const draft = deriveInteractionFromStructuredEmail(email);
  assert.equal(draft.type, "Phone Call");
  assert.equal(draft.meetingLink, "https://meet.google.com/abc-defg-hij");
  assert.equal(
    deriveInteractionFromStructuredEmail({ ...email, plainText: "Thanks!\n> Select a time for your interview" }).type,
    "Phone Call"
  );
});

test("uses the link beside the scheduling instruction when the anchor says here", async () => {
  const email = {
    ...(await parseStructuredGmailEmail({ message: fixture })),
    subject: "Phone interview",
    plainText: "",
    calendar: null,
    calendarText: "",
    htmlText:
      '<p><a href="https://example.test/about">About us</a></p><p>Select a time for your interview <a href="https://example.test/book?a=A&amp;b=B">here</a></p>',
  };
  assert.equal(
    deriveInteractionFromStructuredEmail(email).followUp,
    "Select an interview time: https://example.test/book?a=A&b=B"
  );
});

test("scopes Microsoft imports to the hiring company before displaying or classifying search hits", () => {
  const microsoft = { companyName: "Microsoft", roleTitle: "Senior Frontend Software Engineer" };
  const port = {
    from: "Port Recruiting <scheduler@comeet-notifications.com>",
    subject: "Updated: Video interview @ Port",
    snippet: "Sent on behalf of Port. Join via Microsoft Teams.",
  };
  const artlist = {
    from: "Artlist Recruiting <scheduler@careers.artlist.io>",
    subject: "Updated: Your phone interview with Artlist",
    snippet: "We are recruiting a Senior Frontend Software Engineer.",
  };
  assert.equal(belongsToOpportunityCompany(port, microsoft), false);
  assert.equal(belongsToOpportunityCompany(artlist, microsoft), false);
  assert.equal(belongsToOpportunityCompany(port, { companyName: "Port.io" }), true);
  assert.equal(
    belongsToOpportunityCompany(
      {
        from: "Microsoft <careers@email.careers.microsoft.com>",
        subject: "Thank you for your interest in Microsoft",
        snippet: "Thank you for your interest in the position",
      },
      microsoft
    ),
    true
  );
  assert.equal(
    belongsToOpportunityCompany(
      {
        ...port,
        from: "Recruiting <scheduler@comeet-notifications.com>",
        subject: "Your interview",
        snippet: "Sent on behalf of Microsoft",
      },
      microsoft
    ),
    true
  );
  assert.equal(
    belongsToOpportunityCompany(
      {
        from: "Lena <notifications@silverfort.comeet-notifications.com>",
        subject: "Senior Full Stack Software Engineer at Silverfort",
        snippet: "",
      },
      { companyName: "Silverfort" }
    ),
    true
  );
});

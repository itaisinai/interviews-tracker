import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "node:test";

import { prisma } from "../../lib/prisma.js";

import { searchGmailMessages } from "./gmail-search.js";
import { hasCompanyParticipant, isSchedulingPlatformDomain } from "./scheduling-platform.js";

test("recognizes scheduling platforms without matching lookalike domains", () => {
  for (const domain of ["cal.com", "calendly.com", "mail.calendly.com"]) {
    assert.equal(isSchedulingPlatformDomain(domain), true, domain);
  }
  for (const domain of ["local.com", "cal.com.example.org", null]) {
    assert.equal(isSchedulingPlatformDomain(domain), false, String(domain));
  }
});

test("identifies the company only from a participant's own domain", () => {
  const port = { companyName: "Port.io" };
  assert.equal(hasCompanyParticipant("Who: Dana dana@port.io", port), true);
  assert.equal(hasCompanyParticipant("Who: Dana dana@eu.port.io", port), true);
  assert.equal(hasCompanyParticipant("Who: Dana dana@port.co.il", port), true);
  assert.equal(hasCompanyParticipant("Who: Dana dana@support.com", port), false);
  assert.equal(hasCompanyParticipant("Who: Dana dana@port.com.attacker.org", port), false);
  assert.equal(hasCompanyParticipant("Who: Dana dana@port.attacker.co.il", port), false);
  assert.equal(hasCompanyParticipant("Who: Dana dana@other.com. We use Port", port), false);
  assert.equal(
    hasCompanyParticipant("dana@other.com https://teams.microsoft.com/l/1", { companyName: "Microsoft" }),
    false
  );
});

test("suggests a booking whose body names a company participant, and drops other companies' bookings", async (t) => {
  const secret = "scheduling-test";
  const settings = {
    GMAIL_CLIENT_ID: "test",
    GMAIL_CLIENT_SECRET: "test",
    GMAIL_REDIRECT_URI: "http://localhost/callback",
    GMAIL_TOKEN_ENCRYPTION_KEY: secret,
  };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", crypto.createHash("sha256").update(secret).digest(), iv);
  const encrypted = Buffer.concat([cipher.update("refresh", "utf8"), cipher.final()]);
  const refreshTokenEncrypted = [iv, cipher.getAuthTag(), encrypted]
    .map((part) => part.toString("base64url"))
    .join(".");

  const stub = (model: any, method: string, implementation: () => Promise<unknown>) => {
    const original = model[method];
    model[method] = implementation;
    t.after(() => {
      model[method] = original;
    });
  };
  stub(prisma.gmailConnection, "findUnique", async () => ({
    refreshTokenEncrypted,
    googleEmail: "candidate@example.test",
  }));
  stub(prisma.jobOpportunity, "findMany", async () => [{ id: "opportunity-1" }]);
  stub(prisma.gmailMessageState, "findMany", async () => []);
  stub(prisma.interaction, "findMany", async () => []);

  const bodies: Record<string, string> = {
    booking: "Who:\nDana Founder - Organizer\ndana@netz.com\nCandidate\ncandidate@example.test",
    other: "Who:\nSam Other - Organizer\nsam@other.com\nCall topic: like Netz",
  };
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(String(input));
    if (url.hostname === "oauth2.googleapis.com") return Response.json({ access_token: "test" });
    if (url.hostname !== "gmail.googleapis.com") return new Response("{}", { status: 503 });
    if (url.pathname.endsWith("/messages")) {
      const isBookingQuery = url.searchParams.get("q")?.includes("from:cal.com");
      return Response.json({ messages: isBookingQuery ? Object.keys(bodies).map((id) => ({ id })) : [] });
    }
    const id = url.pathname.split("/").pop() ?? "";
    return Response.json({
      id,
      threadId: `thread-${id}`,
      internalDate: "1798119439000",
      snippet: "Confirmed Your event has been scheduled",
      payload: {
        mimeType: "text/plain",
        headers: [
          { name: "Subject", value: "30 min call between Dana Founder and Candidate" },
          { name: "From", value: "Dana Founder <hello@cal.com>" },
        ],
        ...(url.searchParams.get("format") === "full"
          ? { body: { data: Buffer.from(bodies[id]).toString("base64url") } }
          : {}),
      },
    });
  });

  const result = await searchGmailMessages({
    companyId: "company-1",
    auth0Email: "candidate@example.test",
    jobOpportunityId: "opportunity-1",
    companyName: "Netz",
    roleTitle: "Fullstack Engineer",
  });

  assert.deepEqual(
    result.candidates.map(({ id, relevance }) => [id, relevance.isRelevant]),
    [["booking", true]]
  );
});

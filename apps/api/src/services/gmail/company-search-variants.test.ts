import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildCompanySearchVariants,
  buildGmailSearchQueries,
  buildRelatedSenderDomainSearchQueries,
  classifySearchCandidateFallback,
} from "./gmail-message-parser.js";
import { belongsToOpportunityCompany } from "./gmail-search.js";

// Companies with opportunities on 2026-12-07 and the names recruiters can use.
const shortNames = [
  "Alta",
  "Amazon",
  "April",
  "Artlist",
  "Blocks",
  "Celery",
  "Claroty",
  "CrowdStrike",
  "Daylight",
  "Echo",
  "Empathy",
  "Figma",
  "Guardio",
  "Hypernative",
  "Imagen",
  "LayerX",
  "Melio",
  "Microsoft",
  "Navina",
  "Notch",
  "Reevol",
  "SentinelOne",
  "ServiceNow",
  "Silverfort",
  "Sunflower",
  "Toko",
  "Traild",
  "Unframe",
  "WalkMe",
  "WeSki",
].map((name) => [name, name]);
const companies = [
  ...shortNames,
  ...["Act", "Charm", "Frame", "Grip", "Oasis", "Token", "Transmit", "Vero"].map((brand) => [
    brand + " Security",
    brand,
  ]),
  ["4M Analytics", "4M"],
  ["Lama AI", "Lama"],
  ["Port.io", "Port"],
  ["Riverside.fm", "Riverside"],
  ["nSure.ai", "nSure"],
];

for (const [companyName, brand] of companies) {
  test(companyName + " can find its recruiting mail without matching another tracked employer", () => {
    const aliases = [companyName.toLowerCase()];
    const queries = buildGmailSearchQueries(companyName, null, aliases);
    for (const name of new Set([companyName, brand])) {
      assert.ok(queries.some((query) => query.startsWith('"' + name + '" {')));
      const candidate = {
        subject: "Thanks for applying to " + name + "!",
        from: "Recruiting <jobs@example.org>",
        snippet: "",
      };
      for (const [other] of companies) {
        assert.equal(belongsToOpportunityCompany(candidate, { companyName: other }), other === companyName, other);
      }
    }
  });
}

test("a 4M application is relevant even when Gmail supplies only the short brand", () => {
  const candidate = { subject: "Thanks for applying to 4M!", from: "4M Hiring Team", snippet: "A role at 4M!" };
  const domains = buildRelatedSenderDomainSearchQueries("4M Analytics", ["4manalytics.com", "otheranalytics.com"]);
  assert.ok(domains.includes("from:4manalytics.com newer_than:365d"));
  assert.ok(domains.every((query) => !query.includes("otheranalytics")));
  const result = classifySearchCandidateFallback({
    ...candidate,
    companyName: "4M Analytics",
    messageId: "1",
    date: "",
  });
  assert.equal(result.isRelevant, true);
  for (const snippet of ["1h 4m", "on behalf of Analytics", "interview at 14M"]) {
    assert.equal(
      belongsToOpportunityCompany({ from: "Newsletter", subject: "", snippet }, { companyName: "4M Analytics" }),
      false
    );
  }
});

test("generic parts never become independent employer names or discover unrelated sender domains", () => {
  for (const generic of ["AI", "io", "Link", "app", "analytics", "security", "fm", "Ltd"]) {
    const company = "Example." + generic;
    assert.deepEqual(buildCompanySearchVariants(company, [generic]), [company, "Example"]);
    assert.deepEqual(buildRelatedSenderDomainSearchQueries(company, ["other-" + generic + ".com"], [generic]), []);
  }
});

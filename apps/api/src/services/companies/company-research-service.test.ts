import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCompanyResearchQueries,
  type CompanyResearchResult,
  CompanyResearchService,
  getMissingResearchFields,
} from "./company-research-service.js";
import type { CompanySearchProvider } from "./company-search-provider.js";
import { ExaCompanySearchProvider } from "./exa-company-search-provider.js";

test("skips funding searches when funding already exists", () => {
  const queries = buildCompanyResearchQueries({
    companyName: "Alta",
    existingCompanyData: {
      funding: "Seed round",
      employees: null,
      location: null,
      customersTraction: null,
      companyDescription: null,
      productDescription: null,
    },
  });

  assert.ok(!queries.some((query) => query.includes("funding investors rounds")));
});

test("forces research even when company already has complete data", () => {
  const queries = buildCompanyResearchQueries({
    companyName: "Notch",
    linkedinUrl: "https://www.linkedin.com/company/notch-ai/",
    forceResearch: true,
    existingCompanyData: {
      funding: "Seed round",
      investmentRounds: "Seed",
      employees: "11-50",
      location: "Tel Aviv",
      customersTraction: "Some traction",
      companyDescription: "Existing company description",
      productDescription: "Existing product description",
    },
  });

  assert.ok(queries.length > 0);
  assert.ok(queries.some((query) => query.includes("funding investors rounds")));
  assert.ok(queries.some((query) => query.includes("linkedin.com/company")));
});

test("plans missing research fields", () => {
  const missing = getMissingResearchFields({
    funding: null,
    investmentRounds: null,
    employees: null,
    location: null,
    customersTraction: null,
    companyDescription: null,
    productDescription: null,
  });

  assert.deepEqual(missing, {
    funding: true,
    employees: true,
    location: true,
    traction: true,
    descriptions: true,
  });
});

test("forced research promotes fresh size evidence even when a conflicting size was saved", async () => {
  const provider: CompanySearchProvider = {
    async search() {
      return [
        {
          title: "Alta - Crunchbase Company Profile & Funding",
          url: "https://www.crunchbase.com/organization/alta",
          publishedDate: null,
          author: null,
          text: "Alta is a seed-stage company with 11-50 employees and offices in San Francisco.",
          highlights: ["11-50 employees", "Seed"],
        },
        {
          title: "Alta | LinkedIn",
          url: "https://www.linkedin.com/company/alta/",
          publishedDate: null,
          author: null,
          text: "Alta",
          highlights: [],
        },
      ];
    },
  };

  const service = new CompanyResearchService(provider, async ({ companyName }) => ({
    companyName,
    companySearchName: null,
    linkedinUrl: null,
    funding: null,
    totalRaised: null,
    roundsCount: null,
    latestRound: null,
    investors: [],
    investmentRounds: null,
    employees: null,
    location: null,
    domains: [],
    customersTraction: null,
    companyDescription: null,
    productDescription: null,
    sourceUrls: ["https://www.crunchbase.com/organization/alta"],
    confidence: "LOW",
    rawImportantNotes: [],
  }));

  const result = await service.research({
    companyName: "Alta",
    forceResearch: true,
    existingCompanyData: { employees: "1-10", linkedinUrl: "https://www.linkedin.com/company/other/" },
  });

  assert.equal(result.employees, "11-50");
  assert.equal(result.linkedinUrl, "https://www.linkedin.com/company/alta/");
  assert.ok(
    result.rawImportantNotes.some(
      (note) => note.toLowerCase().includes("employees") && note.toLowerCase().includes("crunchbase")
    )
  );
});

test("filters malformed URLs from evidence results", async () => {
  const provider: CompanySearchProvider = {
    async search() {
      return [
        {
          title: "Valid Result",
          url: "https://example.com/company",
          publishedDate: null,
          author: null,
          text: "Valid company info",
          highlights: [],
        },
        {
          title: "Malformed URL Result",
          url: "https://",
          publishedDate: null,
          author: null,
          text: "Another result",
          highlights: [],
        },
        {
          title: "Empty hostname",
          url: "http://",
          publishedDate: null,
          author: null,
          text: "More info",
          highlights: [],
        },
      ];
    },
  };

  const service = new CompanyResearchService(provider, async () => ({
    companyName: "Test Company",
    companySearchName: null,
    linkedinUrl: null,
    funding: null,
    totalRaised: null,
    roundsCount: null,
    latestRound: null,
    investors: [],
    investmentRounds: null,
    employees: null,
    location: null,
    domains: [],
    customersTraction: null,
    companyDescription: null,
    productDescription: null,
    sourceUrls: ["https://", "http://valid-extracted.com"],
    confidence: "LOW",
    rawImportantNotes: [],
  }));

  const result = await service.research({
    companyName: "Test Company",
    existingCompanyData: {},
  });

  // Should only include valid URLs from evidence and extracted sources
  assert.ok(result.sourceUrls.includes("https://example.com/company"));
  assert.ok(result.sourceUrls.includes("http://valid-extracted.com"));
  assert.ok(!result.sourceUrls.includes("https://"));
  assert.ok(!result.sourceUrls.includes("http://"));
  assert.equal(result.sourceUrls.length, 2);
});

const buildotsUrl = "https://www.linkedin.com/company/buildots/";
const buildotsDraft: CompanyResearchResult = {
  companyName: "Buildots",
  companySearchName: null,
  linkedinUrl: "https://www.linkedin.com/company/unverified/",
  funding: null,
  totalRaised: null,
  roundsCount: null,
  latestRound: null,
  investors: [],
  investmentRounds: null,
  employees: null,
  location: null,
  domains: [],
  customersTraction: null,
  companyDescription: null,
  productDescription: null,
  sourceUrls: [],
  confidence: "LOW",
  rawImportantNotes: [],
};

const completeBuildotsData = {
  funding: "Venture-backed",
  totalRaised: "$297M",
  latestRound: "$130M",
  investors: ["Qumra Capital"],
  employees: "201-500",
  location: "Tel Aviv",
  customersTraction: "Construction companies",
  companyDescription: "Construction intelligence platform",
  productDescription: "Tracks construction progress",
};

test("reads the verified Buildots profile and passes official funding announcements to the extractor", async (context) => {
  const announcementUrl = "https://buildots.com/blog/funding-round-130m-control-tower-ai-buildout/";
  const linkedinText =
    "Headquarters: Tel Aviv-Yafo, Israel\n- Homepage: buildots.com\n- Company Size: 201-500 employees";
  const fundingText = "Buildots raised $130M led by O.G. Venture Partners, with Qumra Capital. Total raised: $297M.";
  const fetch = context.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    if (url.endsWith("/contents")) {
      assert.deepEqual(body.urls, [buildotsUrl]);
      return Response.json({ results: [{ title: "Buildots", url: buildotsUrl, text: linkedinText }] });
    }
    if (body.includeDomains?.includes("linkedin.com")) {
      return Response.json({ results: [{ title: "Buildots | LinkedIn", url: buildotsUrl }] });
    }
    if (body.includeDomains) {
      assert.deepEqual(body.includeDomains, ["buildots.com"]);
      assert.equal(body.category, undefined);
      return Response.json({
        results: [
          { title: "Buildots fundraising", url: announcementUrl, text: fundingText },
          { title: "Unrelated announcement", url: "https://other-buildots.com/news", text: "Raised $999M" },
        ],
      });
    }
    return Response.json({ results: [] });
  });

  const service = new CompanyResearchService(new ExaCompanySearchProvider("test-key"), async ({ evidence }) => {
    assert.deepEqual(
      evidence.find((group) => group.kind === "linkedin-profile")?.results.map(({ text }) => text),
      [linkedinText]
    );
    assert.deepEqual(
      evidence.find((group) => group.kind === "company-funding")?.results.map(({ url, text }) => ({ url, text })),
      [{ url: announcementUrl, text: fundingText }]
    );
    return {
      ...buildotsDraft,
      funding: "$130M announced",
      totalRaised: "$297M",
      latestRound: "$130M",
      investors: ["O.G. Venture Partners", "Qumra Capital"],
      employees: "201-500",
      location: "Tel Aviv-Yafo, Israel",
    };
  });

  const result = await service.research({ companyName: "Buildots", forceResearch: true });

  assert.ok(fetch.mock.calls.some(({ arguments: [url] }) => String(url).endsWith("/contents")));
  assert.equal(result.linkedinUrl, buildotsUrl);
  assert.equal(result.funding, "$130M announced");
  assert.equal(result.totalRaised, "$297M");
  assert.deepEqual(result.investors, ["O.G. Venture Partners", "Qumra Capital"]);
  assert.equal(result.employees, "201-500");
  assert.equal(result.location, "Tel Aviv-Yafo, Israel");
  assert.deepEqual(result.sourceUrls, [buildotsUrl, announcementUrl]);
});

test("discovers the Buildots LinkedIn company page through Exa when only LinkedIn is missing", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async () =>
    Response.json({
      results: [
        { title: "Buildots | LinkedIn", url: "https://www.linkedin.com/in/buildots/" },
        { title: "Buildots Group | LinkedIn", url: "https://www.linkedin.com/company/buildots-group/" },
        { title: "Buildots | LinkedIn", url: "https://linkedin.com.example.com/company/buildots/" },
        { title: "Buildots | LinkedIn", url: "https://uk.linkedin.com/company/buildots?trk=public" },
        { title: "Buildots | LinkedIn", url: buildotsUrl },
      ],
    })
  );
  const service = new CompanyResearchService(new ExaCompanySearchProvider("test-key"), async ({ linkedinUrl }) => {
    assert.equal(linkedinUrl, buildotsUrl);
    return buildotsDraft;
  });

  const result = await service.research({ companyName: "Buildots", existingCompanyData: completeBuildotsData });

  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments as unknown as [string, RequestInit];
  assert.equal(url, "https://api.exa.ai/search");
  assert.deepEqual(JSON.parse(String(options.body)), {
    query: "Buildots official LinkedIn company page",
    type: "auto",
    numResults: 5,
    includeDomains: ["linkedin.com"],
  });
  assert.equal(result.linkedinUrl, buildotsUrl);
  assert.equal(result.sourceUrls.length, 1);
});

test("leaves LinkedIn empty when evidence has conflicting company pages or the extractor supplies an unverified URL", async () => {
  const provider: CompanySearchProvider = {
    async search(query, scope) {
      const candidates =
        scope === "linkedin-company"
          ? [
              { title: "Buildots | LinkedIn", url: buildotsUrl },
              { title: "Buildots | LinkedIn", url: "https://www.linkedin.com/company/other-buildots/" },
            ]
          : query.includes("company website")
            ? [{ title: "Buildots", url: "https://buildots.com/" }]
            : [];
      return candidates.map((candidate) => ({
        ...candidate,
        publishedDate: null,
        author: null,
        text: null,
        highlights: [],
      }));
    },
  };
  const service = new CompanyResearchService(provider, async ({ linkedinUrl }) => {
    assert.equal(linkedinUrl, null);
    return buildotsDraft;
  });

  const result = await service.research({ companyName: "Buildots", forceResearch: true });

  assert.equal(result.linkedinUrl, null);
  assert.deepEqual(result.sourceUrls, ["https://buildots.com/"]);
});

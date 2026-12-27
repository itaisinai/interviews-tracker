import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import test from "node:test";

import { linkedinJobIdentity } from "@interviews-tracker/core";

import { previewLinkedinJob, saveLinkedinJob } from "./linkedin-preview.js";

const noMatch = async () => null;
const id = String(randomInt(1e8));
const url = `https://www.linkedin.com/jobs/view/${id}/`;
const owner = randomUUID();
const company = randomUUID();
const role = randomUUID();

test("canonical identity accepts tracked, localized and search links and rejects unrelated hosts", () => {
  for (const value of [
    url + "?trackingId=" + randomUUID(),
    url.replace("www.", "il.").replace(id, role + "-" + id),
    "https://www.linkedin.com/jobs/search/?currentJobId=" + id,
  ]) {
    assert.deepEqual(linkedinJobIdentity(value), { sourceUrl: url, linkedinJobId: id });
  }
  for (const value of [
    url.replace("linkedin.com", "linkedin.com.invalid"),
    url.replace(id, "senior-engineer"),
    url.replace("https:", "http:"),
  ])
    assert.equal(linkedinJobIdentity(value), null);
});

test("existing posting short-circuits providers and remains scoped to its owner", async (t) => {
  const slug = randomUUID();
  const lookup = t.mock.fn(async (_owner: string, _id: string) => ({ slug }));
  assert.deepEqual(await previewLinkedinJob({ url }, owner, lookup), { kind: "existing", slug });
  assert.deepEqual(lookup.mock.calls[0].arguments, [owner, id]);
});

test("wrong listing and unavailable content request the description without calling the model", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ results: [{ url: url + "other/", text: role.repeat(8) }] })
  );
  process.env.EXA_API_KEY ||= randomUUID();
  assert.equal((await previewLinkedinJob({ url }, owner, noMatch)).kind, "needs-description");
});

test("supplied description produces editable fields and a verified classification quote", async (t) => {
  process.env.OPENAI_API_KEY ||= randomUUID();
  const evidence = role;
  const result = {
    company: { name: company },
    opportunity: { title: role, roleFamily: role, classificationEvidence: evidence },
    metadata: { source: "LINKEDIN", sourceUrl: url, extractedAt: new Date().toISOString() },
  };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] })
  );
  const input = { url, description: company + " " + role };
  const response = await previewLinkedinJob(input, owner, noMatch);
  assert.equal(response.kind, "draft");
  if (response.kind !== "draft") assert.fail();
  assert.equal(response.draft.companyName, company);
  assert.equal(response.draft.roleFamily, role);
  assert.equal(response.draft.location, "");
  assert.equal(response.evidence, role);
  result.opportunity.classificationEvidence = randomUUID();
  const other = await previewLinkedinJob(input, owner, noMatch);
  assert.equal(other.kind === "draft" && other.draft.roleFamily, "");
  assert.equal(fetch.mock.callCount(), 2);
  const slug = randomUUID();
  const write = t.mock.fn(
    async (_input: Parameters<NonNullable<Parameters<typeof saveLinkedinJob>[3]>>[0], _owner: string) => ({ slug })
  );
  assert.deepEqual(await saveLinkedinJob({ url, draft: response.draft }, owner, noMatch, write), { slug });
  const [saved, user] = write.mock.calls[0].arguments;
  assert.equal(user, owner);
  assert.equal(saved.source, "LINKEDIN");
  assert.equal(saved.jobUrl, url);
  assert.equal(saved.linkedinJobId, id);
  assert.equal(saved.status, "RESEARCH_LEAD");
  assert.equal(saved.pipelineType, "POTENTIAL");
  assert.equal(saved.postingFields?.roleFamily, role);
  assert.deepEqual(await saveLinkedinJob({ url, draft: response.draft }, owner, async () => ({ slug })), { slug });
  await assert.rejects(saveLinkedinJob({ url, draft: { ...response.draft, roleTitle: " " } }, owner));
});

test("tracked URL resolves the matching posting before extraction", async (t) => {
  process.env.EXA_API_KEY ||= randomUUID();
  process.env.OPENAI_API_KEY ||= randomUUID();
  const title = randomUUID();
  const description = [company, title, role].join(" ");
  const lookup = t.mock.fn(noMatch);
  const fetch = t.mock.method(globalThis, "fetch", async (target: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    if (target === "https://api.exa.ai/contents") {
      assert.deepEqual(body.urls, [url]);
      return Response.json({
        results: [
          { url: url.replace(id, String(Number(id) + 1)), text: randomUUID() },
          { url: url + "?trackingId=" + randomUUID(), title, text: description },
        ],
      });
    }
    assert.match(body.messages[1].content, new RegExp(description));
    const normalized = {
      company: { name: company },
      opportunity: { title },
      metadata: {
        source: "LINKEDIN",
        sourceUrl: url,
        extractedAt: new Date().toISOString(),
      },
    };
    return Response.json({ choices: [{ message: { content: JSON.stringify(normalized) } }] });
  });
  const result = await previewLinkedinJob({ url: url + "?refId=" + randomUUID() }, owner, lookup);
  assert.equal(result.kind === "draft" && result.draft.roleTitle, title);
  assert.equal(fetch.mock.callCount(), 2);
});

test("recovers a matching indexed description even with a sign-in navigation header", async (t) => {
  const { ExaJobSearchProvider } = await import("../job-search/exa-job-search-provider.js");
  const text = ["Sign in", "About the job", company, role].join("\n");
  const fetch = t.mock.method(globalThis, "fetch", async (target: string) =>
    Response.json({
      results: target.endsWith("/contents") ? [] : [{ url, title: role, text }],
    })
  );
  const result = await new ExaJobSearchProvider(randomUUID()).getJobDetails(url);
  assert.equal(result.fullDescription, text);
  assert.equal(fetch.mock.callCount(), 2);
});

test("link alone produces a draft from the public posting when the index has no match", async (t) => {
  process.env.EXA_API_KEY ||= randomUUID();
  process.env.OPENAI_API_KEY ||= randomUUID();
  const description = [role, company, randomUUID()].join(" ");
  t.mock.method(globalThis, "fetch", async (target: string, options: RequestInit) => {
    if (target.startsWith("https://api.exa.ai/")) return Response.json({ results: [] });
    if (target === url) {
      const posting = { "@type": "JobPosting", title: role, hiringOrganization: { name: company }, description, url };
      return new Response(`<script type="application/ld+json">${JSON.stringify(posting)}</script>`, {
        headers: { "content-type": "text/html" },
      });
    }
    const body = JSON.parse(String(options.body));
    assert.ok(body.messages[1].content.includes(description));
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              company: { name: company },
              opportunity: { title: role },
              metadata: { source: "LINKEDIN", sourceUrl: url, extractedAt: new Date().toISOString() },
            }),
          },
        },
      ],
    });
  });
  const result = await previewLinkedinJob({ url }, owner, noMatch);
  assert.equal(result.kind === "draft" && result.draft.companyName, company);
});

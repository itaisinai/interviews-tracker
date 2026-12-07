import { z } from "zod";

import { linkedinDraftSchema, linkedinJobIdentity, type LinkedinPreview } from "@interviews-tracker/core";

import { prisma } from "../../lib/prisma.js";
import { hasJobText, JobLookupError } from "../job-search/exa-job-search-provider.js";
import { getJobSearchService } from "../job-search/job-search-service.js";
import { createOpportunity } from "../opportunities/opportunity-service.js";

import { linkedinJobImportInputSchema, OpenAiLinkedinJobNormalizer } from "./linkedin-job-import-service.js";

import { readPublicLinkedinPosting } from "./public-linkedin-posting.js";

const identitySchema = z
  .string()
  .max(16000)
  .transform(linkedinJobIdentity)
  .pipe(
    z.object({
      sourceUrl: z.string(),
      linkedinJobId: z.string(),
    })
  );
const previewSchema = z.object({ url: identitySchema, description: z.string().trim().min(20).max(60000).optional() });
const saveSchema = z.object({
  url: identitySchema,
  draft: linkedinDraftSchema.extend({
    companyName: z.string().trim().min(1).max(500),
    roleTitle: z.string().trim().min(1).max(500),
  }),
});

async function findExisting(ownerEmail: string, linkedinJobId: string) {
  return prisma.jobOpportunity.findFirst({ where: { ownerEmail, linkedinJobId }, select: { slug: true } });
}

export async function previewLinkedinJob(
  body: unknown,
  ownerEmail: string,
  lookup = findExisting
): Promise<LinkedinPreview> {
  const { url, description } = previewSchema.parse(body);
  const existing = await lookup(ownerEmail, url.linkedinJobId);
  if (existing) return { kind: "existing", slug: existing.slug };
  let text = description;
  if (!text) {
    try {
      const job = await getJobSearchService().getJobDetails(url.sourceUrl);
      const content = job.fullDescription?.trim();
      if (!hasJobText(content)) throw new Error("Incomplete posting");
      text = [
        job.title === "Unknown Position" ? "" : job.title,
        job.companyName === "Unknown Company" ? "" : job.companyName,
        content,
      ]
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 60000);
    } catch (error) {
      text = await readPublicLinkedinPosting(url.sourceUrl);
      if (!text)
        return {
          kind: "needs-description",
          message:
            error instanceof JobLookupError ? error.message : "The job lookup service could not complete the request.",
        };
    }
  }
  const normalized = await new OpenAiLinkedinJobNormalizer().normalize(
    linkedinJobImportInputSchema.parse({
      ...url,
      descriptionText: text,
    })
  );
  const role = normalized.opportunity;
  const quote = role.classificationEvidence?.trim();
  const evidence = quote && text.toLowerCase().includes(quote.toLowerCase()) ? quote : "";
  return {
    kind: "draft",
    evidence,
    draft: linkedinDraftSchema.parse({
      companyName: normalized.company.name,
      roleTitle: role.title,
      roleFamily: evidence ? (role.roleFamily ?? "") : "",
      seniority: evidence ? (role.seniority ?? "") : "",
      compensation: role.compensation ?? "",
      location: role.location ?? "",
      workplaceType: role.workplaceType ?? "",
      employmentType: role.employmentType ?? "",
      technologies: role.technologies,
      notes: [role.summary, ...role.responsibilities, ...role.requirements, ...role.niceToHave]
        .filter(Boolean)
        .join("\n"),
    }),
  };
}

export async function saveLinkedinJob(
  body: unknown,
  ownerEmail: string,
  lookup = findExisting,
  create: (
    input: Parameters<typeof createOpportunity>[0],
    ownerEmail: string
  ) => Promise<{ slug: string }> = createOpportunity
) {
  const { url, draft } = saveSchema.parse(body);
  const existing = await lookup(ownerEmail, url.linkedinJobId);
  if (existing) return existing;
  const { companyName, roleTitle, compensation, notes, ...postingFields } = draft;
  const saved = await create(
    {
      ...url,
      jobUrl: url.sourceUrl,
      companyName,
      roleTitle,
      postingFields,
      compensationNotes: compensation || null,
      notes: notes || null,
      domainIds: [],
      pipelineType: "POTENTIAL",
      status: "RESEARCH_LEAD",
      source: "LINKEDIN",
    },
    ownerEmail
  );
  return { slug: saved.slug };
}

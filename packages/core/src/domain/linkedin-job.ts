import { z } from "zod";

export function linkedinJobIdentity(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !/^(?:[a-z]{2,3}\.)?linkedin\.com$/i.test(url.hostname)
  )
    return null;
  const direct = url.pathname.match(/^\/jobs\/view\/(?:[^/]+-)?(\d+)\/?$/);
  const id =
    direct?.[1] ??
    (/^\/jobs\/(?:search|collections)(?:\/|$)/.test(url.pathname) ? url.searchParams.get("currentJobId") : null);
  if (!id || !/^\d{1,24}$/.test(id)) return null;
  return { linkedinJobId: id, sourceUrl: `https://www.linkedin.com/jobs/view/${id}/` };
}

const field = z.string().trim().max(4000);
export const postingFieldsSchema = z.object({
  roleFamily: field,
  seniority: field,
  location: field,
  workplaceType: field,
  employmentType: field,
  technologies: z.array(field).max(150),
});

export const linkedinDraftSchema = postingFieldsSchema.extend({
  companyName: field,
  roleTitle: field,
  compensation: field,
  notes: z.string().max(60000),
});
export type LinkedinDraft = z.infer<typeof linkedinDraftSchema>;
export type LinkedinPreview =
  | { kind: "existing"; slug: string }
  | { kind: "needs-description"; message?: string }
  | { kind: "draft"; draft: LinkedinDraft; evidence: string };

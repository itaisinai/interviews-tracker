import { linkedinJobIdentity } from "@interviews-tracker/core";

import { hasJobText } from "../job-search/exa-job-search-provider.js";

// LinkedIn publishes the job description as schema.org JobPosting data on public job pages.
export async function readPublicLinkedinPosting(sourceUrl: string): Promise<string | undefined> {
  const identity = linkedinJobIdentity(sourceUrl);
  if (!identity) return;
  let url = identity.sourceUrl;
  const signal = AbortSignal.timeout(6000);
  try {
    for (let request = 0; request < 3; request++) {
      const response = await fetch(url, { redirect: "manual", signal, headers: { Accept: "text/html" } });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location) return;
        const next = new URL(location, url);
        if (
          linkedinJobIdentity(next.href)?.linkedinJobId !== identity.linkedinJobId ||
          !next.pathname.startsWith("/jobs/view/")
        )
          return;
        url = next.href;
        continue;
      }
      if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
        await response.body?.cancel();
        return;
      }
      const html = await response.text();
      for (const script of html.matchAll(
        /<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
      )) {
        let data;
        try {
          data = JSON.parse(script[1]);
        } catch {
          continue;
        }
        const nodes = Array.isArray(data) ? data : (data?.["@graph"] ?? [data]);
        if (!Array.isArray(nodes)) continue;
        for (const job of nodes) {
          if (job?.["@type"] !== "JobPosting" || typeof job.description !== "string") continue;
          if (job.url && linkedinJobIdentity(String(job.url))?.linkedinJobId !== identity.linkedinJobId) continue;
          const description = job.description
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/gi, " ")
            .replace(/&amp;/gi, "&")
            .replace(/\s+/g, " ")
            .trim();
          if (hasJobText(description)) {
            return [
              job.title,
              job.hiringOrganization?.name,
              job.jobLocation?.address?.addressLocality,
              job.employmentType,
              description,
            ]
              .filter(Boolean)
              .join("\n\n")
              .slice(0, 60000);
          }
        }
      }
      return;
    }
  } catch {
    // Private, expired, and temporarily unavailable postings may have no accessible description.
    return;
  }
}

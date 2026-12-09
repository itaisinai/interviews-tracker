import { logger } from "../../lib/logger.js";

import type { CompanySearchProvider, SearchResult } from "./company-search-provider.js";
import { linkedinCompanyPageUrl } from "./linkedin-company-evidence.js";

export type ResearchEvidence = {
  query: string;
  results: SearchResult[];
  kind?: "linkedin-profile" | "company-funding";
};

function webUrl(value: string) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.port ? url : null;
  } catch {
    return null;
  }
}

function websiteFromProfile(profile: SearchResult | null) {
  const profileText = [profile?.text, ...(profile?.highlights ?? [])].join("\n");
  const website = /^(?:[-*][ \t]+)?(?:\*\*)?(?:Website|Homepage)(?:\*\*)?[ \t]*(?::[ \t]*|\r?\n[ \t]*)(\S+)/im.exec(
    profileText
  )?.[1];
  if (!website) return null;

  const link = website.match(/\]\(([^)]+)\)/)?.[1] ?? website.replace(/^<|>$/g, "");
  const url = webUrl(/^https?:\/\//i.test(link) ? link : `https://${link}`);
  const host = url?.hostname.replace(/^www\./, "");
  return host && host !== "linkedin.com" && !host.endsWith(".linkedin.com") && /[a-z]\.[a-z]/i.test(host) ? host : null;
}

function websiteFromCompanyResults(name: string, results: SearchResult[]) {
  const companyLabel = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const hosts = new Set<string>();

  for (const result of results) {
    const url = webUrl(result.url);
    const host = url?.hostname.replace(/^www\./, "");
    const hostLabel = host?.split(".")[0]?.replace(/-/g, "");
    const titleLabel = result.title.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (host && url?.pathname === "/" && companyLabel === hostLabel && titleLabel.startsWith(companyLabel)) {
      hosts.add(host);
    }
  }

  return hosts.size === 1 ? [...hosts][0] : null;
}

function hasContent(result: SearchResult) {
  return Boolean(result.text?.trim() || result.highlights.length);
}

export async function collectCompanyPrimaryEvidence(
  provider: CompanySearchProvider,
  companyName: string,
  linkedinUrl: string | null,
  results: SearchResult[],
  needs: { profile: boolean; funding: boolean }
): Promise<ResearchEvidence[]> {
  const evidence: ResearchEvidence[] = [];
  const profileUrl = linkedinUrl ? linkedinCompanyPageUrl(linkedinUrl) : null;
  let profile: SearchResult | null = null;

  if (profileUrl && (needs.profile || needs.funding)) {
    const query = `${companyName} LinkedIn company website, company size employee range, and headquarters city and country`;
    try {
      const page = await provider.getPageContents?.(profileUrl, query);
      if (page && linkedinCompanyPageUrl(page.url) === profileUrl && hasContent(page)) {
        profile = page;
        evidence.push({ query, kind: "linkedin-profile", results: [page] });
      }
    } catch (error) {
      logger.error("company_linkedin_contents_failed", error, { companyName });
    }
  }

  if (!needs.funding) return evidence;

  const domain = websiteFromProfile(profile) ?? websiteFromCompanyResults(companyName, results);
  if (!domain) return evidence;

  const query = `${companyName} latest funding raised investors, total capital raised, and funding round announcements`;
  try {
    const announcements = (await provider.search(query, { domain })).filter((result) => {
      const host = webUrl(result.url)?.hostname;
      return (host === domain || host?.endsWith(`.${domain}`)) && hasContent(result);
    });
    if (announcements.length) evidence.push({ query, kind: "company-funding", results: announcements });
  } catch (error) {
    logger.error("company_funding_sources_failed", error, { companyName, domain });
  }

  return evidence;
}

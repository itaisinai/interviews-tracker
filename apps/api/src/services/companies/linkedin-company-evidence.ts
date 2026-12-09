import type { SearchResult } from "./company-search-provider.js";

function normalizeName(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function linkedinCompanyPageUrl(value: string) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) return null;
    if (url.hostname !== "linkedin.com" && !url.hostname.endsWith(".linkedin.com")) return null;

    const slug = /^\/company\/([a-z0-9_-]+)\/?$/i.exec(url.pathname)?.[1];
    return slug ? `https://www.linkedin.com/company/${slug.toLowerCase()}/` : null;
  } catch {
    return null;
  }
}

export function findLinkedinCompanyPage(names: string[], results: SearchResult[]) {
  const normalizedNames = new Set(names.map(normalizeName));
  const matches = new Map<string, SearchResult>();

  for (const result of results) {
    const title = normalizeName(result.title.replace(/\s+\|\s+LinkedIn\s*$/i, ""));
    if (!normalizedNames.has(title)) continue;

    const url = linkedinCompanyPageUrl(result.url);
    if (url && !matches.has(url)) matches.set(url, result);
  }

  if (matches.size !== 1) return null;

  const [[url, result]] = matches;
  return { url, result };
}

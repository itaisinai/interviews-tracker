import { createTimer } from "../../lib/logger.js";

import type { CompanySearchProvider, SearchResult } from "./company-search-provider.js";

type ExaResult = {
  title?: string;
  url?: string;
  publishedDate?: string | null;
  author?: string | null;
  text?: string | null;
  highlights?: string[];
  id?: string;
};

type ExaResponse = {
  results?: ExaResult[];
};

function toSearchResult(result: ExaResult): SearchResult | null {
  if (!result.url || !result.title) return null;

  return {
    title: result.title,
    url: result.url,
    publishedDate: result.publishedDate ?? null,
    author: result.author ?? null,
    text: result.text ?? null,
    highlights: Array.isArray(result.highlights)
      ? result.highlights.filter((highlight) => typeof highlight === "string" && highlight.trim().length > 0)
      : [],
  };
}

export class ExaCompanySearchProvider implements CompanySearchProvider {
  constructor(private readonly apiKey = process.env.EXA_API_KEY) {}

  async search(query: string, scope?: "linkedin-company" | { domain: string }): Promise<SearchResult[]> {
    if (!this.apiKey) {
      throw new Error("EXA_API_KEY is required for company research.");
    }

    const domain = typeof scope === "object" ? scope.domain : undefined;
    const includeDomains = domain ? [domain] : scope === "linkedin-company" ? ["linkedin.com"] : undefined;
    const timer = createTimer("search", "exa company search", { query, scope: domain ?? scope });
    const response = await fetch("https://api.exa.ai/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
      },
      body: JSON.stringify({
        query,
        type: "auto",
        numResults: 5,
        ...(includeDomains ? { includeDomains } : { category: "company", text: true }),
        ...(domain && {
          contents: {
            text: { maxCharacters: 6_000 },
            highlights: { query, maxCharacters: 1_500 },
          },
        }),
      }),
      signal: scope ? AbortSignal.timeout(10_000) : undefined,
    });

    if (!response.ok) {
      timer.fail(new Error(`Exa search failed: ${response.status}`), { query });
      throw new Error(`Exa search failed: ${response.status} ${await response.text()}`);
    }

    const payload = (await response.json()) as ExaResponse;
    const results = (payload.results ?? []).map(toSearchResult).filter((result) => result !== null);
    const hydrated = scope ? results : await this.hydrateMissingContents(results, query);
    timer.end({ results: hydrated.length });
    return hydrated;
  }

  async getPageContents(url: string, query: string): Promise<SearchResult | null> {
    const timer = createTimer("search", "exa company page contents", { url });
    const response = await this.requestContents(
      {
        urls: [url],
        text: { maxCharacters: 12_000 },
        highlights: { query, maxCharacters: 1_600 },
      },
      AbortSignal.timeout(10_000)
    );
    if (!response.ok) {
      timer.fail(new Error(`Exa contents failed: ${response.status}`));
      return null;
    }

    const payload = (await response.json()) as ExaResponse;
    const result = payload.results?.[0];
    timer.end({ found: Boolean(result?.text) });
    return result ? toSearchResult(result) : null;
  }

  private requestContents(body: object, signal?: AbortSignal) {
    if (!this.apiKey) throw new Error("EXA_API_KEY is required for company research.");
    return fetch("https://api.exa.ai/contents", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": this.apiKey },
      body: JSON.stringify(body),
      signal,
    });
  }

  private async hydrateMissingContents(results: SearchResult[], query: string) {
    const missing = results.filter(
      (result) => !result.text || result.text.trim().length === 0 || result.highlights.length === 0
    );

    if (missing.length === 0) {
      return results;
    }

    const contentsTimer = createTimer("search", "exa contents", { query, urls: missing.length });
    const response = await this.requestContents({
      urls: missing.map((result) => result.url),
      text: true,
      highlights: {
        query,
        numSentences: 3,
        highlightsPerUrl: 3,
      },
      livecrawl: "fallback",
    });

    if (!response.ok) {
      contentsTimer.fail(new Error(`Exa contents failed: ${response.status}`), { query });
      return results;
    }

    const payload = (await response.json()) as ExaResponse;
    const merged = new Map(results.map((result) => [result.url, result]));

    for (const content of payload.results ?? []) {
      const url = content.url ?? content.id;

      if (!url || !merged.has(url)) {
        continue;
      }

      const current = merged.get(url);

      if (!current) {
        continue;
      }

      merged.set(url, {
        ...current,
        title: content.title ?? current.title,
        publishedDate: content.publishedDate ?? current.publishedDate,
        author: content.author ?? current.author,
        text: content.text ?? current.text,
        highlights: content.highlights?.length ? content.highlights : current.highlights,
      });
    }

    contentsTimer.end({ hydrated: missing.length });
    return [...merged.values()];
  }
}

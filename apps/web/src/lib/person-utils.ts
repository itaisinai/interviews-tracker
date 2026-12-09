import type { Person, PersonResearchResult } from "./types";

/**
 * Normalize company name for comparison
 * Handles: "Alta | AI GTM System" → "alta", "Company Inc." → "company"
 */
function normalizeCompanyName(name: string): string {
  return name
    .toLowerCase()
    .split("|")[0] // Take only the first part before pipe separator
    .replace(/\s+(inc|llc|ltd|corp|corporation|company|co)\.?$/i, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

/**
 * Detect if person's researched current company doesn't match the opportunity company
 */
export function detectCompanyMismatch(person: Person, opportunityCompanyName: string): boolean {
  const company = getResearchedCompanyName(person);
  if (!company) return false;

  const personCompany = normalizeCompanyName(company);
  const opportunityCompany = normalizeCompanyName(opportunityCompanyName);

  return Boolean(personCompany && opportunityCompany && personCompany !== opportunityCompany);
}

export function getResearchedCompanyName(person: Person): string | null {
  if (!person.research) return null;
  if (typeof person.company === "string") return person.company;

  const { experience } = person.research;
  if (!Array.isArray(experience)) return null;

  const entries = experience as NonNullable<PersonResearchResult["research"]["experience"]>;
  const current = entries.find(
    (entry) =>
      typeof entry?.company === "string" &&
      Array.isArray(entry.positions) &&
      entry.positions.some(
        (position) => typeof position?.dates === "string" && /\b(present|current)\b/i.test(position.dates)
      )
  );
  return current?.company ?? null;
}

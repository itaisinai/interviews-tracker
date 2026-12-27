import { buildCompanySearchTokens } from "./company-search-variants.js";

const schedulingPlatformDomains = ["cal.com", "calendly.com"];

/** Booking emails come from the platform's address, so the sender never names the employer. */
export function isSchedulingPlatformDomain(domain: string | null | undefined) {
  return schedulingPlatformDomains.some((platform) => domain === platform || domain?.endsWith(`.${platform}`));
}

export function buildSchedulingPlatformSearchQuery(companyVariant: string) {
  const senders = schedulingPlatformDomains.map((domain) => `from:${domain}`).join(" ");
  return `"${companyVariant}" {${senders}} newer_than:365d`;
}

/** True when a participant's email address in the booking belongs to the company. A label must
 * equal the brand: a substring would let "Port" claim an address at support.com. */
export function hasCompanyParticipant(
  bodyText: string,
  company: { companyName: string; companySearchName?: string | null }
) {
  const tokens = new Set(buildCompanySearchTokens(company.companyName, [company.companySearchName]));
  const domains = Array.from(bodyText.toLowerCase().matchAll(/[\w.+-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/g), (m) => m[1]);
  return domains.some(
    (domain) =>
      !isSchedulingPlatformDomain(domain) &&
      domain
        .split(".")
        .slice(0, -1)
        .some((label) => tokens.has(label) || tokens.has(label.replace(/-/g, "")))
  );
}

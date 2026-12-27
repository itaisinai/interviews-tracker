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

/** The label the owner registered: "port" for eu.port.io and port.co.il, "attacker" for port.com.attacker.org. */
function registrableName(domain: string) {
  const labels = domain.split(".");
  const hasTwoPartSuffix = labels.length > 2 && /\.(?:ac|co|com|edu|gov|net|org)\.[a-z]{2}$/.test(domain);
  return labels[labels.length - (hasTwoPartSuffix ? 3 : 2)];
}

/** True when a participant's email address in the booking belongs to the company. The registered
 * name must equal the brand: a substring would let "Port" claim an address at support.com. */
export function hasCompanyParticipant(
  bodyText: string,
  company: { companyName: string; companySearchName?: string | null }
) {
  const tokens = new Set(buildCompanySearchTokens(company.companyName, [company.companySearchName]));
  const domains = Array.from(bodyText.toLowerCase().matchAll(/[\w.+-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/g), (m) => m[1]);
  return domains.some((domain) => {
    if (isSchedulingPlatformDomain(domain)) return false;
    const name = registrableName(domain);
    return tokens.has(name) || tokens.has(name.replace(/-/g, ""));
  });
}

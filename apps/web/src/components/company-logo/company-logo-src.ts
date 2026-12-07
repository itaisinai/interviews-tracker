const logoToken = import.meta.env.VITE_LOGO_DEV_PUBLISHABLE_KEY?.trim();
const hostnamePattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;

function normalizeHostname(value: string) {
  const hostname = value
    .trim()
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^www\./, "");
  return hostnamePattern.test(hostname) ? hostname : undefined;
}

function websiteHostname(websiteUrl?: string | null) {
  if (!websiteUrl) return undefined;

  try {
    const url = new URL(websiteUrl);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) {
      return normalizeHostname(url.hostname);
    }
  } catch {
    return undefined;
  }
}

export function companyLogoSrc(websiteUrl: string | null | undefined, domains: string[]) {
  if (!logoToken?.startsWith("pk_")) return undefined;

  let hostname = websiteHostname(websiteUrl);
  if (!hostname) {
    const candidates = [...new Set(domains.map(normalizeHostname).filter(Boolean))];
    if (candidates.length !== 1) return undefined;
    hostname = candidates[0];
  }
  if (!hostname) return undefined;

  const url = new URL(hostname, "https://img.logo.dev/");
  url.search = new URLSearchParams({
    token: logoToken,
    size: "80",
    format: "png",
    fallback: "404",
  }).toString();
  return url.href;
}

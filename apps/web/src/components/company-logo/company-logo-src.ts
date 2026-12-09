const logoToken = import.meta.env.VITE_LOGO_DEV_PUBLISHABLE_KEY?.trim();
const hostnamePattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;
// Logo.dev also returns images for Artlist's other tagged domains.
const preferredLogoHostnames = new Map([["artlist", "artlist.io"]]);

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

export function companyLogoSources(name: string, websiteUrl: string | null | undefined, domains: string[]) {
  const token = logoToken;
  if (!token?.startsWith("pk_")) return [];

  const taggedHostnames = domains.map(normalizeHostname);
  const preferredHostname = preferredLogoHostnames.get(name.trim().toLowerCase());
  const candidates = [
    websiteHostname(websiteUrl),
    preferredHostname && taggedHostnames.includes(preferredHostname) ? preferredHostname : undefined,
    normalizeHostname(name),
    ...taggedHostnames,
  ];
  const hostnames = new Set(candidates.filter((hostname) => hostname !== undefined));
  const query = new URLSearchParams({ token, size: "80", format: "png", fallback: "404" });

  return Array.from(hostnames, (hostname) => `https://img.logo.dev/${hostname}?${query}`);
}

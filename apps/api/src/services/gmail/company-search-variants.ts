// These terms can be part of a full employer name but are too broad as inferred brands.
const genericTerms = new Set(
  (
    "a an and at by for in of on or the to with " +
    "ai io fm co com org net dev app apps link inc ltd llc limited corp corporation company group " +
    "analytics security cyber cybersecurity data technology technologies tech software systems solutions " +
    "labs lab platform services digital global international"
  ).split(/\s+/)
);

function words(name: string) {
  return name.match(/[\p{L}\p{N}]+/gu) ?? [];
}

function isBrandWord(word: string) {
  return (
    !genericTerms.has(word.toLowerCase()) &&
    /\p{L}/u.test(word) &&
    (word.length >= 3 || (word.length === 2 && /\p{N}/u.test(word)))
  );
}

export function buildCompanySearchVariants(companyName: string, aliases: Array<string | null | undefined> = []) {
  const variants = new Map<string, string>();
  function add(name: string) {
    if (name && !variants.has(name.toLowerCase())) variants.set(name.toLowerCase(), name);
  }
  add(companyName.trim());
  for (const name of [companyName, ...aliases]) {
    if (!name?.trim()) continue;
    const parts = words(name);
    if (parts.length > 1 || (parts.length === 1 && !genericTerms.has(parts[0].toLowerCase()))) add(name.trim());
    const stripped = name
      .replace(/\.(?:ai|io)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (stripped && words(stripped).length > 1) add(stripped);
    if (parts.length > 1) {
      for (const part of parts.filter(isBrandWord)) add(part);
    }
  }
  return [...variants.values()];
}

export function buildCompanySearchTokens(companyName: string, aliases: Array<string | null | undefined> = []) {
  const tokens = new Set<string>();
  for (const variant of buildCompanySearchVariants(companyName, aliases)) {
    const parts = words(variant.toLowerCase());
    for (const part of parts.filter(isBrandWord)) {
      if (part.length >= 3) tokens.add(part);
    }
    // A short brand such as 4M can identify 4manalytics.com via its full name.
    if (parts.length > 1 && parts.some(isBrandWord)) tokens.add(parts.join(""));
  }
  return [...tokens];
}

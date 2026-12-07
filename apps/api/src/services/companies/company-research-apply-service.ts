import type { CompanyResearchResult } from "@interviews-tracker/ai";

import { prisma } from "../../lib/prisma.js";

import { getCompanyService } from "./company-service.js";

function present(value: string | null | undefined) {
  return typeof value === "string" && value.trim().length > 0;
}

function normalizeEmployees(value: string | null | undefined) {
  if (!value) return null;
  return (
    value
      .replace(/^(approximately|around|about|~|roughly)\s*/i, "")
      .replace(/\s+(employees?|people|team members?)\s*$/i, "")
      .trim() || null
  );
}

export async function applyCompanyResearch(
  companyId: string,
  ownerEmail: string,
  research: CompanyResearchResult,
  mode: "reviewed" | "automatic"
) {
  const company = await getCompanyService().get(companyId, ownerEmail);
  if (!company) throw new Error("Company not found or is not owned by the research job owner");

  const employeesLabel = normalizeEmployees(research.employees);
  const employeesRange = employeesLabel
    ? await prisma.companySizeOption.upsert({
        where: { label: employeesLabel },
        create: { label: employeesLabel },
        update: {},
      })
    : null;
  const domains = await Promise.all(
    research.domains.map((label) => prisma.domainOption.upsert({ where: { label }, create: { label }, update: {} }))
  );

  const reviewed = mode === "reviewed";
  function field(saved: string | null, incoming: string | null) {
    return present(incoming) && (reviewed || !present(saved)) ? incoming : undefined;
  }

  const updated = await getCompanyService().update(
    company.id,
    {
      name: present(research.companyName) ? research.companyName : company.name,
      searchName: present(research.companySearchName) ? research.companySearchName : company.searchName,
      funding: field(company.funding, research.funding),
      totalRaised: field(company.totalRaised, research.totalRaised),
      latestRound: field(company.latestRound, research.latestRound),
      investmentRounds: field(company.investmentRounds, research.investmentRounds),
      roundsCount: reviewed || company.roundsCount == null ? (research.roundsCount ?? undefined) : undefined,
      investors: research.investors.length && (reviewed || !company.investors.length) ? research.investors : undefined,
      employeesRangeId: reviewed || !company.employeesRangeId ? employeesRange?.id : undefined,
      location: field(company.location, research.location),
      linkedinUrl: field(company.linkedinUrl, research.linkedinUrl),
      description: field(company.description, research.companyDescription),
      productDescription: field(company.productDescription, research.productDescription),
      customersTraction: field(company.customersTraction, research.customersTraction),
      domainIds: domains.length
        ? [...new Set([...company.domains.map((domain) => domain.domainId), ...domains.map((domain) => domain.id)])]
        : undefined,
    },
    ownerEmail
  );
  if (!updated) throw new Error("Company disappeared while applying research");
  return getCompanyService().markResearched(updated.id, ownerEmail);
}

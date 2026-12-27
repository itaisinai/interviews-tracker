import type { Prisma } from "@prisma/client";
import type { z } from "zod";

import { appendSlugCollisionSuffix, createCompanySlug } from "@interviews-tracker/core";

import { prisma } from "../lib/prisma.js";
import { companyInputSchema } from "../lib/schemas.js";
import { NotFoundError } from "../lib/slug-resolver.js";

export type CompanyInput = z.infer<typeof companyInputSchema>;

export const companyInclude = {
  employeesRange: true,
  companyStage: true,
  domains: { include: { domain: true } },
  opportunities: {
    include: {
      interactions: { orderBy: { date: "asc" as const } },
      compensation: true,
      workModel: true,
      domains: { include: { domain: true } },
    },
  },
  notesList: { orderBy: { createdAt: "desc" as const } },
  tasks: { orderBy: { dueDate: "asc" as const } },
  contacts: { orderBy: { name: "asc" as const } },
} satisfies Prisma.CompanyInclude;

function toWrite(input: CompanyInput, ownerEmail: string): Omit<Prisma.CompanyCreateInput, "slug"> {
  const { domainIds, employeesRangeId, companyStageId, ...rest } = input;
  return {
    ...rest,
    ownerEmail,
    searchName: rest.searchName ?? rest.name.toLowerCase().trim(),
    linkedinUrl: rest.linkedinUrl ?? null,
    websiteUrl: rest.websiteUrl ?? null,
    location: rest.location ?? null,
    funding: rest.funding ?? null,
    description: rest.description ?? null,
    productDescription: rest.productDescription ?? null,
    customersTraction: rest.customersTraction ?? null,
    techStack: rest.techStack ?? null,
    backendFrontendSplit: rest.backendFrontendSplit ?? null,
    companyNotes: rest.notes ?? null,
    watchlistReason: rest.watchlistReason ?? null,
    employeesRange: employeesRangeId ? { connect: { id: employeesRangeId } } : undefined,
    companyStage: companyStageId ? { connect: { id: companyStageId } } : undefined,
    domains: { create: domainIds.map((domainId: string) => ({ ownerEmail, domain: { connect: { id: domainId } } })) },
  };
}

async function createUniqueCompanySlug(
  input: Pick<CompanyInput, "name">,
  ownerEmail: string,
  tx: Prisma.TransactionClient = prisma,
  excludeId?: string
) {
  const baseSlug = createCompanySlug(input.name);
  const existing = await tx.company.findMany({
    where: {
      ownerEmail,
      slug: { startsWith: baseSlug },
      id: excludeId ? { not: excludeId } : undefined,
    },
    select: { slug: true },
  });
  const usedSlugs = new Set(existing.map((item) => item.slug));

  for (let index = 1; ; index += 1) {
    const candidate = appendSlugCollisionSuffix(baseSlug, index);
    if (!usedSlugs.has(candidate)) {
      return candidate;
    }
  }
}

export async function resolveCompanyId(slugOrId: string, ownerEmail: string) {
  const byId = await prisma.company.findFirst({ where: { id: slugOrId, ownerEmail }, select: { id: true } });
  if (byId) {
    return byId.id;
  }

  const bySlug = await prisma.company.findFirst({ where: { slug: slugOrId, ownerEmail }, select: { id: true } });
  return bySlug?.id ?? null;
}

/** Resolve a caller-supplied company reference, rejecting anything the caller does not own (404). */
export async function requireOwnedCompanyId(slugOrId: string, ownerEmail: string) {
  const id = await resolveCompanyId(slugOrId, ownerEmail);
  if (!id) throw new NotFoundError("Company not found");
  return id;
}

/**
 * List companies with only necessary fields for table view
 * Fetches aggregated counts, no nested opportunities/interactions loading
 * Optimized for client-side filtering
 */
export async function listCompanyRecords(ownerEmail: string) {
  const companies = await prisma.company.findMany({
    where: { ownerEmail },
    select: {
      id: true,
      slug: true,
      name: true,
      websiteUrl: true,
      isWatchlisted: true,
      location: true,
      funding: true,
      lastResearchedAt: true,
      updatedAt: true,
      employeesRange: {
        select: { label: true },
      },
      companyStage: {
        select: { label: true },
      },
      domains: {
        select: {
          domain: { select: { label: true } },
        },
      },
      opportunities: {
        select: {
          id: true,
          status: true,
          pipelineType: true,
          interactions: {
            select: {
              id: true,
              date: true,
              type: true,
            },
            where: {
              date: { gte: new Date() },
            },
            orderBy: { date: "asc" },
            take: 1, // Only get next upcoming interaction
          },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  // Transform to include aggregated counts
  return companies.map((company) => {
    const allInteractions = company.opportunities.flatMap((opp) => opp.interactions);
    const nextInteraction = allInteractions.sort((a, b) => a.date.getTime() - b.date.getTime())[0] || null;

    return {
      id: company.id,
      slug: company.slug,
      name: company.name,
      websiteUrl: company.websiteUrl,
      isWatchlisted: company.isWatchlisted,
      location: company.location,
      funding: company.funding,
      lastResearchedAt: company.lastResearchedAt,
      updatedAt: company.updatedAt,
      employees: company.employeesRange?.label || null,
      stage: company.companyStage?.label || null,
      domains: company.domains.map((d) => d.domain.label),
      rolesCount: company.opportunities.length,
      activeProcesses: company.opportunities.filter((opp) => opp.pipelineType === "ACTIVE_PROCESS").length,
      potentialOpportunities: company.opportunities.filter((opp) => opp.pipelineType === "POTENTIAL").length,
      interactionsCount: allInteractions.length,
      nextInteraction: nextInteraction
        ? {
            date: nextInteraction.date.toISOString(),
            type: nextInteraction.type,
          }
        : null,
      status: company.opportunities[0]?.status || "RESEARCH_LEAD",
    };
  });
}

export async function findCompanyRecord(slugOrId: string, ownerEmail: string) {
  const id = await resolveCompanyId(slugOrId, ownerEmail);
  if (!id) return null;

  const company = await prisma.company.findUnique({
    where: { id },
    include: companyInclude,
  });

  return company;
}

export async function findCompanyByName(name: string, ownerEmail: string) {
  const company = await prisma.company.findFirst({
    where: {
      ownerEmail,
      OR: [{ name: { equals: name, mode: "insensitive" } }, { searchName: { equals: name.toLowerCase().trim() } }],
    },
    include: companyInclude,
  });

  return company;
}

export async function createCompanyRecord(input: CompanyInput, ownerEmail: string) {
  const slug = await createUniqueCompanySlug(input, ownerEmail);
  const data = toWrite(input, ownerEmail);

  const company = await prisma.company.create({
    data: { ...data, slug },
    include: companyInclude,
  });

  return company;
}

export async function updateCompanyRecord(slugOrId: string, input: Partial<CompanyInput>, ownerEmail: string) {
  const id = await resolveCompanyId(slugOrId, ownerEmail);
  if (!id) return null;

  const existing = await prisma.company.findUnique({ where: { id }, select: { name: true } });
  if (!existing) return null;

  const slug =
    input.name && input.name !== existing.name
      ? await createUniqueCompanySlug({ name: input.name }, ownerEmail, prisma, id)
      : undefined;

  const { domainIds, employeesRangeId, companyStageId, ...rest } = input;

  const company = await prisma.company.update({
    where: { id },
    data: {
      ...rest,
      slug,
      searchName: input.searchName ?? (input.name ? input.name.toLowerCase().trim() : undefined),
      employeesRange: employeesRangeId ? { connect: { id: employeesRangeId } } : undefined,
      companyStage: companyStageId ? { connect: { id: companyStageId } } : undefined,
    },
    include: companyInclude,
  });

  // Update domains if provided
  if (domainIds) {
    await prisma.companyDomain.deleteMany({ where: { companyId: id, ownerEmail } });
    if (domainIds.length > 0) {
      await prisma.companyDomain.createMany({
        data: domainIds.map((domainId: string) => ({ ownerEmail, companyId: id, domainId })),
        skipDuplicates: true,
      });
    }
  }

  return company;
}

/**
 * Set only the facts the caller's company does not have yet; a saved value is never replaced or cleared.
 * For facts that arrive with something else, such as a new opportunity. Explicit company edits use updateCompanyRecord.
 */
export async function fillEmptyCompanyFields(
  companyId: string,
  facts: Prisma.CompanyUncheckedUpdateManyInput,
  ownerEmail: string
) {
  let filled = 0;
  for (const [field, value] of Object.entries(facts)) {
    if (typeof value !== "string" || !value.trim()) continue;
    // Relation ids are null when unset; text can also have been saved as "".
    const empty: Prisma.CompanyWhereInput[] = [{ [field]: null }];
    if (!field.endsWith("Id")) empty.push({ [field]: "" });
    // The emptiness check is part of the write, so a concurrent edit cannot be overwritten.
    const result = await prisma.company.updateMany({
      where: { id: companyId, ownerEmail, OR: empty },
      data: { [field]: value },
    });
    filled += result.count;
  }
  return filled;
}

export async function deleteCompanyRecord(slugOrId: string, ownerEmail: string) {
  const id = await resolveCompanyId(slugOrId, ownerEmail);
  if (!id) return false;

  // Check if company has opportunities (enforce restrict)
  const opportunityCount = await prisma.jobOpportunity.count({ where: { companyId: id, ownerEmail } });
  if (opportunityCount > 0) {
    throw new Error(`Cannot delete company with ${opportunityCount} opportunities. Delete opportunities first.`);
  }

  await prisma.company.delete({ where: { id } });
  return true;
}

export async function findOrCreateCompanyByName(name: string, ownerEmail: string): Promise<string> {
  const existing = await findCompanyByName(name, ownerEmail);
  if (existing) {
    return existing.id;
  }

  try {
    const company = await createCompanyRecord({ name, isWatchlisted: false, domainIds: [] }, ownerEmail);
    return company.id;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") {
      const concurrent = await findCompanyByName(name, ownerEmail);
      if (concurrent) return concurrent.id;
    }
    throw error;
  }
}

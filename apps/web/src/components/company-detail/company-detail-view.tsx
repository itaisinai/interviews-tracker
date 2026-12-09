import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  ActionGroup,
  AlertMessage,
  Button,
  EditableText,
  IdentityAvatar,
  InlineLoadingState,
  LinkedInLink,
  Modal,
  PageIntro,
  Stack,
  WorkspaceColumns,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { initials } from "../../lib/format";
import { getOpportunityProcessBadgeMeta, promoteOverdueInteractionsForRead } from "../../lib/interaction-status";
import type { CompanyDetail } from "../../lib/types";
import type { CompanyResearchResult } from "../../lib/types";
import { buildSelectedOpportunityForInteraction } from "../../pages/interactions-page-selection";
import { Badge } from "../badge";
import { CompanyLogoAttribution } from "../company-logo/company-logo-attribution";
import { companyLogoSources } from "../company-logo/company-logo-src";
import { CompanyResearchPanel } from "../company-research-panel";
import { InteractionsDrawer } from "../interactions-drawer";
import { OpportunityInteractionTimeline } from "../interactions-timeline";

import { CompanyFactsStrip } from "./company-facts-strip";
import { CompanySummaryCard } from "./company-summary-card";

type CompanyDetailViewProps = {
  company: CompanyDetail;
  isRefreshing: boolean;
  isSavingName?: boolean;
  saveNameError?: string;
  onSaveName?: (name: string) => void;
  isDeletingCompany: boolean;
  deleteError?: string;
  onDeleteCompany: () => void;
  onDeleteInteraction: (interactionSlug: string) => void;
  isDeletingInteraction: (interactionSlug: string) => boolean;
  onResearchSaved?: (research: CompanyResearchResult, newSlug?: string) => void;
  referenceDate?: Date;
};

export function CompanyDetailView({
  company,
  isRefreshing,
  isSavingName,
  saveNameError,
  onSaveName,
  isDeletingCompany,
  deleteError,
  onDeleteCompany,
  onDeleteInteraction,
  isDeletingInteraction,
  onResearchSaved,
  referenceDate = new Date(),
}: CompanyDetailViewProps) {
  const navigate = useNavigate();
  const [showDelete, setShowDelete] = useState(false);
  const [showResearch, setShowResearch] = useState(false);
  const [selectedInteractionSlug, setSelectedInteractionSlug] = useState<string | null>(null);

  // Flatten all interactions from opportunities for status processing
  // Restore parent opportunity reference since backend strips it from nested interactions
  const allInteractions = useMemo(
    () =>
      company.opportunities.flatMap((opp) =>
        opp.interactions.map((int) => ({
          ...int,
          jobOpportunity: {
            slug: opp.slug,
            roleTitle: opp.roleTitle,
            pipelineType: opp.pipelineType,
            status: opp.status,
            updatedAt: opp.updatedAt,
            company: opp.company,
          } as any, // Minimal metadata, not full Opportunity
        }))
      ),
    [company.opportunities]
  );

  const displayInteractions = useMemo(() => promoteOverdueInteractionsForRead(allInteractions), [allInteractions]);

  const opportunitiesWithInteractions = useMemo(() => {
    // Create a map for fast lookup: interaction slug -> which opportunity it belongs to
    const interactionToOppMap = new Map<string, string>();
    company.opportunities.forEach((opp) => {
      opp.interactions.forEach((int) => {
        interactionToOppMap.set(int.slug, opp.slug);
      });
    });

    return [...company.opportunities]
      .map((opportunity) => ({
        ...opportunity,
        interactions: displayInteractions.filter(
          (interaction) => interactionToOppMap.get(interaction.slug) === opportunity.slug
        ),
      }))
      .sort((left, right) => {
        const leftLast = left.interactions.at(-1)?.date ?? left.updatedAt;
        const rightLast = right.interactions.at(-1)?.date ?? right.updatedAt;

        return new Date(rightLast).getTime() - new Date(leftLast).getTime();
      });
  }, [company.opportunities, displayInteractions]);

  const selectedInteraction = useMemo(
    () => displayInteractions.find((item) => item.slug === selectedInteractionSlug) ?? null,
    [displayInteractions, selectedInteractionSlug]
  );
  const selectedOpportunity = useMemo(
    () =>
      selectedInteraction
        ? buildSelectedOpportunityForInteraction(selectedInteraction, displayInteractions, company.opportunities)
        : null,
    [company.opportunities, displayInteractions, selectedInteraction]
  );

  useEffect(() => {
    if (selectedInteractionSlug && !displayInteractions.some((item) => item.slug === selectedInteractionSlug)) {
      setSelectedInteractionSlug(null);
    }
  }, [displayInteractions, selectedInteractionSlug]);

  const primary = company.opportunities[0];
  const logoSources = companyLogoSources(
    company.name,
    company.websiteUrl,
    company.domains.map(({ domain }) => domain.label)
  );
  const domains = [
    ...new Set([
      ...company.domains.map(({ domain }) => domain.label),
      ...company.opportunities.flatMap((item) => item.domains.map(({ domain }) => domain.label)),
    ]),
  ];
  const _summaryDomain = domains.find((domain) => !domain.includes(".")) ?? domains[0] ?? "-";
  const summaryFacts = [
    { label: "Location", value: company.location ?? "-", icon: "location_on" },
    {
      label: "Size",
      value: company.employeesRange?.label ?? "-",
      icon: "groups",
    },
    {
      label: "Total Raised",
      value: company.totalRaised ?? "-",
      icon: "payments",
    },
    {
      label: "Latest Round",
      value: company.latestRound ?? "-",
      icon: "trending_up",
    },
    { label: "Investment rounds", value: company.investmentRounds ?? "-", icon: "payments" },
    { label: "Rounds count", value: company.roundsCount?.toString() ?? "-", icon: "payments" },
    { label: "Investors", value: company.investors?.join(", ") || "-", icon: "groups" },
    { label: "Funding", value: company.funding ?? "-", icon: "account_balance" },
  ] as const;

  const researchExistingData = {
    companySearchName: company.searchName ?? null,
    linkedinUrl: company.linkedinUrl ?? null,
    funding: company.funding ?? null,
    investmentRounds: company.investmentRounds ?? null,
    totalRaised: company.totalRaised,
    latestRound: company.latestRound,
    roundsCount: company.roundsCount,
    investors: company.investors,
    customersTraction: company.customersTraction ?? null,
    companyDescription: company.description ?? null,
    productDescription: company.productDescription ?? null,
    location: company.location ?? null,
    employees: company.employeesRange?.label ?? null,
  };

  const researchContext = `Roles: ${company.opportunities.length} · Interactions: ${allInteractions.length} · Domains: ${domains.join(", ") || "None"}`;

  const companyBadge = useMemo(() => {
    return getOpportunityProcessBadgeMeta(primary, displayInteractions);
  }, [primary, displayInteractions]);

  return (
    <>
      <PageIntro
        avatar={<IdentityAvatar initials={initials(company.name)} src={logoSources} />}
        title={
          onSaveName ? (
            <EditableText label="Company name" value={company.name} saving={isSavingName} onSave={onSaveName} />
          ) : (
            <bdi>{company.name}</bdi>
          )
        }
        description={
          <>
            {`${company.opportunities.length} ${company.opportunities.length === 1 ? "role" : "roles"} · ${allInteractions.length} ${allInteractions.length === 1 ? "interaction" : "interactions"}`}
            {logoSources.length > 0 ? <CompanyLogoAttribution /> : null}
          </>
        }
        actions={
          <>
            {isRefreshing ? <InlineLoadingState label="Refreshing" /> : null}
            <Button leadingIcon="arrow_back" variant="secondary" onClick={() => navigate("/companies")}>
              Companies
            </Button>
            <Button leadingIcon="delete" variant="danger" onClick={() => setShowDelete(true)}>
              Delete company
            </Button>
          </>
        }
      />
      <Stack>
        {saveNameError ? (
          <AlertMessage tone="error" title="Company name could not be saved">
            {saveNameError}
          </AlertMessage>
        ) : null}
        {companyBadge ? (
          <ActionGroup>
            <Badge tone={companyBadge.tone}>{companyBadge.label}</Badge>
          </ActionGroup>
        ) : null}
        <CompanyFactsStrip
          facts={summaryFacts
            .filter((fact) => fact.value !== "-")
            .map((fact) => ({
              label: fact.label,
              value: fact.value,
              icon: fact.icon,
            }))}
          onResearchClick={() => setShowResearch((value) => !value)}
        />
        {showResearch ? (
          <WorkspacePanel>
            <CompanyResearchPanel
              companySlugOrId={company.slug}
              companyName={company.name}
              knownContext={researchContext}
              existingCompanyData={researchExistingData}
              onSaved={(research, newSlug) => {
                setShowResearch(false);
                onResearchSaved?.(research, newSlug);
              }}
            />
          </WorkspacePanel>
        ) : null}

        <WorkspaceColumns
          balance="primary"
          primary={
            <WorkspacePanel title="Opportunity timelines">
              <Stack>
                {opportunitiesWithInteractions.map((item) => (
                  <OpportunityInteractionTimeline
                    key={item.slug}
                    companyName={company.name}
                    roleTitle={item.roleTitle}
                    interactions={item.interactions}
                    opportunity={item}
                    selectedInteractionSlug={selectedInteractionSlug}
                    onSelectInteraction={setSelectedInteractionSlug}
                    onDeleteInteraction={onDeleteInteraction}
                    isDeletingInteraction={isDeletingInteraction}
                    opportunityHref={`/opportunities/${item.slug}`}
                    defaultCollapsed={item.slug !== opportunitiesWithInteractions[0]?.slug}
                    referenceDate={referenceDate}
                  />
                ))}
              </Stack>
            </WorkspacePanel>
          }
          secondary={
            <Stack>
              <CompanySummaryCard
                title="Company Profile"
                defaultRows={3}
                rows={[
                  {
                    label: "English Search Name",
                    value: company.searchName ?? "-",
                  },
                  { label: "Work Model", value: primary?.workModel?.label ?? "-" },
                  {
                    label: "LinkedIn",
                    value: company.linkedinUrl ? <LinkedInLink href={company.linkedinUrl} name={company.name} /> : "-",
                  },
                  { label: "Company", value: company.description ?? "-" },
                ]}
                moreRows={[
                  { label: "Domains", value: domains.join(", ") || "-" },
                  { label: "Location", value: company.location ?? "-" },
                  { label: "Size", value: company.employeesRange?.label ?? "-" },
                  { label: "Stage", value: company.companyStage?.label ?? "-" },
                  { label: "Total Raised", value: company.totalRaised ?? "-" },
                  { label: "Latest Round", value: company.latestRound ?? "-" },
                  { label: "Funding / Rounds", value: company.funding ?? "-" },
                  {
                    label: "Customers / Traction",
                    value: company.customersTraction ?? "-",
                  },
                ]}
              />

              <CompanySummaryCard
                title="Technical / Role Context"
                defaultRows={2}
                rows={[
                  { label: "Tech Stack", value: company.techStack ?? "-" },
                  {
                    label: "Backend / Frontend Split",
                    value: company.backendFrontendSplit ?? "-",
                  },
                ]}
                moreRows={[
                  {
                    label: "Compensation Notes",
                    value: primary?.compensationNotes ?? "-",
                  },
                  { label: "Research Notes", value: primary?.notes ?? "-" },
                ]}
              />
            </Stack>
          }
        />
      </Stack>
      <Modal
        isOpen={showDelete}
        title="Delete company?"
        size="sm"
        onClose={() => setShowDelete(false)}
        footer={
          <ActionGroup>
            <Button variant="secondary" onClick={() => setShowDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={isDeletingCompany} onClick={onDeleteCompany}>
              {deleteError ? "Retry deletion" : "Delete company"}
            </Button>
          </ActionGroup>
        }
      >
        {deleteError ? (
          <AlertMessage tone="error">{deleteError}</AlertMessage>
        ) : (
          <p>
            Delete <bdi>{company.name}</bdi> and all its opportunities and interactions?
          </p>
        )}
      </Modal>
      <InteractionsDrawer
        selectedInteraction={selectedInteraction}
        selectedOpportunity={selectedOpportunity}
        currentCompanySlug={company.slug}
        onClose={() => setSelectedInteractionSlug(null)}
        onSelectInteraction={setSelectedInteractionSlug}
      />
    </>
  );
}

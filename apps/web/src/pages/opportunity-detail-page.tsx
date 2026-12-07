import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  ActionGroup,
  Button,
  DetailList,
  EditableText,
  IconLink,
  InlineLoadingState,
  Modal,
  PageErrorState,
  PageLoadingState,
  Stack,
  TextLink,
  WorkspaceColumns,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { AddInteractionModal } from "../components/add-interaction-modal";
import { PageIntro, useBreadcrumbs } from "../components/app-layout";
import { Badge } from "../components/badge";
import { ContactsList } from "../components/contacts/contacts-list";
import { InteractionsDrawer } from "../components/interactions-drawer";
import { ParticipantsCard } from "../components/interactions-drawer/participants-card";
import { InterviewPreparation } from "../components/interview-preparation";
import { CompanyDetailsModern } from "../components/opportunity-detail/company-details-modern";
import { SourceBadge } from "../components/opportunity-detail/source-badge";
import { Timeline } from "../components/timeline";
import { api } from "../lib/api";
import { labelForPipelineType } from "../lib/enum-labels";
import { formatDateTimeRange, formatDurationBetween } from "../lib/format";
import { getInteractionBadgeMeta, promoteOverdueInteractionsForRead } from "../lib/interaction-status";
import type { Interaction, Opportunity, Person } from "../lib/types";

export function OpportunityDetailPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedSlug = searchParams.get("interaction") || null;
  const queryClient = useQueryClient();
  const { setBreadcrumbs } = useBreadcrumbs();
  const { data, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["opportunity", slug],
    queryFn: () => api.opportunity(slug),
    enabled: Boolean(slug),
  });
  const [showAddInteractionModal, setShowAddInteractionModal] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [isInteractionOperationPending, setIsInteractionOperationPending] = useState(false);

  // Slug-first architecture: use slug for all operations
  const opportunitySlug = data?.slug ?? slug;
  const canonicalSlug = data?.slug ?? null;
  const [inlineInteractionSlug, setInlineInteractionSlug] = useState<string | null>(null);
  const selectedInteractionSlug = focusedSlug ?? inlineInteractionSlug;

  function selectInteraction(interactionSlug: string) {
    if (focusedSlug) {
      const next = new URLSearchParams(searchParams);
      next.set("interaction", interactionSlug);
      setSearchParams(next, { replace: true });
    } else {
      setInlineInteractionSlug(interactionSlug);
    }
  }

  function closeInteraction() {
    setInlineInteractionSlug(null);
    if (focusedSlug) {
      const next = new URLSearchParams(searchParams);
      next.delete("interaction");
      setSearchParams(next, { replace: true });
    }
  }
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["opportunity", slug] });
  const deleteOpportunity = useMutation({
    mutationFn: () => api.deleteOpportunity(opportunitySlug),
    onSuccess: () => navigate("/opportunities"),
  });
  const deleteInteraction = useMutation({
    mutationFn: (interactionSlug: string) => api.deleteInteraction(interactionSlug),
    onMutate: () => setIsInteractionOperationPending(true),
    onSuccess: refresh,
    onSettled: () => setIsInteractionOperationPending(false),
  });
  const updateOpportunityTitle = useMutation({
    mutationFn: (updates: Pick<Opportunity, "roleTitle">) => {
      // Only send what changed - not the entire opportunity
      return api.updateOpportunity(opportunitySlug, {
        roleTitle: updates.roleTitle,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["opportunity", slug], updated);
      void queryClient.invalidateQueries({ queryKey: ["opportunities-list"] });
      void queryClient.invalidateQueries({ queryKey: ["companies-list"] });
      if (updated.slug && updated.slug !== slug) {
        navigate(`/opportunities/${updated.slug}`, { replace: true });
      }
    },
  });

  const displayedInteractions = useMemo(
    () => (data ? promoteOverdueInteractionsForRead(data.interactions) : []),
    [data]
  );
  const selectedInteraction = useMemo(
    () => displayedInteractions.find((item) => item.slug === selectedInteractionSlug) ?? null,
    [displayedInteractions, selectedInteractionSlug]
  );
  const focusedInteraction = useMemo(() => {
    const now = Date.now();
    return (
      displayedInteractions.find((item) => new Date(item.date).getTime() >= now) ??
      [...displayedInteractions].sort(
        (left, right) => new Date(right.date).getTime() - new Date(left.date).getTime()
      )[0] ??
      null
    );
  }, [displayedInteractions]);

  useEffect(() => {
    if (
      data &&
      selectedInteractionSlug &&
      !displayedInteractions.some((item) => item.slug === selectedInteractionSlug)
    ) {
      setInlineInteractionSlug(null);
    }
  }, [data, displayedInteractions, selectedInteractionSlug]);

  useEffect(() => {
    if (canonicalSlug && canonicalSlug !== slug) {
      navigate({ pathname: `/opportunities/${canonicalSlug}`, search: searchParams.toString() }, { replace: true });
    }
  }, [canonicalSlug, navigate, slug, searchParams]);

  useEffect(() => {
    if (data) {
      setBreadcrumbs([
        {
          label: "Opportunities",
          element: (
            <TextLink as={Link} to="/opportunities">
              Opportunities
            </TextLink>
          ),
        },
        {
          label: data.company.name,
          element: (
            <TextLink as={Link} to={`/companies/${data.company.slug}`}>
              {data.company.name}
            </TextLink>
          ),
        },
        { label: data.roleTitle },
      ]);
    }
    return () => setBreadcrumbs([]);
  }, [data, setBreadcrumbs]);

  if (isError) {
    return (
      <PageErrorState
        title="Opportunity"
        description={error instanceof Error ? error.message : "Unable to load opportunity."}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data) {
    return <PageLoadingState title="Opportunity" description="Loading opportunity details, interaction history." />;
  }

  return (
    <>
      <PageIntro
        title={
          <TextLink as={Link} to={`/companies/${data.company.slug}`}>
            <bdi>{data.company.name}</bdi>
          </TextLink>
        }
        description={
          <EditableText
            label="Role title"
            value={data.roleTitle}
            saving={updateOpportunityTitle.isPending}
            onSave={(roleTitle) => updateOpportunityTitle.mutate({ roleTitle })}
          />
        }
        actions={
          <>
            {isFetching ? <InlineLoadingState label="Refreshing" /> : null}
            <Button leadingIcon="add" onClick={() => setShowAddInteractionModal(true)}>
              Add interaction
            </Button>
            <Button variant="danger" leadingIcon="delete" onClick={() => setShowDelete(true)}>
              Delete
            </Button>
          </>
        }
      />
      <Stack>
        <ActionGroup>
          <Badge value={data.status} />
          <Badge value={data.pipelineType}>{labelForPipelineType(data.pipelineType)}</Badge>
          <SourceBadge source={data.source} />
          {isInteractionOperationPending ? <InlineLoadingState label="Updating interactions" /> : null}
        </ActionGroup>
        {updateOpportunityTitle.isError ? <p role="alert">{updateOpportunityTitle.error.message}</p> : null}
        {data.postingFields ? (
          <WorkspacePanel
            title="Job posting"
            actions={
              data.sourceUrl ? (
                <IconLink href={data.sourceUrl} target="_blank" rel="noopener noreferrer">
                  View posting on LinkedIn
                </IconLink>
              ) : undefined
            }
          >
            <DetailList
              items={Object.entries({
                "Role family": data.postingFields.roleFamily,
                Seniority: data.postingFields.seniority,
                Location: data.postingFields.location,
                "Work arrangement": data.postingFields.workplaceType,
                "Employment type": data.postingFields.employmentType,
                Technologies: data.postingFields.technologies.join(", "),
                Compensation: data.compensationNotes,
              })
                .filter(([, value]) => value)
                .map(([label, value]) => ({ label, value }))}
            />
          </WorkspacePanel>
        ) : null}
        {focusedInteraction ? (
          <FocusedInteractionCard
            interaction={focusedInteraction}
            opportunitySlug={opportunitySlug}
            opportunityCompanyName={data.company.name}
            onOpen={() => selectInteraction(focusedInteraction.slug)}
          />
        ) : null}
        <WorkspaceColumns
          primary={
            <Stack>
              <Timeline
                interactions={displayedInteractions}
                selectedInteractionSlug={selectedInteractionSlug}
                onSelectInteraction={selectInteraction}
                onAddInteraction={() => setShowAddInteractionModal(true)}
                onDeleteInteraction={(interactionSlug) => {
                  if (window.confirm("Delete this interaction?")) {
                    deleteInteraction.mutate(interactionSlug);
                  }
                }}
                isDeletingInteraction={(interactionSlug) =>
                  deleteInteraction.isPending && deleteInteraction.variables === interactionSlug
                }
              />
              <div id="contacts-section">
                <ContactsList opportunitySlug={opportunitySlug} companyName={data.company.name} />
              </div>
              <InterviewPreparation opportunity={data} />
            </Stack>
          }
          secondary={<CompanyDetailsModern opportunity={data} />}
        />
      </Stack>
      <Modal
        isOpen={showDelete}
        onClose={() => setShowDelete(false)}
        title="Delete opportunity?"
        size="sm"
        footer={
          <ActionGroup>
            <Button variant="secondary" onClick={() => setShowDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleteOpportunity.isPending} onClick={() => deleteOpportunity.mutate()}>
              {deleteOpportunity.isError ? "Retry deletion" : "Delete opportunity"}
            </Button>
          </ActionGroup>
        }
      >
        <p>
          {deleteOpportunity.isError
            ? deleteOpportunity.error.message
            : `Delete ${data.company.name} / ${data.roleTitle}? This also deletes its interactions.`}
        </p>
      </Modal>
      <InteractionsDrawer
        selectedInteraction={selectedInteraction}
        fullscreen={Boolean(focusedSlug)}
        selectedOpportunity={data ? { ...data, interactions: displayedInteractions } : null}
        onClose={closeInteraction}
        onSelectInteraction={selectInteraction}
        onOperationStart={() => setIsInteractionOperationPending(true)}
        onOperationEnd={() => setIsInteractionOperationPending(false)}
      />

      <AddInteractionModal
        isOpen={showAddInteractionModal}
        onClose={() => setShowAddInteractionModal(false)}
        opportunitySlug={opportunitySlug}
        companyName={data.company.name}
        roleTitle={data.roleTitle}
        onSaved={() => {
          setIsInteractionOperationPending(true);
          refresh();
          setShowAddInteractionModal(false);
          // Wait for the query to refetch before removing loader
          setTimeout(() => setIsInteractionOperationPending(false), 1000);
        }}
      />
    </>
  );
}

function FocusedInteractionCard({
  interaction,
  opportunitySlug,
  opportunityCompanyName,
  onOpen,
}: {
  interaction: Interaction;
  opportunitySlug: string;
  opportunityCompanyName: string;
  onOpen: () => void;
}) {
  const badge = getInteractionBadgeMeta(interaction);
  const duration = formatDurationBetween(interaction.date, interaction.endDate);

  // Fetch contacts to get job titles and research status
  const { data: contacts = [] } = useQuery({
    queryKey: ["opportunity-contacts", opportunitySlug],
    queryFn: () => api.getOpportunityContacts(opportunitySlug),
  });

  // Parse participant names and filter out blank entries
  const personNames = interaction.personName
    ? interaction.personName
        .split(/\s+and\s+|,\s*/)
        .map((name) => name.trim())
        .filter((name) => name.length > 0)
    : [];

  // Match contacts by name with multiple strategies
  const personRecords = personNames.map((name) => {
    // If name looks like an email, match by email
    const isEmail = name.includes("@");
    if (isEmail) {
      return (contacts as Person[]).find((c) => c.email === name);
    }

    // Otherwise, try multiple name matching strategies:
    // 1. Exact match
    const exactMatch = (contacts as Person[]).find((c) => c.name === name);
    if (exactMatch) return exactMatch;

    // 2. Case-insensitive match
    const caseInsensitiveMatch = (contacts as Person[]).find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (caseInsensitiveMatch) return caseInsensitiveMatch;

    // 3. Full name contains contact name (e.g., "Rotem Zikorel" contains "Rotem")
    // Guard against blank names to prevent matching empty strings
    if (name.length > 0) {
      const containsMatch = (contacts as Person[]).find((c) => {
        const nameLower = name.toLowerCase();
        const contactNameLower = c.name.toLowerCase();
        return nameLower.includes(contactNameLower) || contactNameLower.includes(nameLower);
      });
      if (containsMatch) return containsMatch;
    }

    return undefined;
  });

  return (
    <WorkspacePanel
      title={interaction.stage || interaction.type}
      actions={
        <ActionGroup>
          {interaction.meetingLink ? (
            <IconLink href={interaction.meetingLink} icon="videocam" target="_blank" rel="noopener noreferrer">
              Join meeting
            </IconLink>
          ) : null}
          <Button variant="secondary" leadingIcon="open_in_full" onClick={onOpen}>
            Open details
          </Button>
        </ActionGroup>
      }
    >
      <Stack>
        <ActionGroup>
          <bdi>{formatDateTimeRange(interaction.date, interaction.endDate)}</bdi>
          {duration ? <span>{duration}</span> : null}
          <Badge value={interaction.status} tone={badge.tone}>
            {badge.label}
          </Badge>
          <Badge value={interaction.type}>{interaction.type}</Badge>
        </ActionGroup>
        {personNames.length > 0 ? (
          <ParticipantsCard
            personNames={personNames}
            personRecords={personRecords}
            opportunitySlug={opportunitySlug}
            opportunityCompanyName={opportunityCompanyName}
          />
        ) : null}
      </Stack>
    </WorkspacePanel>
  );
}

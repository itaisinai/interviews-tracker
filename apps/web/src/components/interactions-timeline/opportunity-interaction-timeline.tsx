import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  Button,
  Collapsible,
  IconButton,
  Inline,
  Stack,
  SupportingText,
  TableIdentity,
  TextLink,
  TimelineHeader,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { initials } from "../../lib/format";
import { getOpportunityProcessBadgeMeta } from "../../lib/interaction-status";
import type { Interaction, Opportunity } from "../../lib/types";
import { Badge } from "../badge";
import { Timeline } from "../timeline";

type OpportunityInteractionTimelineProps = {
  companyName: string;
  roleTitle: string;
  interactions: Interaction[];
  opportunity?: Pick<Opportunity, "slug" | "roleTitle" | "status" | "pipelineType"> | null;
  selectedInteractionSlug: string | null;
  onSelectInteraction: (interactionSlug: string) => void;
  onDeleteInteraction?: (interactionSlug: string) => void;
  isDeletingInteraction?: (interactionSlug: string) => boolean;
  opportunityHref?: string;
  defaultCollapsed?: boolean;
  referenceDate?: Date;
};

export function OpportunityInteractionTimeline({
  companyName,
  roleTitle,
  interactions,
  opportunity,
  selectedInteractionSlug,
  onSelectInteraction,
  onDeleteInteraction,
  isDeletingInteraction,
  opportunityHref,
  defaultCollapsed = true,
  referenceDate = new Date(),
}: OpportunityInteractionTimelineProps) {
  const contentId = useId();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const orderedInteractions = useMemo(() => {
    return [...interactions].sort((left, right) => {
      const leftTime = new Date(left.date).getTime();
      const rightTime = new Date(right.date).getTime();
      if (leftTime !== rightTime) {
        return leftTime - rightTime;
      }

      return left.slug.localeCompare(right.slug);
    });
  }, [interactions]);

  const opportunityBadge = useMemo(
    () =>
      getOpportunityProcessBadgeMeta(
        opportunity ?? orderedInteractions[0]?.jobOpportunity ?? null,
        orderedInteractions
      ),
    [opportunity, orderedInteractions]
  );
  const latestInteraction = orderedInteractions.at(-1) ?? null;
  const summary = (
    <TableIdentity
      as="span"
      initials={initials(companyName)}
      avatarSize="content"
      label={<bdi>{companyName}</bdi>}
      detail={<bdi>{roleTitle}</bdi>}
      metadata={
        <Inline as="span" wrap>
          {opportunityBadge ? <Badge tone={opportunityBadge.tone}>{opportunityBadge.label}</Badge> : null}
          <SupportingText>
            {orderedInteractions.length} {orderedInteractions.length === 1 ? "interaction" : "interactions"}
          </SupportingText>
        </Inline>
      }
    />
  );

  return (
    <WorkspacePanel>
      <Stack>
        <TimelineHeader>
          {opportunityHref ? (
            <TextLink
              as={Link}
              variant="row"
              to={opportunityHref}
              aria-label={`Open ${companyName} ${roleTitle} opportunity`}
            >
              {summary}
            </TextLink>
          ) : latestInteraction ? (
            <Button
              variant="record"
              size="content"
              aria-label={`Open ${companyName} ${roleTitle} interaction drawer`}
              onClick={() => onSelectInteraction(latestInteraction.slug)}
            >
              {summary}
            </Button>
          ) : (
            summary
          )}
          <IconButton
            icon="expand_more"
            label={collapsed ? "Expand timeline" : "Collapse timeline"}
            title={collapsed ? "Expand timeline" : "Collapse timeline"}
            aria-expanded={!collapsed}
            aria-controls={contentId}
            onClick={() => setCollapsed((value) => !value)}
          />
        </TimelineHeader>
        <Collapsible open={!collapsed} id={contentId}>
          <Timeline
            interactions={orderedInteractions}
            showHeader={false}
            selectedInteractionSlug={selectedInteractionSlug}
            onSelectInteraction={onSelectInteraction}
            onDeleteInteraction={onDeleteInteraction}
            isDeletingInteraction={isDeletingInteraction}
            referenceDate={referenceDate}
          />
        </Collapsible>
      </Stack>
    </WorkspacePanel>
  );
}

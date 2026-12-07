import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  Button,
  IconButton,
  Inline,
  Stack,
  SupportingText,
  TableIdentity,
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
  const nextStepText =
    latestInteraction?.followUp?.trim() ||
    latestInteraction?.stage?.trim() ||
    latestInteraction?.outcome?.trim() ||
    latestInteraction?.type?.trim() ||
    null;
  const summary = (
    <Stack as="span" spacing="compact">
      <TableIdentity
        as="span"
        initials={initials(companyName)}
        label={<bdi>{companyName}</bdi>}
        detail={<bdi>{roleTitle}</bdi>}
      />
      <Inline as="span" wrap>
        {opportunityBadge ? <Badge tone={opportunityBadge.tone}>{opportunityBadge.label}</Badge> : null}
        <SupportingText>
          {orderedInteractions.length} {orderedInteractions.length === 1 ? "interaction" : "interactions"}
        </SupportingText>
      </Inline>
      {collapsed ? <SupportingText>Next step · {nextStepText ?? "Review"}</SupportingText> : null}
    </Stack>
  );

  return (
    <WorkspacePanel
      actions={
        <IconButton
          icon={collapsed ? "expand_more" : "expand_less"}
          label={collapsed ? "Expand timeline" : "Collapse timeline"}
          title={collapsed ? "Expand timeline" : "Collapse timeline"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        />
      }
    >
      <Stack>
        {opportunityHref ? (
          <Link
            to={opportunityHref}
            aria-label={`Open ${companyName} ${roleTitle} opportunity`}
            className="block rounded-lg hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            {summary}
          </Link>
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
        {collapsed ? null : (
          <Timeline
            interactions={orderedInteractions}
            showHeader={false}
            selectedInteractionSlug={selectedInteractionSlug}
            onSelectInteraction={onSelectInteraction}
            onDeleteInteraction={onDeleteInteraction}
            isDeletingInteraction={isDeletingInteraction}
            referenceDate={referenceDate}
          />
        )}
      </Stack>
    </WorkspacePanel>
  );
}

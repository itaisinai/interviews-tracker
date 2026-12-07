import { useMemo } from "react";

import {
  Button,
  IconLink,
  Inline,
  Stack,
  SupportingText,
  Text,
  TimelineItem,
  TimelineRail,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { displayLabelForEnumValue, normalizeInteractionType } from "../../lib/enum-labels";
import { formatDateTime } from "../../lib/format";
import { getInteractionTimelineBadgeMeta } from "../../lib/interaction-status";
import type { Interaction } from "../../lib/types";
import { Badge } from "../badge";

type TimelineProps = {
  title?: string;
  interactions: readonly Interaction[];
  showHeader?: boolean;
  selectedInteractionSlug?: string | null;
  onSelectInteraction?: (interactionSlug: string) => void;
  onDeleteInteraction?: (interactionSlug: string) => void;
  onAddInteraction?: () => void;
  isDeletingInteraction?: (interactionSlug: string) => boolean;
  referenceDate?: Date;
};

export function Timeline({
  title = "Interaction timeline",
  interactions,
  showHeader = true,
  selectedInteractionSlug = null,
  onSelectInteraction,
  onDeleteInteraction,
  onAddInteraction,
  isDeletingInteraction,
  referenceDate = new Date(),
}: TimelineProps) {
  const ordered = useMemo(
    () =>
      [...interactions].sort(
        (left, right) => Date.parse(left.date) - Date.parse(right.date) || left.slug.localeCompare(right.slug)
      ),
    [interactions]
  );
  const content = ordered.length ? (
    <TimelineRail>
      {ordered.map((item) => {
        const selected = selectedInteractionSlug === item.slug;
        const badge = getInteractionTimelineBadgeMeta(item, ordered);
        const upcoming = Date.parse(item.date) > referenceDate.getTime();
        const label = displayLabelForEnumValue(normalizeInteractionType(item.type)) ?? item.type;
        const summary = (
          <Stack as="span" spacing="tight">
            <Inline as="span" wrap>
              <Text as="span" size="caption" tone="primary">
                <bdi>{formatDateTime(item.date, referenceDate)}</bdi>
              </Text>
              {upcoming ? <Badge tone="warning">Upcoming</Badge> : null}
              {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : null}
            </Inline>
            <Text as="span" block weight="strong">
              {label}
            </Text>
            <SupportingText>
              {[item.personName, item.personRole, item.stage].filter(Boolean).join(" · ")}
            </SupportingText>
          </Stack>
        );
        return (
          <TimelineItem
            key={item.slug}
            interactive={Boolean(onSelectInteraction)}
            selected={selected}
            upcoming={upcoming}
            summary={
              onSelectInteraction ? (
                <Button
                  variant="record"
                  size="content"
                  aria-current={selected ? "true" : undefined}
                  aria-haspopup="dialog"
                  data-timeline-row-trigger
                  onClick={() => onSelectInteraction(item.slug)}
                >
                  {summary}
                </Button>
              ) : (
                summary
              )
            }
            actions={
              onDeleteInteraction ? (
                <Button
                  size="icon"
                  variant="danger"
                  leadingIcon="delete"
                  aria-label="Delete interaction"
                  loading={isDeletingInteraction?.(item.slug)}
                  onClick={() => onDeleteInteraction(item.slug)}
                />
              ) : undefined
            }
          >
            {item.followUp ? (
              <Inline wrap>
                <Text weight="medium">Next action</Text>
                <FollowUpText text={item.followUp} />
              </Inline>
            ) : null}
          </TimelineItem>
        );
      })}
    </TimelineRail>
  ) : (
    <SupportingText>No interactions found for this opportunity yet.</SupportingText>
  );

  return showHeader ? (
    <WorkspacePanel
      title={title}
      actions={
        onAddInteraction ? (
          <Button variant="secondary" leadingIcon="add" onClick={onAddInteraction}>
            Add interaction
          </Button>
        ) : undefined
      }
    >
      {content}
    </WorkspacePanel>
  ) : (
    content
  );
}

function FollowUpText({ text }: { text: string }) {
  const booking = /^Select an interview time:\s*(https?:\/\/\S+)$/i.exec(text);
  const parts = booking ? ["", booking[1]] : text.split(/(https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?])/gi);

  return parts.map((part, index) =>
    index % 2 === 0 ? (
      <SupportingText key={index}>{part}</SupportingText>
    ) : (
      <IconLink key={index} href={part} target="_blank" rel="noopener noreferrer">
        {booking ? "Select a time" : "Open link"}
      </IconLink>
    )
  );
}

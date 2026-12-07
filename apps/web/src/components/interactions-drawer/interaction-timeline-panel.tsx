import { Badge, Inline, Stack, Surface, Text } from "@interviews-tracker/design-system";

import type { Interaction } from "../../lib/types";
import { Timeline } from "../timeline";

type InteractionTimelinePanelProps = {
  companyName: string;
  interactions: readonly Interaction[];
  selectedInteractionSlug: string | null;
  onSelectInteraction?: (interactionSlug: string) => void;
  onDeleteInteraction?: (interactionSlug: string) => void;
  isDeletingInteraction?: (interactionSlug: string) => boolean;
  referenceDate?: Date;
};

export function InteractionTimelinePanel({
  companyName,
  interactions,
  selectedInteractionSlug,
  onSelectInteraction,
  onDeleteInteraction,
  isDeletingInteraction,
  referenceDate = new Date(),
}: InteractionTimelinePanelProps) {
  return (
    <Surface as="section" padding="roomy">
      <Inline justify="between" spacing="normal">
        <Stack spacing="tight">
          <Text size="label" tone="muted">
            Opportunity timeline
          </Text>
          <Text as="h4" size="title" weight="strong" lines={1}>
            {companyName}
          </Text>
        </Stack>
        <Badge>
          {interactions.length} {interactions.length === 1 ? "interaction" : "interactions"}
        </Badge>
      </Inline>

      <Stack before="comfortable" spacing="tight">
        <Timeline
          title={companyName}
          interactions={interactions}
          showHeader={false}
          selectedInteractionSlug={selectedInteractionSlug}
          onSelectInteraction={onSelectInteraction}
          onDeleteInteraction={onDeleteInteraction}
          isDeletingInteraction={isDeletingInteraction}
          referenceDate={referenceDate}
        />
      </Stack>
    </Surface>
  );
}

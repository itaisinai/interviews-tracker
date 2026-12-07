import { useNavigate } from "react-router-dom";

import { Building2, Maximize2, X } from "lucide-react";

import { Button, Icon, Inline, Stack, Surface, Text } from "@interviews-tracker/design-system";

import type { Interaction, Opportunity } from "../../lib/types";

type InteractionDrawerHeaderProps = {
  opportunity: Opportunity | null;
  interaction: Interaction;
  onClose: () => void;
  onOpenFullscreen?: () => void;
};

export function InteractionDrawerHeader({
  opportunity,
  interaction,
  onClose,
  onOpenFullscreen,
}: InteractionDrawerHeaderProps) {
  const navigate = useNavigate();
  return (
    <Surface>
      <Inline wrap alignment="start" justify="between">
        <Stack spacing="tight">
          <Text size="label" tone="muted">
            Interaction details
          </Text>
          <Text as="h3" size="title" weight="strong" lines={1}>
            {opportunity?.company?.name ?? interaction.jobOpportunity?.company?.name ?? "Interaction"}
          </Text>
          <Text tone="muted" lines={1}>
            {opportunity?.roleTitle ?? interaction.jobOpportunity?.roleTitle ?? "-"}
          </Text>
        </Stack>
        <Inline alignment="start">
          {opportunity?.company?.name ? (
            <Button
              variant="secondary"
              onClick={() => navigate(`/companies/${opportunity.company?.slug}`)}
              title={`Open ${opportunity.company?.name} company page`}
            >
              <Icon glyph={Building2} size={16} />
              Company
            </Button>
          ) : null}
          {onOpenFullscreen && (
            <Button variant="secondary" onClick={onOpenFullscreen} title="Open in fullscreen">
              <Icon glyph={Maximize2} size={16} />
              Fullscreen
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            <Icon glyph={X} size={16} />
            Close
          </Button>
        </Inline>
      </Inline>
    </Surface>
  );
}

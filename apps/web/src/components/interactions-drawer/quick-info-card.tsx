import { DetailList, Inline, MaterialIcon, Surface, Text } from "@interviews-tracker/design-system";

import { displayLabelForEnumValue, normalizeInteractionType } from "../../lib/enum-labels";
import type { Interaction } from "../../lib/types";

type QuickInfoCardProps = {
  interaction: Interaction;
};

export function QuickInfoCard({ interaction }: QuickInfoCardProps) {
  const typeLabel = displayLabelForEnumValue(normalizeInteractionType(interaction.type)) ?? interaction.type;

  // Determine source from gmailMessageId
  const source = interaction.gmailMessageId ? "Gmail" : "Manual";

  // Extract organizer from personName (first person in the list)
  const organizer = interaction.personName?.split(/\s+and\s+|,\s*/)[0]?.trim() || "—";

  return (
    <Surface>
      <Inline after="normal">
        <MaterialIcon name="info" size={18} tone="muted" />
        <Text as="h3" size="detail" weight="strong">
          Quick Info
        </Text>
      </Inline>

      <DetailList
        items={[
          { label: "Type", value: typeLabel },
          { label: "Stage", value: interaction.stage || "—" },
          { label: "Organizer", value: organizer },
          {
            label: "Source",
            value: (
              <Inline>
                {source}
                {source === "Gmail" ? <MaterialIcon name="mail" size={14} tone="danger" /> : null}
              </Inline>
            ),
          },
        ]}
      />
    </Surface>
  );
}

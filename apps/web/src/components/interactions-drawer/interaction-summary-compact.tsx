import { MessageSquare, Pencil, PencilOff, Trash2 } from "lucide-react";

import {
  Button,
  FlexItem,
  Icon,
  Inline,
  MaterialIcon,
  RecordIcon,
  Surface,
  Text,
} from "@interviews-tracker/design-system";

import { displayLabelForEnumValue, normalizeInteractionType } from "../../lib/enum-labels";
import { formatDateTimeRange } from "../../lib/format";
import type { Interaction } from "../../lib/types";
import { Badge } from "../badge";

type InteractionSummaryCompactProps = {
  interaction: Interaction;
  statusBadge: {
    label: string;
    tone: "blue" | "green" | "red" | "muted" | "warning";
  } | null;
  onEdit: () => void;
  onCancelEditing: () => void;
  onDelete: () => void;
  onAddFeedback: () => void;
  isAddFeedbackDisabled?: boolean;
  isEditing?: boolean;
};

export function InteractionSummaryCompact({
  interaction,
  statusBadge,
  onEdit,
  onCancelEditing,
  onDelete,
  onAddFeedback,
  isAddFeedbackDisabled = false,
  isEditing = false,
}: InteractionSummaryCompactProps) {
  const typeLabel = displayLabelForEnumValue(normalizeInteractionType(interaction.type)) ?? interaction.type;
  const dateTimeRange = formatDateTimeRange(interaction.date, interaction.endDate);

  return (
    <Surface>
      <Inline alignment="start" spacing="roomy">
        <RecordIcon tone="accent">
          <MaterialIcon name="event" size={20} />
        </RecordIcon>

        {/* Content */}
        <FlexItem>
          <Inline alignment="start" justify="between" spacing="roomy">
            <div>
              <Text as="h3" weight="strong" after="tight">
                {typeLabel}
              </Text>
              <Inline>
                <MaterialIcon name="schedule" size={16} />
                <span>{dateTimeRange}</span>
              </Inline>
              {interaction.stage && (
                <Inline before="compact">
                  <Badge tone="blue">{interaction.stage}</Badge>
                  {statusBadge && <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>}
                </Inline>
              )}
            </div>

            {/* Actions */}
            <Inline wrap>
              <Button
                type="button"
                onClick={onAddFeedback}
                disabled={isAddFeedbackDisabled}
                variant="secondary"
                size="icon"
                title={isAddFeedbackDisabled ? "Save or cancel edits before adding feedback" : "Add Feedback"}
              >
                <Icon glyph={MessageSquare} size={16} />
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (isEditing) {
                    onCancelEditing();
                  } else {
                    onEdit();
                  }
                }}
                variant="secondary"
                size="icon"
                title="Edit"
              >
                {isEditing ? <Icon glyph={PencilOff} size={16} /> : <Icon glyph={Pencil} size={16} />}
              </Button>
              <Button type="button" onClick={onDelete} variant="danger" size="icon" title="Delete">
                <Icon glyph={Trash2} size={16} />
              </Button>
            </Inline>
          </Inline>
        </FlexItem>
      </Inline>
    </Surface>
  );
}

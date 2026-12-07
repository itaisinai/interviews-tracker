import type { OpportunitySource } from "@interviews-tracker/core";
import { Badge, type BadgeTone, Inline, MaterialIcon } from "@interviews-tracker/design-system";

interface SourceBadgeProps {
  source: OpportunitySource | null | undefined;
}

const SOURCE_CONFIG: Record<
  OpportunitySource,
  {
    label: string;
    icon: string;
    tone: BadgeTone;
  }
> = {
  GMAIL: {
    label: "Gmail",
    icon: "mail",
    tone: "red",
  },
  TELEGRAM: {
    label: "Telegram",
    icon: "send",
    tone: "blue",
  },
  LINKEDIN: {
    label: "LinkedIn",
    icon: "work",
    tone: "blue",
  },
  MANUAL: {
    label: "Manual",
    icon: "edit",
    tone: "neutral",
  },
  API: {
    label: "API",
    icon: "code",
    tone: "violet",
  },
  CHATBOT: {
    label: "Chatbot",
    icon: "chat",
    tone: "active",
  },
  OTHER: {
    label: "Other",
    icon: "more_horiz",
    tone: "neutral",
  },
};

export function SourceBadge({ source }: SourceBadgeProps) {
  if (!source) {
    return null;
  }

  const config = SOURCE_CONFIG[source];

  return (
    <Badge tone={config.tone} title={`Source: ${config.label}`}>
      <Inline as="span" spacing="tight">
        <MaterialIcon name={config.icon} size={14} />
        {config.label}
      </Inline>
    </Badge>
  );
}

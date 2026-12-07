import { Badge } from "@interviews-tracker/design-system";

interface StatusBadgeProps {
  status: "USED" | "HIDDEN" | "IGNORED";
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const tones = { USED: "neutral", HIDDEN: "red", IGNORED: "warning" } as const;

  const labels = {
    USED: "Used",
    HIDDEN: "Hidden",
    IGNORED: "Ignored",
  };

  return <Badge tone={tones[status]}>{labels[status]}</Badge>;
}

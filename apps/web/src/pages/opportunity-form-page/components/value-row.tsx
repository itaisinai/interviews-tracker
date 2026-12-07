import type { ReactNode } from "react";

import { Surface, Text } from "@interviews-tracker/design-system";

export function ValueRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Surface tone="muted">
      <Text size="label" tone="muted">
        {label}
      </Text>
      <Text as="div" before="compact">
        {value}
      </Text>
    </Surface>
  );
}

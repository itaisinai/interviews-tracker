import type { ReactNode } from "react";

import { DiffReviewRow } from "@interviews-tracker/design-system";

type ChangeRowProps = {
  icon: ReactNode;
  label: string;
  before?: string | null;
  after?: string | null;
  beforeEnd?: string | null;
  afterEnd?: string | null;
  changed: boolean;
  formatValue?: (value: string, endValue?: string | null) => string;
};

export function ChangeRow({ icon, label, before, after, beforeEnd, afterEnd, changed, formatValue }: ChangeRowProps) {
  function render(value?: string | null, end?: string | null) {
    if (!value) return null;
    return <bdi>{formatValue ? formatValue(value, end ?? null) : value}</bdi>;
  }

  return (
    <DiffReviewRow
      label={label}
      icon={icon}
      currentValue={render(before, beforeEnd)}
      newValue={render(after, afterEnd)}
      isChanged={changed || Boolean(!before && after)}
    />
  );
}

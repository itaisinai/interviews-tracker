import { type ReactNode, useState } from "react";

import { Button, DetailList, IconLink, WorkspacePanel } from "@interviews-tracker/design-system";

type SummaryRow = {
  label: string;
  value: ReactNode;
  href?: string | null;
};

type CompanySummaryCardProps = {
  title: string;
  rows: SummaryRow[];
  moreRows?: SummaryRow[];
  defaultRows: number;
};

export function CompanySummaryCard({ title, rows, moreRows = [], defaultRows }: CompanySummaryCardProps) {
  const [showMore, setShowMore] = useState(false);
  const hasHidden = rows.length > defaultRows || moreRows.length > 0;
  const visibleRows = showMore ? [...rows, ...moreRows] : rows.slice(0, defaultRows);

  return (
    <WorkspacePanel
      title={title}
      actions={
        hasHidden ? (
          <Button
            variant="text"
            aria-expanded={showMore}
            trailingIcon={showMore ? "expand_less" : "expand_more"}
            onClick={() => setShowMore(!showMore)}
          >
            {showMore ? "Show less" : "Show more"}
          </Button>
        ) : undefined
      }
    >
      <DetailList
        items={visibleRows.map(({ label, value, href }) => ({
          label,
          value: href ? (
            <IconLink href={href}>
              <bdi>{value}</bdi>
            </IconLink>
          ) : (
            <bdi>{value}</bdi>
          ),
        }))}
      />
    </WorkspacePanel>
  );
}

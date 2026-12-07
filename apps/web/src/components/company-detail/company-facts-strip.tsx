import { Button, DetailList, WorkspacePanel } from "@interviews-tracker/design-system";

import { formatCompactFunding } from "./company-detail-formatters";

type CompanyFact = {
  label: string;
  value: string;
};

type CompanyFactsStripProps = {
  facts: CompanyFact[];
  onResearchClick: () => void;
};

export function CompanyFactsStrip({ facts, onResearchClick }: CompanyFactsStripProps) {
  return (
    <WorkspacePanel
      title="Company facts"
      actions={
        <Button leadingIcon="travel_explore" onClick={onResearchClick}>
          Research company
        </Button>
      }
    >
      {facts.length > 0 ? (
        <DetailList
          items={facts.map(({ label, value }) => ({
            label,
            value: label === "Funding" ? formatCompactFunding(value) : value,
          }))}
        />
      ) : null}
    </WorkspacePanel>
  );
}

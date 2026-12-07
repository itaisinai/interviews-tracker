import { useNavigate } from "react-router-dom";

import { Button, FormField, Select, Stack, SupportingText, WorkspacePanel } from "@interviews-tracker/design-system";

import type { Opportunity } from "../../lib/types";
import { GmailInteractionPanel } from "../gmail-interaction-panel";

type GmailImportPanelProps = {
  opportunities: Opportunity[];
  selectedOpportunitySlug: string;
  selectedOpportunity: Opportunity | null;
  onSelectOpportunity: (opportunitySlug: string) => void;
  onClose: () => void;
  onSaved: () => void;
};

export function GmailImportPanel({
  opportunities,
  selectedOpportunitySlug,
  selectedOpportunity,
  onSelectOpportunity,
  onClose,
  onSaved,
}: GmailImportPanelProps) {
  const navigate = useNavigate();

  return (
    <WorkspacePanel
      title="Add interaction from Gmail"
      actions={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <Stack>
        <FormField label="Opportunity">
          <Select value={selectedOpportunitySlug} onChange={(event) => onSelectOpportunity(event.target.value)}>
            <option value="">Select company / role</option>
            {opportunities.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.company.name} · {item.roleTitle}
              </option>
            ))}
          </Select>
        </FormField>
        {selectedOpportunity ? (
          <GmailInteractionPanel
            key={selectedOpportunity.slug}
            opportunitySlug={selectedOpportunity.slug}
            companyName={selectedOpportunity.company.name}
            roleTitle={selectedOpportunity.roleTitle}
            onSaved={(interaction) => {
              onSaved();
              if (interaction)
                navigate(
                  `/opportunities/${encodeURIComponent(interaction.jobOpportunity?.slug ?? selectedOpportunity.slug)}?interaction=${encodeURIComponent(interaction.slug)}`
                );
            }}
          />
        ) : (
          <SupportingText>Choose an opportunity to search related emails.</SupportingText>
        )}
      </Stack>
    </WorkspacePanel>
  );
}

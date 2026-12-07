import { useId, useState } from "react";

import {
  ActionGroup,
  Badge,
  Button,
  FormField,
  Input,
  PanelGrid,
  Select,
  Stack,
  Textarea,
  WorkspaceColumns,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { interactionStatusOptions, interactionTypeOptions } from "../../lib/enum-labels";
import type { GmailEmailExtractionAnalysis, GmailInteractionDraft, GmailStructuredEmail } from "../../lib/types";

import { GmailDateTimeFields } from "./gmail-date-time-fields";
import { GmailReviewSidebar } from "./gmail-review-sidebar";

type GmailCreateReviewProps = {
  draft: GmailInteractionDraft;
  selectedEmail: GmailStructuredEmail;
  analysis: GmailEmailExtractionAnalysis | null;
  isAttaching: boolean;
  saveInteractionPending: boolean;
  onAcceptChanges: (updatedDraft: GmailInteractionDraft) => void;
  onCancel: () => void;
};

const shortFields = [
  { key: "stage", label: "Stage" },
  { key: "personName", label: "Person name" },
  { key: "personRole", label: "Person role" },
  { key: "meetingLink", label: "Meeting link" },
] as const;

const longFields = [
  { key: "agenda", label: "Agenda" },
  { key: "notes", label: "Notes" },
  { key: "outcome", label: "Outcome" },
  { key: "followUp", label: "Follow-up" },
] as const;

export function GmailCreateReview({
  draft,
  selectedEmail,
  analysis,
  isAttaching,
  saveInteractionPending,
  onAcceptChanges,
  onCancel,
}: GmailCreateReviewProps) {
  const [localDraft, setLocalDraft] = useState(draft);
  const formId = useId();
  const saving = isAttaching || saveInteractionPending;
  const confidencePercent = analysis ? (analysis.hasCalendar ? 95 : analysis.dateSource === "text" ? 85 : 75) : 95;

  function update(changes: Partial<GmailInteractionDraft>) {
    setLocalDraft((previous) => ({ ...previous, ...changes }));
  }

  return (
    <WorkspaceColumns
      balance="primary"
      primary={
        <WorkspacePanel title="Review interaction" actions={<Badge tone="green">From Gmail</Badge>}>
          <form
            id={formId}
            onSubmit={(event) => {
              event.preventDefault();
              onAcceptChanges(localDraft);
            }}
          >
            <Stack>
              <GmailDateTimeFields date={localDraft.date} endDate={localDraft.endDate} onChange={update} />
              <PanelGrid>
                <FormField label="Type">
                  <Select
                    value={localDraft.type}
                    onChange={(event) => update({ type: event.target.value as GmailInteractionDraft["type"] })}
                  >
                    {interactionTypeOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label="Status">
                  <Select
                    value={localDraft.status}
                    onChange={(event) => update({ status: event.target.value as GmailInteractionDraft["status"] })}
                  >
                    {interactionStatusOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </FormField>
                {shortFields.map(({ key, label }) => (
                  <FormField key={key} label={label}>
                    <Input
                      type={key === "meetingLink" ? "url" : "text"}
                      value={localDraft[key] ?? ""}
                      onChange={(event) => update({ [key]: event.target.value || null })}
                    />
                  </FormField>
                ))}
              </PanelGrid>
              {longFields.map(({ key, label }) => (
                <FormField key={key} label={label}>
                  <Textarea
                    value={localDraft[key] ?? ""}
                    onChange={(event) => update({ [key]: event.target.value || null })}
                  />
                </FormField>
              ))}
              <ActionGroup>
                <Button type="submit" form={formId} loading={saving} loadingLabel="Saving…" leadingIcon="check_circle">
                  Create interaction
                </Button>
                <Button variant="secondary" disabled={saving} onClick={onCancel}>
                  Cancel
                </Button>
              </ActionGroup>
            </Stack>
          </form>
        </WorkspacePanel>
      }
      secondary={
        <GmailReviewSidebar selectedEmail={selectedEmail} analysis={analysis} confidencePercent={confidencePercent} />
      }
    />
  );
}

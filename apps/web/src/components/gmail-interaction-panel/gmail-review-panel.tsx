import type { ReactNode } from "react";

import {
  AlertMessage,
  Button,
  DetailList,
  FormField,
  FormGrid,
  IconLink,
  Inline,
  Input,
  Select,
  Stack,
  Surface,
  Text,
  Textarea,
} from "@interviews-tracker/design-system";

import { interactionStatusOptions, interactionTypeOptions } from "../../lib/enum-labels";
import { formatTimestamp } from "../../lib/format";
import type {
  GmailEmailExtractionAnalysis,
  GmailInteractionDraft,
  GmailStructuredEmail,
  Interaction,
} from "../../lib/types";
import { Badge } from "../badge";

import { GmailDateTimeFields } from "./gmail-date-time-fields";
import { type InteractionDiffField } from "./gmail-interaction-panel-helpers";

type GmailReviewPanelProps = {
  draft: GmailInteractionDraft;
  selectedEmail: GmailStructuredEmail;
  analysis: GmailEmailExtractionAnalysis | null;
  attachTargetInteraction: Interaction | null;
  attachTargetId: string;
  isAttachMode: boolean;
  hasParsedInteractionChanges: boolean;
  changedInteractionFields: Set<InteractionDiffField>;
  changedFieldLabels: string[];
  saveMessage: string | null;
  saveError: string | null;
  saveInteractionPending: boolean;
  isAttaching: boolean;
  opportunityInteractions: Interaction[];
  onSelectAnotherEmail: () => void;
  onSaveInteraction: () => void;
  onAttachToExistingInteraction: () => void;
  onAttachTargetIdChange: (value: string) => void;
  onDraftChange: (next: GmailInteractionDraft) => void;
};

export function GmailReviewPanel({
  draft,
  selectedEmail,
  analysis,
  attachTargetInteraction,
  attachTargetId,
  isAttachMode,
  hasParsedInteractionChanges,
  changedInteractionFields,
  changedFieldLabels,
  saveMessage,
  saveError,
  saveInteractionPending,
  isAttaching,
  opportunityInteractions,
  onSelectAnotherEmail,
  onSaveInteraction,
  onAttachToExistingInteraction,
  onAttachTargetIdChange,
  onDraftChange,
}: GmailReviewPanelProps) {
  return (
    <Surface tone="muted" padding="roomy" before="spacious">
      <Inline wrap justify="between" alignment="start" spacing="roomy">
        <div>
          <Text size="label" tone="muted">
            Review interaction
          </Text>
          <Text as="h4" size="title" weight="strong">
            {selectedEmail.subject}
          </Text>
          <Text tone="muted" before="tight">
            {selectedEmail.fromRaw}
          </Text>
          <Text size="detail" tone="muted" before="compact">
            {analysis?.dateSource === "calendar"
              ? "Date source: calendar invite"
              : analysis?.dateSource === "text"
                ? "Date source: email text"
                : "Date source: email header"}
          </Text>
        </div>
        <Inline wrap>
          <Button
            variant="secondary"
            disabled={saveInteractionPending}
            leadingIcon="close"
            onClick={onSelectAnotherEmail}
          >
            Select another email
          </Button>
          {!isAttachMode ? (
            <Button
              variant="primary"
              loading={saveInteractionPending}
              loadingLabel="Saving..."
              leadingIcon="save"
              onClick={onSaveInteraction}
            >
              Save interaction
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={isAttaching}
              loadingLabel={hasParsedInteractionChanges ? "Accepting..." : "Attaching..."}
              leadingIcon="link"
              disabled={!draft || !selectedEmail || !attachTargetId}
              onClick={onAttachToExistingInteraction}
            >
              {hasParsedInteractionChanges ? "Accept changes" : "Attach email"}
            </Button>
          )}
        </Inline>
      </Inline>

      <Stack spacing="compact" before="comfortable">
        {saveMessage ? <AlertMessage tone="success">{saveMessage}</AlertMessage> : null}
        {saveError ? <AlertMessage tone="error">{saveError}</AlertMessage> : null}
      </Stack>

      {attachTargetInteraction ? (
        <Surface before="roomy">
          <Inline wrap>
            <Text size="label" tone="muted">
              Parsed changes
            </Text>
            {hasParsedInteractionChanges ? (
              <Badge value="Changed" tone="warning">
                {changedInteractionFields.size} changed
              </Badge>
            ) : (
              <Badge value="No changes" tone="green">
                No field changes
              </Badge>
            )}
          </Inline>
          <Text tone="muted" before="compact">
            {hasParsedInteractionChanges
              ? "The parsed email has different details from the selected interaction. Review the changed badges below, then accept changes to update the interaction."
              : "The parsed email matches the selected interaction details. Attaching will only link the source email."}
          </Text>
          {hasParsedInteractionChanges ? (
            <Stack before="normal">
              <Inline wrap>
                {changedFieldLabels.map((label) => (
                  <Badge key={label} value={label} tone="warning">
                    {label}
                  </Badge>
                ))}
              </Inline>
            </Stack>
          ) : null}
        </Surface>
      ) : null}

      {!isAttachMode ? (
        <Surface tone="muted" before="roomy">
          <Inline wrap justify="between" spacing="normal">
            <div>
              <Text size="label" tone="muted">
                Attach to existing
              </Text>
              <Text tone="muted" before="tight">
                Update an existing interaction with this email instead of creating a new one.
              </Text>
            </div>
            <Button
              variant="secondary"
              loading={isAttaching}
              loadingLabel={hasParsedInteractionChanges ? "Accepting..." : "Attaching..."}
              leadingIcon="link"
              disabled={!draft || !selectedEmail || !attachTargetId || saveInteractionPending}
              onClick={onAttachToExistingInteraction}
            >
              {hasParsedInteractionChanges ? "Accept changes" : "Attach email"}
            </Button>
          </Inline>
          {opportunityInteractions.length ? (
            <Stack before="comfortable">
              <FormField label="Existing interaction">
                <Select value={attachTargetId} onChange={(event) => onAttachTargetIdChange(event.target.value)}>
                  {opportunityInteractions.map((interaction) => (
                    <option key={interaction.slug} value={interaction.slug}>
                      {formatTimestamp(interaction.date)} · {interaction.type}
                      {interaction.personName ? ` · ${interaction.personName}` : ""}
                    </option>
                  ))}
                </Select>
              </FormField>
            </Stack>
          ) : (
            <Text tone="muted" before="comfortable">
              No existing interactions yet.
            </Text>
          )}
        </Surface>
      ) : null}

      <Surface before="roomy">
        <DetailList
          items={[
            { label: "Source email", value: selectedEmail.subject },
            { label: "From", value: selectedEmail.fromRaw },
            { label: "Message date", value: formatTimestamp(selectedEmail.internalDate) },
            ...(selectedEmail.calendar?.start
              ? [{ label: "Calendar start", value: formatTimestamp(selectedEmail.calendar.start) }]
              : []),
            ...(selectedEmail.calendar?.end
              ? [{ label: "Calendar end", value: formatTimestamp(selectedEmail.calendar.end) }]
              : []),
            ...(selectedEmail.calendar?.location
              ? [{ label: "Location", value: selectedEmail.calendar.location }]
              : []),
            ...(draft.meetingLink
              ? [
                  {
                    label: "Meeting link",
                    value: (
                      <IconLink href={draft.meetingLink} target="_blank" rel="noreferrer noopener">
                        {draft.meetingLink}
                      </IconLink>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Surface>

      <Stack spacing="comfortable" before="roomy">
        <Field label="Date and time" changed={changedInteractionFields.has("date")}>
          <GmailDateTimeFields
            date={draft.date}
            endDate={draft.endDate}
            onChange={(updates) => onDraftChange({ ...draft, ...updates })}
          />
        </Field>

        <FormGrid>
          <Field label="Type" changed={changedInteractionFields.has("type")}>
            <Select
              value={draft.type}
              onChange={(event) =>
                onDraftChange({
                  ...draft,
                  type: event.target.value as GmailInteractionDraft["type"],
                })
              }
            >
              {interactionTypeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Stage" changed={changedInteractionFields.has("stage")}>
            <Input
              value={draft.stage ?? ""}
              onChange={(event) => onDraftChange({ ...draft, stage: event.target.value || null })}
            />
          </Field>
          <Field label="Status" changed={changedInteractionFields.has("status")}>
            <Select
              value={draft.status}
              onChange={(event) =>
                onDraftChange({
                  ...draft,
                  status: event.target.value as GmailInteractionDraft["status"],
                })
              }
            >
              {interactionStatusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Person name" changed={changedInteractionFields.has("personName")}>
            <Input
              value={draft.personName ?? ""}
              onChange={(event) =>
                onDraftChange({
                  ...draft,
                  personName: event.target.value || null,
                })
              }
            />
          </Field>
          <Field label="Person role" changed={changedInteractionFields.has("personRole")}>
            <Input
              value={draft.personRole ?? ""}
              onChange={(event) =>
                onDraftChange({
                  ...draft,
                  personRole: event.target.value || null,
                })
              }
            />
          </Field>
          <Field label="Agenda" changed={changedInteractionFields.has("agenda")}>
            <Textarea
              value={draft.agenda ?? ""}
              onChange={(event) => onDraftChange({ ...draft, agenda: event.target.value || null })}
            />
          </Field>
          <Field label="Meeting link" changed={changedInteractionFields.has("meetingLink")}>
            <Input
              type="url"
              placeholder="https://meet.google.com/..."
              value={draft.meetingLink ?? ""}
              onChange={(event) =>
                onDraftChange({
                  ...draft,
                  meetingLink: event.target.value || null,
                })
              }
            />
          </Field>
          <Field label="Notes" changed={changedInteractionFields.has("notes")}>
            <Textarea
              value={draft.notes ?? ""}
              onChange={(event) => onDraftChange({ ...draft, notes: event.target.value || null })}
            />
          </Field>
          <Field label="Outcome" changed={changedInteractionFields.has("outcome")}>
            <Textarea
              value={draft.outcome ?? ""}
              onChange={(event) => onDraftChange({ ...draft, outcome: event.target.value || null })}
            />
          </Field>
          <Field label="Follow-up" changed={changedInteractionFields.has("followUp")}>
            <Textarea
              value={draft.followUp ?? ""}
              onChange={(event) =>
                onDraftChange({
                  ...draft,
                  followUp: event.target.value || null,
                })
              }
            />
          </Field>
        </FormGrid>
      </Stack>
    </Surface>
  );
}

function Field({ label, changed = false, children }: { label: string; changed?: boolean; children: ReactNode }) {
  return (
    <FormField
      label={label}
      indicator={
        changed ? (
          <Badge value="Changed" tone="warning">
            Changed
          </Badge>
        ) : null
      }
    >
      {children}
    </FormField>
  );
}

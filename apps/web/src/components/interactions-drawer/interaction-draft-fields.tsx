import type { Dispatch, ReactNode, SetStateAction } from "react";

import { FormField, FormGrid, Input, RangeFields, Select, Text, Textarea } from "@interviews-tracker/design-system";

import { interactionStatusOptions, interactionTypeOptions } from "../../lib/enum-labels";
import type { InteractionDraft } from "../../lib/types";

type InteractionDraftFieldsProps = {
  draft: InteractionDraft;
  setDraft: Dispatch<SetStateAction<InteractionDraft | null>>;
};

export function InteractionDraftFields({ draft, setDraft }: InteractionDraftFieldsProps) {
  return (
    <FormGrid>
      <Field label="Date" help="When this interaction starts and ends.">
        <RangeFields>
          <Input
            type="datetime-local"
            aria-label="Start date and time"
            value={toDatetimeLocalValue(draft.date)}
            onChange={(event) =>
              setDraft({ ...draft, date: event.target.value ? new Date(event.target.value).toISOString() : draft.date })
            }
          />
          <Text as="span" tone="muted">
            -
          </Text>
          <Input
            type="datetime-local"
            aria-label="End date and time"
            value={toDatetimeLocalValue(draft.endDate ?? "")}
            min={toDatetimeLocalValue(draft.date)}
            onChange={(event) =>
              setDraft({ ...draft, endDate: event.target.value ? new Date(event.target.value).toISOString() : null })
            }
          />
        </RangeFields>
      </Field>
      <Field label="Type" help="What happened?">
        <Select
          value={draft.type}
          onChange={(event) => setDraft({ ...draft, type: event.target.value as InteractionDraft["type"] })}
        >
          {interactionTypeOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Stage" help="Hiring stage, if relevant.">
        <Input
          value={draft.stage ?? ""}
          onChange={(event) => setDraft({ ...draft, stage: event.target.value || null })}
        />
      </Field>
      <Field label="Status" help="Scheduling or state of this interaction.">
        <Select
          value={draft.status}
          onChange={(event) => setDraft({ ...draft, status: event.target.value as InteractionDraft["status"] })}
        >
          {interactionStatusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Person name" help="Who this interaction is with.">
        <Input
          value={draft.personName ?? ""}
          onChange={(event) => setDraft({ ...draft, personName: event.target.value || null })}
        />
      </Field>
      <Field label="Person role" help="Their role or title, if known.">
        <Input
          value={draft.personRole ?? ""}
          onChange={(event) => setDraft({ ...draft, personRole: event.target.value || null })}
        />
      </Field>
      <Field label="Agenda" help="What was discussed or planned.">
        <Textarea
          value={draft.agenda ?? ""}
          onChange={(event) => setDraft({ ...draft, agenda: event.target.value || null })}
        />
      </Field>
      <Field label="Meeting link" help="Google Meet or Zoom link, if available.">
        <Input
          type="url"
          placeholder="https://meet.google.com/..."
          value={draft.meetingLink ?? ""}
          onChange={(event) => setDraft({ ...draft, meetingLink: event.target.value || null })}
        />
      </Field>
      <Field label="Notes" help="Extra context or raw details worth keeping.">
        <Textarea
          value={draft.notes ?? ""}
          onChange={(event) => setDraft({ ...draft, notes: event.target.value || null })}
        />
      </Field>
      <Field label="Outcome" help="What came out of this interaction.">
        <Textarea
          value={draft.outcome ?? ""}
          onChange={(event) => setDraft({ ...draft, outcome: event.target.value || null })}
        />
      </Field>
      <Field label="Follow-up" help="What should happen next.">
        <Textarea
          value={draft.followUp ?? ""}
          onChange={(event) => setDraft({ ...draft, followUp: event.target.value || null })}
        />
      </Field>
    </FormGrid>
  );
}

function Field({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  return (
    <FormField label={label} hint={help}>
      {children}
    </FormField>
  );
}

function toDatetimeLocalValue(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const pad = (input: number) => String(input).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

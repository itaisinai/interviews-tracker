import { DateTimeFieldLayout, FormField, Input } from "@interviews-tracker/design-system";

import type { GmailInteractionDraft } from "../../lib/types";

import { toDateValue, toTimeValue } from "./gmail-interaction-panel-helpers";

type DateFields = Pick<GmailInteractionDraft, "date" | "endDate">;

export function GmailDateTimeFields({
  date,
  endDate,
  onChange,
}: DateFields & { onChange: (fields: Partial<DateFields>) => void }) {
  function onDate(value: string) {
    if (!value) return;
    const [year, month, day] = value.split("-").map(Number);
    const start = new Date(date);
    start.setFullYear(year, month - 1, day);
    const updates: Partial<DateFields> = { date: start.toISOString() };

    if (endDate) {
      const end = new Date(endDate);
      end.setFullYear(year, month - 1, day);
      updates.endDate = end.toISOString();
    }

    onChange(updates);
  }

  function toUpdatedTime(value: string) {
    const [hours, minutes] = value.split(":").map(Number);
    const result = new Date(date);
    result.setHours(hours, minutes);
    return result.toISOString();
  }

  return (
    <DateTimeFieldLayout
      date={
        <FormField label="Date">
          <Input type="date" value={toDateValue(date)} onChange={(event) => onDate(event.target.value)} />
        </FormField>
      }
      start={
        <FormField label="Start time">
          <Input
            type="time"
            value={toTimeValue(date)}
            onChange={(event) => {
              if (event.target.value) onChange({ date: toUpdatedTime(event.target.value) });
            }}
          />
        </FormField>
      }
      end={
        <FormField label="End time">
          <Input
            type="time"
            value={endDate ? toTimeValue(endDate) : ""}
            onChange={(event) => onChange({ endDate: event.target.value ? toUpdatedTime(event.target.value) : null })}
          />
        </FormField>
      }
    />
  );
}

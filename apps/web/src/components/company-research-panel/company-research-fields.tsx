import type { ReactNode } from "react";

import {
  Button,
  FormField,
  IconLink,
  Inline,
  Input,
  MaterialIcon,
  Stack,
  Text,
  Textarea,
} from "@interviews-tracker/design-system";

import { Badge } from "../badge";

export type DiffStatus = "NEW" | "UPDATED" | null;

export function diffStatus(existing: string | null | undefined, next: string | null | undefined): DiffStatus {
  const current = normalizeComparable(existing);
  const incoming = normalizeComparable(next);

  if (!incoming) {
    return null;
  }

  if (!current) {
    return "NEW";
  }

  return current === incoming ? null : "UPDATED";
}

export function splitListInput(value: string) {
  return value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function normalizeComparable(value: string | null | undefined) {
  return value?.trim().replace(/\s+/g, " ").toLowerCase() ?? "";
}

export function EditableDetail({
  label,
  value,
  status,
  editing,
  multiline = false,
  onEdit,
  onDone,
  onChange,
}: {
  label: string;
  value: string | null;
  status?: DiffStatus;
  editing: boolean;
  multiline?: boolean;
  onEdit: () => void;
  onDone: () => void;
  onChange: (value: string | null) => void;
}) {
  const isUrl = typeof value === "string" && /^https?:\/\//i.test(value);

  return (
    <div>
      <Inline>
        <Text size="label" tone="muted">
          {label}
        </Text>
        {status ? <Badge value={status} tone={status === "NEW" ? "green" : "violet"} /> : null}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Edit ${label}`}
          title={`Edit ${label}`}
          onClick={onEdit}
        >
          <MaterialIcon name="edit" size={16} />
        </Button>
      </Inline>
      {editing ? (
        <Stack before="compact" spacing="compact">
          {multiline ? (
            <Textarea value={value ?? ""} onChange={(event) => onChange(event.target.value || null)} />
          ) : (
            <Input value={value ?? ""} onChange={(event) => onChange(event.target.value || null)} />
          )}
          <Button variant="secondary" onClick={onDone}>
            <MaterialIcon name="check" />
            Save
          </Button>
        </Stack>
      ) : isUrl && value ? (
        <Stack before="tight" spacing="tight">
          <IconLink href={value}>{value}</IconLink>
        </Stack>
      ) : (
        <Text tone="muted" preserveWhitespace before="tight">
          {value || "-"}
        </Text>
      )}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <FormField label={label}>{children}</FormField>;
}

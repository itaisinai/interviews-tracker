import { type FormEvent, useRef, useState } from "react";

import { Button } from "../button/index.js";
import { IconButton } from "../icon-button/index.js";
import { Input } from "../input/index.js";
import { MaterialIcon } from "../material-icon/index.js";

type EditableTextProps = {
  label: string;
  value: string;
  saving?: boolean;
  allowEmpty?: boolean;
  onSave: (value: string) => void;
};

export function EditableText({ label, value, saving, allowEmpty = false, onSave }: EditableTextProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function close() {
    setDraft(null);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = draft?.trim();
    if (next !== undefined && (allowEmpty || next) && next !== value) onSave(next);
    close();
  }

  if (draft === null) {
    return (
      <Button
        ref={trigger}
        variant="heading"
        size="content"
        aria-label={`Edit ${label.toLowerCase()}`}
        disabled={saving}
        onClick={() => setDraft(value)}
      >
        <bdi className="min-w-0 break-words text-start [overflow-wrap:anywhere]">{value || "Not set"}</bdi>
        <MaterialIcon name="edit" className="text-[16px] text-on-surface-variant" />
      </Button>
    );
  }

  return (
    <form
      className="flex min-w-0 flex-wrap items-center gap-1 text-body-md"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <div className="min-w-[8rem] flex-1">
        <Input
          autoFocus
          aria-label={label}
          disabled={saving}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </div>
      <Button
        type="submit"
        size="icon"
        leadingIcon="check"
        aria-label={`Save ${label.toLowerCase()}`}
        disabled={saving || (!allowEmpty && !draft.trim())}
      />
      <IconButton
        variant="ghost"
        icon="close"
        label={`Cancel ${label.toLowerCase()} edit`}
        disabled={saving}
        onClick={close}
      />
    </form>
  );
}

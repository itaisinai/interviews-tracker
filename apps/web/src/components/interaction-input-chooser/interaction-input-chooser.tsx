import { FilePenLine, Mail } from "lucide-react";

import { Button, FormGrid, Icon, Inline, RecordIcon, Text } from "@interviews-tracker/design-system";

export type InteractionInputMode = "chooser" | "gmail" | "text" | null;

type InteractionInputChooserProps = {
  onSelectMode: (mode: InteractionInputMode) => void;
};

export function InteractionInputChooser({ onSelectMode }: InteractionInputChooserProps) {
  return (
    <FormGrid collapseAt="medium">
      <Button type="button" variant="choice" size="content" onClick={() => onSelectMode("gmail")}>
        <Inline spacing="normal">
          <RecordIcon tone="brand">
            <Icon glyph={Mail} size={16} />
          </RecordIcon>
          <div>
            <Text weight="strong">Import from Gmail</Text>
            <Text tone="muted">Search related emails, parse one, and review before saving.</Text>
          </div>
        </Inline>
      </Button>
      <Button type="button" variant="choice" size="content" onClick={() => onSelectMode("text")}>
        <Inline spacing="normal">
          <RecordIcon tone="brand">
            <Icon glyph={FilePenLine} size={16} />
          </RecordIcon>
          <div>
            <Text weight="strong">Paste free text</Text>
            <Text tone="muted">Parse recruiter messages, notes, or calendar text into a draft.</Text>
          </div>
        </Inline>
      </Button>
    </FormGrid>
  );
}

import { useState } from "react";

import { Button, FormGrid, MaterialIcon, Modal, RecordIcon, Stack, Text } from "@interviews-tracker/design-system";

import type { InteractionDraft } from "../../lib/types";

import { GmailImportFlow } from "./gmail-import-flow";
import { ManualInteractionForm } from "./manual-interaction-form";
import { TextParseFlow } from "./text-parse-flow";

export type AddInteractionModalProps = {
  isOpen: boolean;
  onClose: () => void;
  opportunitySlug: string;
  companyName: string;
  roleTitle: string;
  onSaved: () => void;
};

type InputMode = "chooser" | "manual" | "gmail" | "text-parse" | "text-review";

export function AddInteractionModal({
  isOpen,
  onClose,
  opportunitySlug,
  companyName,
  roleTitle,
  onSaved,
}: AddInteractionModalProps) {
  const [mode, setMode] = useState<InputMode>("chooser");
  const [parsedDraft, setParsedDraft] = useState<InteractionDraft | null>(null);

  const handleClose = () => {
    setMode("chooser");
    setParsedDraft(null);
    onClose();
  };

  const handleSaved = () => {
    onSaved();
    handleClose();
  };

  const handleTextParsed = (draft: InteractionDraft) => {
    setParsedDraft(draft);
    setMode("text-review");
  };

  const modalAction =
    mode === "chooser"
      ? "Add Interaction"
      : mode === "gmail"
        ? "Import from Gmail"
        : mode === "text-parse"
          ? "Parse from Text"
          : mode === "text-review"
            ? "Review Parsed Interaction"
            : "Add Interaction Manually";

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={`${modalAction} — ${companyName}`} size="lg">
      <>
        {mode === "chooser" && (
          <Stack spacing="comfortable">
            <Text size="detail" tone="muted">
              Choose how you'd like to add an interaction for{" "}
              <Text as="span" weight="medium">
                {companyName}
              </Text>
            </Text>
            <FormGrid collapseAt="compact" columns={3}>
              <Button type="button" onClick={() => setMode("gmail")} variant="choice" size="content">
                <RecordIcon tone="brand" size="large">
                  <MaterialIcon name="mail" size={24} />
                </RecordIcon>
                <div>
                  <Text as="h3" weight="strong">
                    Import from Gmail
                  </Text>
                  <Text size="detail" tone="muted" before="tight">
                    Search your emails and auto-extract details
                  </Text>
                </div>
              </Button>

              <Button type="button" onClick={() => setMode("text-parse")} variant="choice" size="content">
                <RecordIcon tone="info" size="large">
                  <MaterialIcon name="auto_awesome" size={24} />
                </RecordIcon>
                <div>
                  <Text as="h3" weight="strong">
                    Parse from Text
                  </Text>
                  <Text size="detail" tone="muted" before="tight">
                    Paste a message and extract details
                  </Text>
                </div>
              </Button>

              <Button type="button" onClick={() => setMode("manual")} variant="choice" size="content">
                <RecordIcon tone="muted" size="large">
                  <MaterialIcon name="edit" size={24} />
                </RecordIcon>
                <div>
                  <Text as="h3" weight="strong">
                    Add Manually
                  </Text>
                  <Text size="detail" tone="muted" before="tight">
                    Enter interaction details yourself
                  </Text>
                </div>
              </Button>
            </FormGrid>
          </Stack>
        )}

        {mode === "gmail" && (
          <GmailImportFlow
            opportunitySlug={opportunitySlug}
            companyName={companyName}
            roleTitle={roleTitle}
            onSaved={handleSaved}
            onBack={() => setMode("chooser")}
          />
        )}

        {mode === "text-parse" && (
          <TextParseFlow
            opportunitySlug={opportunitySlug}
            companyName={companyName}
            roleTitle={roleTitle}
            onParsed={handleTextParsed}
            onBack={() => setMode("chooser")}
          />
        )}

        {mode === "text-review" && parsedDraft && (
          <ManualInteractionForm
            opportunitySlug={opportunitySlug}
            companyName={companyName}
            roleTitle={roleTitle}
            initialDraft={parsedDraft}
            onSaved={handleSaved}
            onCancel={() => setMode("chooser")}
          />
        )}

        {mode === "manual" && (
          <ManualInteractionForm
            opportunitySlug={opportunitySlug}
            companyName={companyName}
            roleTitle={roleTitle}
            onSaved={handleSaved}
            onCancel={() => setMode("chooser")}
          />
        )}
      </>
    </Modal>
  );
}

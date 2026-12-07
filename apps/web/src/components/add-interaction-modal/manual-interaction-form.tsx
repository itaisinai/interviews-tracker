import { useState } from "react";

import { useMutation } from "@tanstack/react-query";

import { AlertMessage, Button, Inline, PanelActions, Stack, Surface, Text } from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import type { InteractionDraft } from "../../lib/types";
import { InteractionDraftFields } from "../interactions-drawer/interaction-draft-fields";

export type ManualInteractionFormProps = {
  opportunitySlug: string;
  companyName: string;
  roleTitle: string;
  initialDraft?: InteractionDraft;
  onSaved: () => void;
  onCancel: () => void;
};

export function ManualInteractionForm({
  opportunitySlug,
  companyName,
  roleTitle,
  initialDraft,
  onSaved,
  onCancel,
}: ManualInteractionFormProps) {
  const [draft, setDraft] = useState<InteractionDraft>(
    initialDraft ?? {
      date: new Date().toISOString(),
      endDate: null,
      type: "Interview",
      stage: null,
      status: "SCHEDULED",
      personName: null,
      personRole: null,
      agenda: null,
      meetingLink: null,
      gmailMessageId: null,
      notes: null,
      outcome: null,
      followUp: null,
    }
  );

  const createInteraction = useMutation({
    mutationFn: () => api.createInteraction(opportunitySlug, draft),
    onSuccess: onSaved,
  });

  return (
    <Stack spacing="roomy">
      {initialDraft && (
        <AlertMessage>
          We've extracted these details from your message. Review and edit as needed before saving.
        </AlertMessage>
      )}

      <Surface tone="muted">
        <Text as="div" size="label" tone="muted" weight="medium" after="compact">
          Adding to
        </Text>
        <Text as="div" weight="medium">
          {companyName}
        </Text>
        <Text as="div" size="detail" tone="muted">
          {roleTitle}
        </Text>
      </Surface>

      <InteractionDraftFields draft={draft} setDraft={setDraft as any} />

      <PanelActions>
        <Button
          loading={createInteraction.isPending}
          loadingLabel="Saving..."
          onClick={() => createInteraction.mutate()}
          variant="primary"
        >
          Save Interaction
        </Button>
        <Button onClick={onCancel} variant="secondary">
          Cancel
        </Button>
      </PanelActions>
    </Stack>
  );
}

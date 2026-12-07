import { useState } from "react";

import { useMutation } from "@tanstack/react-query";

import {
  AlertMessage,
  Button,
  FormField,
  Inline,
  MaterialIcon,
  PanelActions,
  Stack,
  Surface,
  Text,
  Textarea,
} from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import type { InteractionDraft } from "../../lib/types";

type TextParseFlowProps = {
  opportunitySlug: string;
  companyName: string;
  roleTitle: string;
  onParsed: (draft: InteractionDraft) => void;
  onBack: () => void;
};

export function TextParseFlow({ opportunitySlug, companyName, roleTitle, onParsed, onBack }: TextParseFlowProps) {
  const [text, setText] = useState("");

  const parseMutation = useMutation({
    mutationFn: async (text: string) => {
      const result = await api.parseOpportunityInteractionText(opportunitySlug, { text });
      return result.interaction;
    },
    onSuccess: (draft) => {
      onParsed(draft);
    },
    onError: (error) => {
      console.error("Failed to parse text:", error);
      alert("Failed to parse text. Please try again or add manually.");
    },
  });

  const handleParse = () => {
    if (text.trim().length < 20) {
      alert("Please enter at least 20 characters to parse.");
      return;
    }
    parseMutation.mutate(text);
  };

  const canParse = text.trim().length >= 20;

  return (
    <Stack spacing="roomy">
      {/* Back button */}
      <Button type="button" onClick={onBack} variant="ghost">
        <MaterialIcon name="arrow_back" size={18} />
        Back
      </Button>

      {/* Instructions */}
      <AlertMessage title="Paste a message about an interview or interaction">
        Copy and paste an email, calendar invite, WhatsApp message, or any text containing interview details. We'll
        extract the date, time, stage, and other information automatically.
      </AlertMessage>
      <FormField label="Message Text">
        <Textarea
          id="interaction-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Example:

Hi, we'd like to schedule a technical interview for the Senior Engineer position at ${companyName}.

Are you available Tuesday, June 25th at 2:00 PM?

The interview will be with our CTO and will last about 1 hour. We'll send you a Zoom link.

Looking forward to speaking with you!`}
          rows={12}
          monospace
        />
        <Text size="caption" tone="muted" before="compact">
          {text.length} characters {canParse ? "✓" : "(minimum 20 required)"}
        </Text>
      </FormField>

      {/* Actions */}
      <PanelActions>
        <Button type="button" onClick={onBack} variant="ghost">
          Cancel
        </Button>
        <Button
          onClick={handleParse}
          loading={parseMutation.isPending}
          loadingLabel="Parsing..."
          disabled={!canParse}
          variant="primary"
        >
          <MaterialIcon name="auto_awesome" size={18} />
          Parse with AI
        </Button>
      </PanelActions>
    </Stack>
  );
}

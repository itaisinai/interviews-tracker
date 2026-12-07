import { type ReactNode, useMemo, useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  AlertMessage,
  Button,
  FormField,
  IconLink,
  Inline,
  MaterialIcon,
  ProcessStateCard,
  Stack,
  Surface,
  Text,
  Textarea,
} from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import { getErrorMessage } from "../../lib/error";
import type { Interaction, InteractionDraft } from "../../lib/types";

import { InteractionDraftFields } from "./interaction-draft-fields";

type InteractionTextParserPanelProps = {
  opportunitySlug: string;
  companyName: string;
  roleTitle: string;
  onSaved?: (interaction?: Interaction) => void;
};

export function InteractionTextParserPanel({
  opportunitySlug,
  companyName,
  roleTitle,
  onSaved,
}: InteractionTextParserPanelProps) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<InteractionDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [runState, setRunState] = useState<"idle" | "parsing" | "ready" | "failed">("idle");
  const [progress, setProgress] = useState(0);
  const [runMessage, setRunMessage] = useState("Paste any recruiter message, interview note, or calendar text.");

  const isParsing = runState === "parsing";
  const actionLabel = draft ? "Parse again" : "Parse text";
  const meta = useMemo(() => {
    if (runState === "failed") {
      return { title: "Parsing failed", tone: "danger" as const };
    }
    if (runState === "ready") {
      return { title: "Ready for review", tone: "success" as const };
    }
    if (runState === "parsing") {
      return { title: "Parsing text", tone: "busy" as const };
    }
    return { title: "Ready", tone: "neutral" as const };
  }, [runState]);

  const saveInteraction = useMutation({
    mutationFn: async () => {
      if (!draft) {
        throw new Error("No parsed interaction is ready to save.");
      }
      return api.createInteraction(opportunitySlug, draft);
    },
    onSuccess: (savedInteraction) => {
      void queryClient.invalidateQueries({
        queryKey: ["opportunity", opportunitySlug],
      });
      void queryClient.invalidateQueries({ queryKey: ["opportunities"] });
      void queryClient.invalidateQueries({ queryKey: ["interactions"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setSaveMessage("Interaction created.");
      onSaved?.(savedInteraction);
    },
    onError: (caughtError) => {
      setSaveError(getErrorMessage(caughtError));
    },
  });

  async function parseText() {
    setError(null);
    setSaveError(null);
    setSaveMessage(null);
    setRunState("parsing");
    setProgress(12);
    setRunMessage("Sending pasted text to the AI parser.");

    try {
      const response = await api.parseOpportunityInteractionText(opportunitySlug, { text });
      setDraft(response.interaction);
      setRunState("ready");
      setProgress(100);
      setRunMessage("Review the parsed interaction before saving.");
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
      setRunState("failed");
      setProgress(100);
      setRunMessage("Parsing failed.");
    }
  }

  const resetToDraft = () => {
    setText("");
    setDraft(null);
    setRunState("idle");
    setError(null);
    setSaveError(null);
    setSaveMessage(null);
    setRunMessage("Paste any recruiter message, interview note, or calendar text.");
    setProgress(0);
  };

  return (
    <Surface as="section" tone="muted" padding="roomy">
      <Inline alignment="start" justify="between" spacing="normal">
        <Stack spacing="tight">
          <Text size="label" tone="muted">
            Free text parser
          </Text>
          <Text as="h4" size="title" weight="strong">
            Paste message or notes
          </Text>
          <Text tone="muted" before="tight">
            {companyName} · {roleTitle}
          </Text>
        </Stack>
        <Button variant="secondary" onClick={resetToDraft}>
          <MaterialIcon name="refresh" />
          Reset
        </Button>
      </Inline>

      <Field label="Text to parse">
        <Textarea
          long
          placeholder="Paste recruiter messages, interview notes, calendar text, email snippets, or WhatsApp messages here..."
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>

      <Inline before="comfortable" wrap spacing="normal">
        <Button
          variant="primary"
          loading={isParsing}
          loadingLabel="Parsing..."
          leadingIcon="auto_awesome"
          onClick={() => void parseText()}
          disabled={text.trim().length < 20}
        >
          {actionLabel}
        </Button>
        {draft ? (
          <Button
            variant="secondary"
            loading={saveInteraction.isPending}
            loadingLabel="Saving..."
            leadingIcon="save"
            onClick={() => void saveInteraction.mutate()}
          >
            Save interaction
          </Button>
        ) : null}
      </Inline>

      <Stack before="comfortable" spacing="tight">
        <ProcessStateCard
          title="Text parsing"
          message={meta.title}
          description={runMessage}
          tone={meta.tone}
          progress={progress}
        />
      </Stack>

      {error && runState === "failed" ? (
        <AlertMessage before="comfortable" tone="error">
          <Text weight="strong">Parsing failed</Text>
          <Text before="tight">{error}</Text>
        </AlertMessage>
      ) : null}

      {saveError ? (
        <AlertMessage before="comfortable" tone="error">
          <Text weight="strong">Save failed</Text>
          <Text before="tight">{saveError}</Text>
        </AlertMessage>
      ) : null}

      {saveMessage ? (
        <AlertMessage before="comfortable" tone="success">
          {saveMessage}
        </AlertMessage>
      ) : null}

      {draft ? (
        <Surface padding="roomy" before="roomy">
          <Text size="label" tone="muted">
            Review interaction
          </Text>
          {draft.meetingLink ? (
            <Surface tone="muted" before="compact">
              <Text as="span" tone="muted" weight="strong">
                Meeting link:{" "}
              </Text>
              <IconLink href={draft.meetingLink} target="_blank" rel="noreferrer noopener">
                {draft.meetingLink}
              </IconLink>
            </Surface>
          ) : null}
          <InteractionDraftFields draft={draft} setDraft={setDraft} />
        </Surface>
      ) : null}
    </Surface>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack before="comfortable">
      <FormField label={label}>{children}</FormField>
    </Stack>
  );
}

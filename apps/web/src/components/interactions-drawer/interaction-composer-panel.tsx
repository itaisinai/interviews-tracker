import { ArrowLeft, Plus, X } from "lucide-react";

import { Button, Icon, Inline, Stack, Surface, Text } from "@interviews-tracker/design-system";

import type { Interaction } from "../../lib/types";
import { GmailInteractionPanel } from "../gmail-interaction-panel";
import { InteractionInputChooser } from "../interaction-input-chooser";

import { InteractionTextParserPanel } from "./interaction-text-parser-panel";

type ComposerMode = "chooser" | "gmail" | "gmail-attach" | "text" | null;

type InteractionComposerPanelProps = {
  opportunitySlug: string;
  companyName: string;
  roleTitle: string;
  attachToInteractionSlug: string | null;
  composer: ComposerMode;
  onComposerChange: (mode: ComposerMode) => void;
  onSaved: (savedInteraction?: Interaction | null) => void;
};

export function InteractionComposerPanel({
  opportunitySlug,
  companyName,
  roleTitle,
  attachToInteractionSlug,
  composer,
  onComposerChange,
  onSaved,
}: InteractionComposerPanelProps) {
  return (
    <Surface as="section" padding="roomy">
      <Inline wrap justify="between" spacing="normal">
        <div>
          <Text size="label" tone="muted">
            Selected interaction
          </Text>
          <Text as="h4" size="title" weight="strong">
            {composer === "gmail" || composer === "gmail-attach"
              ? "Gmail import"
              : composer === "text"
                ? "Text parser"
                : "Interaction"}
          </Text>
        </div>
        {composer === null ? (
          <Button variant="secondary" onClick={() => onComposerChange("chooser")}>
            <Icon glyph={Plus} size={16} />
            Add interaction
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => onComposerChange(null)}>
            <Icon glyph={X} size={16} />
            Hide add flow
          </Button>
        )}
      </Inline>

      {composer === "chooser" ? (
        <Stack before="comfortable" spacing="tight">
          <InteractionInputChooser
            onSelectMode={(mode) => {
              if (mode === "gmail" || mode === "text") {
                onComposerChange(mode);
              }
            }}
          />
        </Stack>
      ) : null}

      {composer === "gmail" || composer === "gmail-attach" ? (
        <Stack before="comfortable" spacing="tight">
          <Inline after="normal" justify="between" spacing="normal">
            <Text tone="muted">
              {composer === "gmail-attach"
                ? "Search Gmail and attach the selected email to this interaction."
                : "Use the Gmail flow for the selected opportunity."}
            </Text>
            <Button variant="secondary" onClick={() => onComposerChange("chooser")}>
              <Icon glyph={ArrowLeft} size={16} />
              Back
            </Button>
          </Inline>
          <GmailInteractionPanel
            opportunitySlug={opportunitySlug}
            companyName={companyName}
            roleTitle={roleTitle}
            attachToInteractionSlug={attachToInteractionSlug}
            onSaved={(savedInteraction) => {
              onSaved(savedInteraction ?? null);
              onComposerChange(null);
            }}
          />
        </Stack>
      ) : null}

      {composer === "text" ? (
        <Stack before="comfortable" spacing="tight">
          <Inline after="normal" justify="between" spacing="normal">
            <Text tone="muted">Paste raw text and let the AI turn it into an interaction draft.</Text>
            <Button variant="secondary" onClick={() => onComposerChange("chooser")}>
              <Icon glyph={ArrowLeft} size={16} />
              Back
            </Button>
          </Inline>
          <InteractionTextParserPanel
            opportunitySlug={opportunitySlug}
            companyName={companyName}
            roleTitle={roleTitle}
            onSaved={(savedInteraction) => {
              onSaved(savedInteraction ?? null);
              onComposerChange(null);
            }}
          />
        </Stack>
      ) : null}
    </Surface>
  );
}

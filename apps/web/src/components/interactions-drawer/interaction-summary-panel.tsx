import { type Dispatch, type SetStateAction, useState } from "react";

import { useQuery } from "@tanstack/react-query";
import { Save } from "lucide-react";

import { Button, FormGrid, Icon, Inline, MaterialIcon, Stack, Surface, Text } from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import type { Interaction, InteractionDraft, Person } from "../../lib/types";

import { AddFeedbackModal } from "./add-feedback-modal";
import { AttachedEmailsCard } from "./attached-emails-card";
import { GmailEmailStatesSection } from "./gmail-email-states-section";
import { InteractionDraftFields } from "./interaction-draft-fields";
import { InteractionSummaryCompact } from "./interaction-summary-compact";
import { NotesCard } from "./notes-card";
import { ParticipantsCard } from "./participants-card";
import { QuickInfoCard } from "./quick-info-card";

type InteractionSummaryPanelProps = {
  interaction: Interaction;
  headerBadge: {
    label: string;
    tone: "blue" | "green" | "red" | "muted" | "warning";
  } | null;
  isEditing: boolean;
  draft: InteractionDraft | null;
  onToggleEditing: (aiSuggestion?: any) => void;
  onCancelEditing: () => void;
  onDraftChange: Dispatch<SetStateAction<InteractionDraft | null>>;
  onSave: () => void;
  isSaving: boolean;
  onDelete: () => void;
  isDeleting: boolean;
  opportunitySlug?: string;
  opportunityCompanyName?: string;
};

export function InteractionSummaryPanel({
  interaction,
  headerBadge,
  isEditing,
  draft,
  onToggleEditing,
  onCancelEditing,
  onDraftChange,
  onSave,
  isSaving,
  onDelete,
  isDeleting,
  opportunitySlug: opportunitySlugProp,
  opportunityCompanyName,
}: InteractionSummaryPanelProps) {
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);

  // Split multiple names
  const personNames = interaction.personName
    ? interaction.personName
        .split(/\s+and\s+|,\s*/)
        .map((name) => name.trim())
        .filter(Boolean)
    : [];

  // Get opportunity slug - prefer prop, then nested object's slug, then FK ID for backward compatibility
  const opportunitySlug = opportunitySlugProp ?? interaction.jobOpportunity?.slug ?? interaction.jobOpportunityId;

  // Fetch contacts for this opportunity
  const { data: contacts = [] } = useQuery({
    queryKey: ["opportunity-contacts", opportunitySlug],
    queryFn: () => api.getOpportunityContacts(opportunitySlug!),
    enabled: !!opportunitySlug && !!interaction.personName,
  });

  const personRecords = personNames.map((name) => {
    // If name looks like an email, match by email
    const isEmail = name.includes("@");
    if (isEmail) {
      return (contacts as Person[]).find((c) => c.email === name);
    }

    // Otherwise, try multiple name matching strategies:
    // 1. Exact match
    const exactMatch = (contacts as Person[]).find((c) => c.name === name);
    if (exactMatch) return exactMatch;

    // 2. Case-insensitive match
    const caseInsensitiveMatch = (contacts as Person[]).find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (caseInsensitiveMatch) return caseInsensitiveMatch;

    // 3. First name match (e.g., "Rotem Zikorel" matches "Rotem")
    const firstNameMatch = (contacts as Person[]).find((c) => {
      const contactFirstName = c.name.split(" ")[0].toLowerCase();
      const nameFirstName = name.split(" ")[0].toLowerCase();
      return contactFirstName === nameFirstName;
    });
    if (firstNameMatch) return firstNameMatch;

    // 4. Full name contains contact name (e.g., "Rotem Zikorel" contains "Rotem")
    const containsMatch = (contacts as Person[]).find((c) => {
      const nameLower = name.toLowerCase();
      const contactNameLower = c.name.toLowerCase();
      return nameLower.includes(contactNameLower) || contactNameLower.includes(nameLower);
    });

    return containsMatch;
  });

  const handleAddFeedback = async (content: string, source?: string) => {
    console.log("[FEEDBACK] Submitting feedback", {
      interactionSlug: interaction.slug,
      contentLength: content.length,
      source,
    });

    // Call API to add feedback and get AI suggestion
    const result = await api.addFeedbackToInteraction(interaction.slug, content, source);

    console.log("[FEEDBACK] Got AI suggestion from API", {
      hasAiSuggestion: !!(result as any).aiSuggestion,
      aiNotes: (result as any).aiSuggestion?.notes?.slice(0, 100),
    });

    // Pass AI suggestion to edit form (same flow as reparse). This action is
    // disabled while editing so it cannot overwrite an in-progress draft.
    onToggleEditing((result as any).aiSuggestion);
  };

  return (
    <Stack spacing="comfortable">
      {/* Compact Summary */}
      <InteractionSummaryCompact
        interaction={interaction}
        statusBadge={headerBadge}
        onEdit={() => onToggleEditing()}
        onCancelEditing={onCancelEditing}
        onDelete={() => {
          if (window.confirm("Delete this interaction?")) {
            onDelete();
          }
        }}
        onAddFeedback={() => {
          if (!isEditing) {
            setShowFeedbackModal(true);
          }
        }}
        isAddFeedbackDisabled={isEditing}
        isEditing={isEditing}
      />

      {/* Edit Form */}
      {isEditing && draft ? (
        <Surface tone="muted" padding="roomy">
          <InteractionDraftFields draft={draft} setDraft={onDraftChange} />
          <Inline alignment="start" spacing="normal">
            <Button
              loading={isSaving}
              loadingLabel="Saving..."
              onClick={onSave}
              variant="primary"
              size="icon"
              title="Save changes"
            >
              <Icon glyph={Save} size={20} />
            </Button>
            <Button type="button" onClick={onCancelEditing} variant="secondary" size="icon" title="Cancel">
              <MaterialIcon name="close" size={20} />
            </Button>
          </Inline>
        </Surface>
      ) : null}

      {/* Two-column: Participants + Attached Emails */}
      <FormGrid>
        <ParticipantsCard
          personNames={personNames}
          personRecords={personRecords}
          opportunitySlug={opportunitySlug}
          opportunityCompanyName={opportunityCompanyName}
          columns={1}
        />
        <AttachedEmailsCard
          interactionSlug={interaction.slug}
          opportunitySlug={opportunitySlug!}
          onEmailsAttached={onToggleEditing}
        />
      </FormGrid>

      {/* Quick Info */}
      <QuickInfoCard interaction={interaction} />

      {!isEditing && interaction.agenda?.trim() ? (
        <Surface>
          <Text as="h3" size="detail" weight="strong" after="normal">
            Agenda
          </Text>
          <Text size="detail" preserveWhitespace>
            {interaction.agenda}
          </Text>
        </Surface>
      ) : null}

      {/* Notes */}
      <NotesCard notes={interaction.notes ?? null} />

      {/* Outcome */}
      {!isEditing && interaction.outcome && (
        <Surface>
          <Text as="h3" size="detail" weight="strong" after="compact">
            Outcome
          </Text>
          <Text size="detail" preserveWhitespace>
            {interaction.outcome}
          </Text>
        </Surface>
      )}

      {/* Follow-up */}
      {!isEditing && interaction.followUp && (
        <Surface>
          <Text as="h3" size="detail" weight="strong" after="compact">
            Follow-up
          </Text>
          <Text size="detail" preserveWhitespace>
            {interaction.followUp}
          </Text>
        </Surface>
      )}

      {/* Add Feedback Modal */}
      <AddFeedbackModal
        isOpen={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        onSubmit={handleAddFeedback}
      />

      {/* Gmail Email States */}
      {opportunitySlug && <GmailEmailStatesSection opportunitySlug={opportunitySlug} />}
    </Stack>
  );
}

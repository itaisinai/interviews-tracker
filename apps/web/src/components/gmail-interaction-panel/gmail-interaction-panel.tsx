import { useState } from "react";

import { AlertMessage, ProcessStateCard, Stack } from "@interviews-tracker/design-system";

import type { GmailInteractionDraft, Interaction } from "../../lib/types";

import { GmailAiSearch } from "./gmail-ai-search";
import { GmailChangesReview } from "./gmail-changes-review";
import { GmailConnectionPrompt } from "./gmail-connection-prompt";
import { GmailCreateReview } from "./gmail-create-review";
import { GmailReviewPanel } from "./gmail-review-panel";
import { GmailSuccessState } from "./gmail-success-state";
import { GmailWorkspace } from "./gmail-workspace";
import { useGmailInteractionPanel } from "./use-gmail-interaction-panel";

type GmailInteractionPanelProps = {
  opportunitySlug: string;
  companyName: string;
  roleTitle: string;
  onSaved?: (interaction?: Interaction) => void;
  attachToInteractionSlug?: string | null;
};

export function GmailInteractionPanel(props: GmailInteractionPanelProps) {
  const [showManualEdit, setShowManualEdit] = useState(false);
  const [success, setSuccess] = useState<{ interaction?: Interaction; attached: boolean } | null>(null);
  const panel = useGmailInteractionPanel({
    ...props,
    onSaved: (interaction) => setSuccess({ interaction, attached: Boolean(props.attachToInteractionSlug) }),
  });

  function selectAnotherEmail() {
    setSuccess(null);
    setShowManualEdit(false);
    panel.onSelectAnotherEmail();
  }

  async function save(updatedDraft?: GmailInteractionDraft) {
    try {
      if (panel.isAttachMode) await panel.attachToExistingInteraction();
      else await panel.onSaveInteraction(updatedDraft);
    } catch {
      // The mutation reports the error on the active review, so the draft stays open for retry.
    }
  }

  if (panel.statusLoading) {
    return <ProcessStateCard title="Gmail" message="Checking Gmail connection" tone="busy" />;
  }

  if (!panel.connected) {
    return (
      <GmailConnectionPrompt
        configured={panel.configured}
        flowState={panel.flowState}
        shouldReconnect={panel.shouldReconnect}
        error={panel.error}
        needsReconnect={panel.needsReconnect}
        onConnect={panel.connectGmail}
      />
    );
  }

  if (success) {
    return (
      <GmailSuccessState
        attached={success.attached}
        onViewInteraction={props.onSaved ? () => props.onSaved?.(success.interaction) : undefined}
        onImportAnother={selectAnotherEmail}
      />
    );
  }

  if (
    panel.flowState === "searching_emails" ||
    panel.flowState === "fetching_email" ||
    panel.flowState === "parsing_email"
  ) {
    const stage =
      panel.flowState === "searching_emails"
        ? "searching"
        : panel.flowState === "fetching_email"
          ? "matching"
          : "parsing";
    return <GmailAiSearch companyName={props.companyName} stage={stage} progress={panel.progress} />;
  }

  if (panel.isReviewingDraft && panel.draft && panel.selectedEmail) {
    const review = {
      draft: panel.draft,
      selectedEmail: panel.selectedEmail,
      analysis: panel.analysis,
      isAttaching: panel.isAttaching,
      saveInteractionPending: panel.saveInteractionPending,
    };

    if (showManualEdit) {
      return (
        <GmailReviewPanel
          {...review}
          isAttachMode={panel.isAttachMode}
          attachTargetInteraction={panel.attachTargetInteraction}
          attachTargetId={panel.attachTargetId}
          opportunityInteractions={panel.opportunityInteractions}
          changedInteractionFields={panel.changedInteractionFields}
          hasParsedInteractionChanges={panel.hasParsedInteractionChanges}
          changedFieldLabels={panel.changedFieldLabels}
          saveMessage={panel.saveMessage}
          saveError={panel.saveError}
          onDraftChange={panel.onDraftChange}
          onAttachTargetIdChange={panel.onAttachTargetIdChange}
          onSelectAnotherEmail={selectAnotherEmail}
          onSaveInteraction={() => save()}
          onAttachToExistingInteraction={() => save()}
        />
      );
    }

    return (
      <Stack>
        {panel.saveError ? (
          <AlertMessage tone="error" title="Save failed">
            {panel.saveError}
          </AlertMessage>
        ) : null}
        {panel.isAttachMode ? (
          <GmailChangesReview
            {...review}
            attachTargetInteraction={panel.attachTargetInteraction}
            changedInteractionFields={panel.changedInteractionFields}
            isAttachMode={panel.isAttachMode}
            hasParsedInteractionChanges={panel.hasParsedInteractionChanges}
            onAcceptChanges={() => void save()}
            onEditManually={() => setShowManualEdit(true)}
            onCancel={selectAnotherEmail}
          />
        ) : (
          <GmailCreateReview {...review} onAcceptChanges={(draft) => void save(draft)} onCancel={selectAnotherEmail} />
        )}
      </Stack>
    );
  }

  return (
    <GmailWorkspace
      {...panel}
      companyName={props.companyName}
      roleTitle={props.roleTitle}
      currentLabel={panel.currentMeta.label}
      currentTone={panel.currentMeta.tone}
      onConnect={panel.connectGmail}
      onSearch={() => void panel.searchEmails()}
      onRetry={() => void panel.retryLastAction()}
      onParseEmail={(email) => void panel.parseEmail(email)}
      onClearEmail={(email) => void panel.clearEmail(email)}
      onIgnoreEmail={(email) => void panel.ignoreEmail(email)}
      onRestoreEmail={(email) => void panel.restoreEmail(email)}
      onUnignoreEmail={(email) => void panel.unignoreEmail(email)}
      onUnpickEmail={(email) => void panel.unpickEmail(email)}
    />
  );
}

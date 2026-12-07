import { useEffect, useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  AlertMessage,
  Button,
  FormGrid,
  IconLink,
  Inline,
  MaterialIcon,
  PanelActions,
  ProcessStateCard,
  Stack,
  Surface,
  Text,
} from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import type { InteractionDraft } from "../../lib/types";
import { GmailEmailSelector } from "../shared/gmail-email-selector";

export type GmailImportFlowProps = {
  opportunitySlug: string;
  companyName: string;
  roleTitle: string;
  onSaved: () => void;
  onBack: () => void;
};

type FlowStep = "searching" | "select-candidate" | "review-changes" | "no-results" | "error";

export function GmailImportFlow({ opportunitySlug, companyName, roleTitle, onSaved, onBack }: GmailImportFlowProps) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<FlowStep>("searching");
  const [draft, setDraft] = useState<InteractionDraft | null>(null);
  const [allGmailMessageIds, setAllGmailMessageIds] = useState<string[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date());

  const {
    data: searchResults,
    isLoading: isSearching,
    isError: searchFailed,
    error: searchError,
    refetch: refetchSearch,
    isRefetching,
  } = useQuery({
    queryKey: ["gmail-search", opportunitySlug],
    queryFn: () => api.gmailSearch(opportunitySlug),
    enabled: step === "searching",
    retry: false,
  });

  const { data: messageStates } = useQuery({
    queryKey: ["gmail-message-states", opportunitySlug],
    queryFn: () => api.gmailMessageStates(opportunitySlug),
  });

  const _parseEmail = useMutation({
    mutationFn: (messageId: string) => api.gmailParseEmail(opportunitySlug, { messageId }),
    onSuccess: (result) => {
      setDraft(result.interaction);
      setStep("review-changes");
    },
  });

  const unpickEmail = useMutation({
    mutationFn: (messageId: string) => api.gmailUnpickEmail(opportunitySlug, messageId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["gmail-message-states", opportunitySlug],
      });
      queryClient.invalidateQueries({
        queryKey: ["gmail-search", opportunitySlug],
      });
    },
  });

  const restoreEmail = useMutation({
    mutationFn: (messageId: string) => api.gmailRestoreEmail(opportunitySlug, messageId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["gmail-message-states", opportunitySlug],
      });
      queryClient.invalidateQueries({
        queryKey: ["gmail-search", opportunitySlug],
      });
    },
  });

  const ignoreEmail = useMutation({
    mutationFn: (messageId: string) => api.gmailIgnoreEmail(opportunitySlug, messageId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["gmail-message-states", opportunitySlug],
      });
      queryClient.invalidateQueries({
        queryKey: ["gmail-search", opportunitySlug],
      });
    },
  });

  const unignoreEmail = useMutation({
    mutationFn: (messageId: string) => api.gmailUnignoreEmail(opportunitySlug, messageId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["gmail-message-states", opportunitySlug],
      });
      queryClient.invalidateQueries({
        queryKey: ["gmail-search", opportunitySlug],
      });
    },
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["gmail-message-states", opportunitySlug],
    });
    refetchSearch();
    setLastSyncTime(new Date());
  };

  const createInteraction = useMutation({
    mutationFn: async () => {
      if (!draft) throw new Error("No draft available");

      return api.createInteraction(opportunitySlug, { ...draft, gmailMessageIds: allGmailMessageIds });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["gmail-message-states", opportunitySlug] });
      void queryClient.invalidateQueries({ queryKey: ["gmail-search", opportunitySlug] });
      onSaved();
    },
  });

  useEffect(() => {
    if (searchFailed) {
      setStep("error");
    }
  }, [searchFailed]);

  useEffect(() => {
    if (!searchResults) return;

    if (searchResults.candidates.length === 0) {
      setStep("no-results");
      return;
    }

    // Always show selection UI, even for 1 email
    // This allows the user to review before importing
    if (searchResults.candidates.length > 0) {
      setStep("select-candidate");
    }
  }, [searchResults]);

  if (step === "error") {
    return (
      <Stack spacing="comfortable">
        <AlertMessage tone="error" title="Gmail search failed">
          {searchError instanceof Error
            ? searchError.message
            : "Unable to search Gmail. Check your connection and try again."}
        </AlertMessage>
        <Inline alignment="start" justify="center">
          <Button onClick={onBack} variant="secondary">
            <MaterialIcon name="arrow_back" />
            Back
          </Button>
          <Button
            onClick={() => {
              setStep("searching");
              void refetchSearch();
            }}
            variant="primary"
          >
            <MaterialIcon name="refresh" />
            Retry
          </Button>
        </Inline>
      </Stack>
    );
  }

  if (isSearching || step === "searching") {
    return (
      <ProcessStateCard
        title="Gmail"
        message="Searching Gmail..."
        description={`Looking for emails related to ${companyName}`}
        tone="busy"
      />
    );
  }

  const handleSubmitSelected = async (messageIds: string[]) => {
    if (messageIds.length === 0) return;

    setIsParsing(true);

    try {
      // Send all message IDs at once - backend will merge them into a single interaction
      const result = await api.gmailParseEmail(opportunitySlug, {
        messageIds,
      });

      // Set the single merged draft
      setDraft(result.interaction);
      // Store all message IDs to attach them after creation
      setAllGmailMessageIds(messageIds);
      setStep("review-changes");
    } catch (error) {
      console.error("Failed to parse emails:", error);
      alert("Failed to parse emails. Please try again.");
    } finally {
      setIsParsing(false);
    }
  };

  if (step === "select-candidate" && searchResults?.candidates) {
    // Transform messageStates to the format expected by GmailEmailSelector
    const transformedMessageStates = messageStates
      ? {
          pickedEmails: messageStates.pickedEmails.map((e) => ({
            id: e.id,
            subject: e.subject,
            date: e.date,
          })),
          removedEmails: messageStates.removedEmails.map((e) => ({
            id: e.id,
            subject: e.subject,
            date: e.date,
          })),
          ignoredEmails: messageStates.ignoredEmails.map((e) => ({
            id: e.id,
            subject: e.subject,
            date: e.date,
          })),
        }
      : undefined;

    return (
      <GmailEmailSelector
        candidates={searchResults.candidates}
        isLoading={false}
        emptyMessage="No emails found"
        emptySubMessage="Try searching for emails in Gmail"
        onSubmit={handleSubmitSelected}
        onCancel={onBack}
        submitLabel="Import Selected"
        submitIcon="download"
        isSubmitting={isParsing}
        allowMultiSelect={true}
        messageStates={transformedMessageStates}
        onUnpick={(messageId) => unpickEmail.mutate(messageId)}
        onRestore={(messageId) => restoreEmail.mutate(messageId)}
        onIgnore={(messageId) => ignoreEmail.mutate(messageId)}
        onUnignore={(messageId) => unignoreEmail.mutate(messageId)}
        isUnpickPending={unpickEmail.isPending}
        isRestorePending={restoreEmail.isPending}
        isIgnorePending={ignoreEmail.isPending}
        isUnignorePending={unignoreEmail.isPending}
        showDebugSection={false}
        onRefresh={handleRefresh}
        isRefreshing={isRefetching}
        lastSyncTime={lastSyncTime}
      />
    );
  }

  if (step === "review-changes" && draft) {
    const emailCount = allGmailMessageIds.length;
    const wasMultipleEmails = emailCount > 1;

    return (
      <Stack spacing="roomy">
        <AlertMessage
          tone="success"
          title={`Interaction extracted from ${wasMultipleEmails ? `${emailCount} emails` : "email"}`}
        >
          {wasMultipleEmails
            ? `Combined data from ${emailCount} related emails into one interaction.`
            : "Review the changes below and accept to create the interaction."}
        </AlertMessage>

        {/* Clean form-like view for new interactions */}
        <Stack spacing="comfortable">
          <FormGrid collapseAt="medium">
            <Surface tone="muted">
              <Text size="label" tone="muted" weight="medium" after="compact">
                {draft.type === "Email" ? "Email received" : "Date"}
              </Text>
              <Text>{formatDateTime(draft.date)}</Text>
            </Surface>

            {draft.endDate && (
              <Surface tone="muted">
                <Text size="label" tone="muted" weight="medium" after="compact">
                  End Date
                </Text>
                <Text>{formatDateTime(draft.endDate)}</Text>
              </Surface>
            )}

            <Surface tone="muted">
              <Text size="label" tone="muted" weight="medium" after="compact">
                Type
              </Text>
              <Text>{draft.type}</Text>
            </Surface>

            {draft.stage && (
              <Surface tone="muted">
                <Text size="label" tone="muted" weight="medium" after="compact">
                  Stage
                </Text>
                <Text>{draft.stage}</Text>
              </Surface>
            )}
          </FormGrid>

          {draft.personName && (
            <Surface tone="muted">
              <Text size="label" tone="muted" weight="medium" after="compact">
                Participants
              </Text>
              <Text>{draft.personName}</Text>
            </Surface>
          )}

          {draft.meetingLink && (
            <Surface tone="muted">
              <Text size="label" tone="muted" weight="medium" after="compact">
                Meeting Link
              </Text>
              <IconLink href={draft.meetingLink} target="_blank" rel="noopener noreferrer">
                {draft.meetingLink}
              </IconLink>
            </Surface>
          )}

          {draft.followUp && (
            <Surface tone="muted">
              <Text size="label" tone="muted" weight="medium" after="compact">
                Follow-up
              </Text>
              <Text>{draft.followUp}</Text>
            </Surface>
          )}

          {draft.agenda && (
            <Surface tone="muted">
              <Text size="label" tone="muted" weight="medium" after="compact">
                Agenda
              </Text>
              <Text preserveWhitespace>{draft.agenda}</Text>
            </Surface>
          )}
        </Stack>

        <PanelActions>
          <Button
            loading={createInteraction.isPending}
            loadingLabel="Saving..."
            onClick={() => createInteraction.mutate()}
            variant="primary"
            layout="fill"
          >
            <MaterialIcon name="check" />
            Accept Changes
          </Button>
          <Button
            onClick={() => setStep("select-candidate")}
            variant="secondary"
            disabled={createInteraction.isPending}
          >
            Back
          </Button>
        </PanelActions>
      </Stack>
    );
  }

  if (step === "no-results" || searchResults?.candidates.length === 0) {
    // When there are no new candidates, pass empty array but still show tabs with picked/ignored
    // This will let users manage their picked/ignored emails through the tab interface
    const transformedMessageStates = messageStates
      ? {
          pickedEmails: messageStates.pickedEmails.map((e) => ({
            id: e.id,
            subject: e.subject,
            date: e.date,
          })),
          removedEmails: messageStates.removedEmails.map((e) => ({
            id: e.id,
            subject: e.subject,
            date: e.date,
          })),
          ignoredEmails: messageStates.ignoredEmails.map((e) => ({
            id: e.id,
            subject: e.subject,
            date: e.date,
          })),
        }
      : undefined;

    return (
      <GmailEmailSelector
        candidates={[]} // Empty candidates array
        isLoading={false}
        emptyMessage="No new emails found"
        emptySubMessage={`All emails for this opportunity have been processed.`}
        onSubmit={handleSubmitSelected}
        onCancel={onBack}
        submitLabel="Import Selected"
        submitIcon="download"
        isSubmitting={isParsing}
        allowMultiSelect={true}
        messageStates={transformedMessageStates}
        onUnpick={(messageId) => unpickEmail.mutate(messageId)}
        onRestore={(messageId) => restoreEmail.mutate(messageId)}
        onIgnore={(messageId) => ignoreEmail.mutate(messageId)}
        onUnignore={(messageId) => unignoreEmail.mutate(messageId)}
        isUnpickPending={unpickEmail.isPending}
        isRestorePending={restoreEmail.isPending}
        isIgnorePending={ignoreEmail.isPending}
        isUnignorePending={unignoreEmail.isPending}
        showDebugSection={false}
        onRefresh={handleRefresh}
        isRefreshing={isRefetching}
        lastSyncTime={lastSyncTime}
      />
    );
  }

  return null;
}

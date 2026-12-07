import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  Badge,
  Button,
  Inline,
  InlineLoadingState,
  Stack,
  Surface,
  Text,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import type { GmailSearchCandidate } from "../../lib/types";

import { AttachEmailModal } from "./attach-email-modal";

type AttachedEmailsCardProps = {
  interactionSlug: string;
  opportunitySlug: string;
  onEmailsAttached?: (aiSuggestion?: any) => void;
};

export function AttachedEmailsCard({ interactionSlug, opportunitySlug, onEmailsAttached }: AttachedEmailsCardProps) {
  const queryClient = useQueryClient();
  const [showAttachModal, setShowAttachModal] = useState(false);
  const [isReparsing, setIsReparsing] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const { data: emails = [], isLoading } = useQuery({
    queryKey: ["interaction-emails", interactionSlug],
    queryFn: () => api.listInteractionEmails(interactionSlug),
    enabled: !!interactionSlug,
  });

  // Fetch Gmail search results to get full email details and relevance
  const { data: searchResults } = useQuery({
    queryKey: ["gmail-search", opportunitySlug],
    queryFn: () => api.gmailSearch(opportunitySlug),
    enabled: !!opportunitySlug,
  });

  // Map attached emails to their full Gmail data
  const enrichedEmails = emails.map((email) => {
    const gmailData = searchResults?.candidates.find((c: GmailSearchCandidate) => c.id === email.gmailMessageId);
    return {
      ...email,
      gmailData,
    };
  });

  const detachMutation = useMutation({
    mutationFn: (emailId: string) => api.removeEmailFromInteraction(interactionSlug, emailId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["interaction-emails", interactionSlug],
      });
      queryClient.invalidateQueries({ queryKey: ["interactions"] });
      queryClient.invalidateQueries({
        queryKey: ["opportunities", opportunitySlug],
      });
    },
  });

  const handleReparse = async () => {
    if (emails.length === 0) return;

    setIsReparsing(true);
    try {
      // API returns interaction with aiSuggestion (NOT saved to DB yet)
      const result = await api.reparseInteractionEmails(interactionSlug);

      // Store result in cache for background sync
      queryClient.setQueryData(["opportunity", opportunitySlug], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          interactions: old.interactions.map((int: any) => (int.slug === interactionSlug ? result : int)),
        };
      });

      // Pass AI suggestion directly to drawer so it can use it immediately
      onEmailsAttached?.((result as any).aiSuggestion);
    } catch (error) {
      console.error("Failed to reparse emails:", error);
      alert("Failed to reparse emails. Please try again.");
    } finally {
      setIsReparsing(false);
    }
  };

  if (isLoading) {
    return (
      <Surface>
        <InlineLoadingState />
      </Surface>
    );
  }

  const visibleEmails = isExpanded ? enrichedEmails : enrichedEmails.slice(0, 2);

  return (
    <>
      <WorkspacePanel
        title="Attached"
        actions={
          <Inline wrap>
            {emails.length > 0 ? (
              <Button
                onClick={handleReparse}
                variant="outlined"
                size="sm"
                leadingIcon="refresh"
                loading={isReparsing}
                title="Re-parse all emails"
              >
                Re-parse
              </Button>
            ) : null}
            <Button onClick={() => setShowAttachModal(true)} variant="outlined" size="sm" leadingIcon="add">
              Attach
            </Button>
          </Inline>
        }
      >
        {emails.length === 0 ? (
          <Stack spacing="compact">
            <Text size="detail" tone="muted">
              No emails attached
            </Text>
            <Button onClick={() => setShowAttachModal(true)} variant="text" size="sm">
              Attach an email
            </Button>
          </Stack>
        ) : (
          <Stack spacing="compact">
            {visibleEmails.map((email) => (
              <Surface key={email.id} padding="normal">
                <Inline alignment="start" justify="between">
                  <Stack spacing="tight">
                    <Inline wrap>
                      <Text size="detail" weight="medium" lines={1}>
                        {email.subject || "No subject"}
                      </Text>
                      {email.gmailData?.relevance?.isRelevant ? <Badge tone="active">Relevant</Badge> : null}
                    </Inline>
                    <Text size="caption" tone="muted">
                      From: {email.from || "Unknown sender"}
                    </Text>
                    <Text size="caption" tone="muted">
                      {email.receivedDate
                        ? new Date(email.receivedDate).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "No date"}
                    </Text>
                    {email.gmailData?.snippet ? (
                      <Text size="caption" tone="muted" lines={2}>
                        {email.gmailData.snippet}
                      </Text>
                    ) : null}
                  </Stack>
                  <Button
                    onClick={() => detachMutation.mutate(email.id)}
                    disabled={detachMutation.isPending}
                    variant="danger"
                    size="icon"
                    aria-label={`Remove email: ${email.subject || "No subject"}`}
                    title="Remove email"
                    leadingIcon="close"
                  />
                </Inline>
              </Surface>
            ))}
            {enrichedEmails.length > 2 ? (
              <Button
                onClick={() => setIsExpanded((expanded) => !expanded)}
                variant="text"
                size="sm"
                layout="full"
                aria-expanded={isExpanded}
                trailingIcon={isExpanded ? "expand_less" : "expand_more"}
              >
                {isExpanded ? "Show less" : `Show ${enrichedEmails.length - 2} more`}
              </Button>
            ) : null}
          </Stack>
        )}
      </WorkspacePanel>

      <AttachEmailModal
        isOpen={showAttachModal}
        onClose={() => setShowAttachModal(false)}
        interactionSlug={interactionSlug}
        opportunitySlug={opportunitySlug}
        onAttached={onEmailsAttached}
      />
    </>
  );
}

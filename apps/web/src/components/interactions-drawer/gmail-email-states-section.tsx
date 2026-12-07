import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  Button,
  FlexItem,
  Inline,
  MaterialIcon,
  RecordIcon,
  Stack,
  Surface,
  Text,
} from "@interviews-tracker/design-system";

import { api } from "../../lib/api";

type GmailEmailStatesSectionProps = {
  opportunitySlug: string;
};

export function GmailEmailStatesSection({ opportunitySlug }: GmailEmailStatesSectionProps) {
  const queryClient = useQueryClient();
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [unpickingId, setUnpickingId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [hiddenExpanded, setHiddenExpanded] = useState(false);
  const [pickedExpanded, setPickedExpanded] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["gmail-message-states", opportunitySlug],
    queryFn: () => api.gmailMessageStates(opportunitySlug),
    enabled: !!opportunitySlug,
  });

  const restoreMutation = useMutation({
    mutationFn: async (messageId: string) => {
      await api.gmailRestoreEmail(opportunitySlug, messageId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["gmail-message-states", opportunitySlug],
      });
      void queryClient.invalidateQueries({
        queryKey: ["gmail-search", opportunitySlug],
      });
      setRestoringId(null);
    },
    onError: (error) => {
      console.error("Failed to restore email:", error);
      setRestoringId(null);
      alert("Failed to restore email");
    },
  });

  const unpickMutation = useMutation({
    mutationFn: async (messageId: string) => {
      await api.gmailUnpickEmail(opportunitySlug, messageId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["gmail-message-states", opportunitySlug],
      });
      void queryClient.invalidateQueries({
        queryKey: ["gmail-search", opportunitySlug],
      });
      setUnpickingId(null);
    },
    onError: (error) => {
      console.error("Failed to unpick email:", error);
      setUnpickingId(null);
      alert("Failed to unpick email");
    },
  });

  const handleRestore = (messageId: string) => {
    setRestoringId(messageId);
    restoreMutation.mutate(messageId);
  };

  const handleUnpick = (messageId: string) => {
    setUnpickingId(messageId);
    unpickMutation.mutate(messageId);
  };

  if (isLoading) {
    return null;
  }

  const hasRemovedEmails = data && data.removedEmails.length > 0;
  const hasPickedEmails = data && data.pickedEmails.length > 0;

  if (!hasRemovedEmails && !hasPickedEmails) {
    return null;
  }

  return (
    <Stack after="spacious" spacing="tight">
      <Button type="button" onClick={() => setIsExpanded(!isExpanded)} variant="navigation" size="content">
        <span>Gmail Email States</span>
        <MaterialIcon name={isExpanded ? "expand_less" : "expand_more"} size={18} tone="muted" />
      </Button>

      {isExpanded && (
        <>
          {/* Removed/Hidden Emails */}
          {hasRemovedEmails && (
            <Stack after="comfortable" spacing="tight">
              <Button
                type="button"
                onClick={() => setHiddenExpanded(!hiddenExpanded)}
                variant="navigation"
                size="content"
              >
                <span>Hidden Emails ({data.removedEmails.length})</span>
                <MaterialIcon name={hiddenExpanded ? "expand_less" : "expand_more"} size={16} />
              </Button>
              {hiddenExpanded && (
                <Stack spacing="tight">
                  {data.removedEmails.map((email) => (
                    <Surface key={email.id} tone="muted" padding="normal">
                      <Inline alignment="start" spacing="normal">
                        <RecordIcon tone="muted">
                          <MaterialIcon name="visibility_off" size={16} tone="quiet" />
                        </RecordIcon>
                        <FlexItem>
                          <Text as="div" size="detail" weight="medium" lines={1}>
                            {email.subject || "No subject"}
                          </Text>
                          <Text as="div" size="caption" tone="muted">
                            {new Date(email.date).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </Text>
                        </FlexItem>
                        <Button
                          type="button"
                          onClick={() => handleRestore(email.id)}
                          disabled={restoringId === email.id}
                          variant="text"
                          size="sm"
                          title="Restore to search results"
                        >
                          {restoringId === email.id ? (
                            <MaterialIcon name="progress_activity" size={14} spinning />
                          ) : (
                            <>
                              <MaterialIcon name="restore" size={14} />
                              Restore
                            </>
                          )}
                        </Button>
                      </Inline>
                    </Surface>
                  ))}
                </Stack>
              )}
            </Stack>
          )}

          {/* Picked Emails */}
          {hasPickedEmails && (
            <div>
              <Button
                type="button"
                onClick={() => setPickedExpanded(!pickedExpanded)}
                variant="navigation"
                size="content"
              >
                <span>Picked Emails ({data.pickedEmails.length})</span>
                <MaterialIcon name={pickedExpanded ? "expand_less" : "expand_more"} size={16} />
              </Button>
              {pickedExpanded && (
                <Stack spacing="tight">
                  {data.pickedEmails.map((email) => (
                    <Surface key={email.id} tone="selected" padding="normal">
                      <Inline alignment="start" spacing="normal">
                        <RecordIcon tone="brand">
                          <MaterialIcon name="check_circle" size={16} tone="brand" />
                        </RecordIcon>
                        <FlexItem>
                          <Text as="div" size="detail" weight="medium" lines={1}>
                            {email.subject || "No subject"}
                          </Text>
                          <Text as="div" size="caption" tone="muted">
                            {new Date(email.date).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </Text>
                        </FlexItem>
                        <Button
                          type="button"
                          onClick={() => handleUnpick(email.id)}
                          disabled={unpickingId === email.id}
                          variant="ghost"
                          size="sm"
                          title="Mark as not picked"
                        >
                          {unpickingId === email.id ? (
                            <MaterialIcon name="progress_activity" size={14} spinning />
                          ) : (
                            <>
                              <MaterialIcon name="undo" size={14} />
                              Unpick
                            </>
                          )}
                        </Button>
                      </Inline>
                    </Surface>
                  ))}
                </Stack>
              )}
            </div>
          )}
        </>
      )}
    </Stack>
  );
}

import { useState } from "react";

import {
  ActionGroup,
  Badge,
  Button,
  Checkbox,
  Inline,
  InlineLoadingState,
  RecordList,
  Stack,
  StatusPanel,
  SupportingText,
  Text,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { formatTimestamp } from "../../lib/format";
import type { GmailSearchCandidate } from "../../lib/types";

type TrackedGmailEmail = {
  id: string;
  subject: string;
  date: string;
};

type GmailMessageStates = {
  pickedEmails: TrackedGmailEmail[];
  removedEmails: TrackedGmailEmail[];
  ignoredEmails: TrackedGmailEmail[];
};

type InteractionContext = {
  title: string;
  companyName: string;
  date: string;
};

type GmailEmailSelectorProps = {
  candidates: GmailSearchCandidate[];
  isLoading?: boolean;
  emptyMessage?: string;
  emptySubMessage?: string;
  onSubmit: (selectedIds: string[]) => void | Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  submitIcon?: string;
  isSubmitting?: boolean;
  allowMultiSelect?: boolean;
  filterOutIds?: Set<string>;
  messageStates?: GmailMessageStates;
  onUnpick?: (messageId: string) => void;
  onRestore?: (messageId: string) => void;
  onIgnore?: (messageId: string) => void;
  onUnignore?: (messageId: string) => void;
  isUnpickPending?: boolean;
  isRestorePending?: boolean;
  isIgnorePending?: boolean;
  isUnignorePending?: boolean;
  showDebugSection?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  lastSyncTime?: Date;
  interactionContext?: InteractionContext;
};

export function GmailEmailSelector({
  candidates,
  isLoading = false,
  emptyMessage = "No available emails found",
  emptySubMessage = "Try searching for emails in Gmail",
  onSubmit,
  onCancel,
  submitLabel = "Continue",
  submitIcon = "arrow_forward",
  isSubmitting = false,
  allowMultiSelect = true,
  filterOutIds = new Set(),
  messageStates,
  onUnpick,
  onRestore,
  onIgnore,
  onUnignore,
  isUnpickPending = false,
  isRestorePending = false,
  isIgnorePending = false,
  isUnignorePending = false,
  onRefresh,
  isRefreshing = false,
  lastSyncTime,
  interactionContext,
}: GmailEmailSelectorProps) {
  const [selectedEmailIds, setSelectedEmailIds] = useState<Set<string>>(new Set());
  const [locallyIgnoredIds, setLocallyIgnoredIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<"suggested" | "other" | "picked" | "cleared" | "ignored">("suggested");

  const eligible = candidates.filter(
    (candidate) => !filterOutIds.has(candidate.id) && !locallyIgnoredIds.has(candidate.id)
  );
  const suggested = eligible.filter((candidate) => candidate.relevance.isRelevant);
  const other = eligible.filter((candidate) => !candidate.relevance.isRelevant);
  const picked = messageStates?.pickedEmails ?? [];
  const cleared = messageStates?.removedEmails ?? [];
  const ignoredById = new Map((messageStates?.ignoredEmails ?? []).map((email) => [email.id, email]));
  for (const email of candidates) {
    if (locallyIgnoredIds.has(email.id) && !ignoredById.has(email.id)) {
      ignoredById.set(email.id, { id: email.id, subject: email.subject, date: email.date });
    }
  }
  const ignored = Array.from(ignoredById.values());
  const tabs = [
    { id: "suggested", label: "Suggested", count: suggested.length },
    { id: "other", label: "Other matches", count: other.length },
    { id: "picked", label: "Picked", count: picked.length },
    { id: "cleared", label: "Cleared", count: cleared.length },
    { id: "ignored", label: "Ignored", count: ignored.length },
  ] as const;
  const visibleTab = tabs.some((tab) => tab.id === activeTab && (tab.count || tab.id === "suggested"))
    ? activeTab
    : "suggested";
  const available = visibleTab === "other" ? other : suggested;
  const eligibleIds = new Set(eligible.map((email) => email.id));
  const selection = Array.from(selectedEmailIds).filter((id) => eligibleIds.has(id));
  const availableSelected = available.length > 0 && available.every((candidate) => selectedEmailIds.has(candidate.id));

  function select(id: string, checked: boolean) {
    setSelectedEmailIds((previous) => {
      const next = new Set(checked && !allowMultiSelect ? [] : previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleVisible() {
    setSelectedEmailIds((previous) => {
      const next = new Set(previous);
      available.forEach(({ id }) => {
        if (availableSelected) next.delete(id);
        else next.add(id);
      });
      return next;
    });
  }

  function unignore(id: string) {
    setLocallyIgnoredIds((previous) => {
      const next = new Set(previous);
      next.delete(id);
      return next;
    });
    onUnignore?.(id);
  }

  function showTracked(emails: TrackedGmailEmail[], action: string, pending: boolean, onAction?: (id: string) => void) {
    return (
      <RecordList>
        {emails.map((email) => (
          <WorkspacePanel
            key={email.id}
            title={<bdi>{email.subject}</bdi>}
            actions={
              onAction ? (
                <Button
                  variant="secondary"
                  disabled={pending || isSubmitting}
                  onClick={() => {
                    onAction(email.id);
                    setActiveTab("suggested");
                  }}
                >
                  {action}
                </Button>
              ) : undefined
            }
          >
            <SupportingText>
              <bdi>{formatTimestamp(email.date)}</bdi>
            </SupportingText>
          </WorkspacePanel>
        ))}
      </RecordList>
    );
  }

  return (
    <Stack>
      <WorkspacePanel
        title={interactionContext ? `Attach emails to ${interactionContext.title}` : "Create interaction from emails"}
        actions={
          onRefresh ? (
            <Button
              leadingIcon="refresh"
              variant="secondary"
              loading={isRefreshing}
              disabled={isSubmitting}
              loadingLabel="Refreshing…"
              onClick={onRefresh}
            >
              Refresh
            </Button>
          ) : undefined
        }
      >
        <Stack spacing="tight">
          {interactionContext ? (
            <SupportingText>
              <bdi>{interactionContext.companyName}</bdi> · <bdi>{interactionContext.date}</bdi>
            </SupportingText>
          ) : null}
          {lastSyncTime ? (
            <SupportingText>
              Last synced <bdi>{formatTimestamp(lastSyncTime)}</bdi>
            </SupportingText>
          ) : null}
        </Stack>
      </WorkspacePanel>
      <ActionGroup>
        {tabs
          .filter((tab) => tab.count || tab.id === "suggested")
          .map((tab) => (
            <Button
              key={tab.id}
              variant="chip"
              aria-pressed={tab.id === visibleTab}
              disabled={isSubmitting}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label} ({tab.count})
            </Button>
          ))}
      </ActionGroup>
      {isLoading ? (
        <InlineLoadingState label="Loading Gmail messages" />
      ) : (
        <>
          {visibleTab === "picked" ? showTracked(picked, "Unpick", isUnpickPending, onUnpick) : null}
          {visibleTab === "cleared" ? showTracked(cleared, "Restore", isRestorePending, onRestore) : null}
          {visibleTab === "ignored"
            ? showTracked(ignored, "Restore", isUnignorePending, onUnignore ? unignore : undefined)
            : null}
          {visibleTab === "suggested" || visibleTab === "other" ? (
            available.length ? (
              <Stack spacing="normal">
                {allowMultiSelect ? (
                  <ActionGroup>
                    <Button variant="text" disabled={isSubmitting || isIgnorePending} onClick={toggleVisible}>
                      {availableSelected ? "Deselect all" : "Select all"}
                    </Button>
                  </ActionGroup>
                ) : null}
                {available.map((email) => (
                  <WorkspacePanel
                    key={email.id}
                    title={
                      <Checkbox
                        checked={selectedEmailIds.has(email.id)}
                        label={email.subject}
                        disabled={isSubmitting || isIgnorePending}
                        onChange={(event) => select(email.id, event.target.checked)}
                      />
                    }
                    actions={
                      onIgnore ? (
                        <Button
                          variant="text"
                          disabled={isSubmitting || isIgnorePending}
                          onClick={() => {
                            setLocallyIgnoredIds((previous) => new Set(previous).add(email.id));
                            select(email.id, false);
                            onIgnore(email.id);
                          }}
                        >
                          Mark as not relevant
                        </Button>
                      ) : undefined
                    }
                  >
                    <Stack spacing="tight">
                      <Inline wrap>
                        <SupportingText>
                          <bdi>{email.from}</bdi> · <bdi>{formatTimestamp(email.date)}</bdi>
                        </SupportingText>
                        {email.relevance.isRelevant ? <Badge tone="green">AI suggested</Badge> : null}
                      </Inline>
                      {email.snippet ? (
                        <Text size="detail" tone="muted">
                          {email.snippet}
                        </Text>
                      ) : null}
                    </Stack>
                  </WorkspacePanel>
                ))}
              </Stack>
            ) : (
              <StatusPanel
                title={visibleTab === "suggested" && other.length ? "No suggested emails" : emptyMessage}
                description={emptySubMessage}
                action={
                  visibleTab === "suggested" && other.length ? (
                    <Button variant="secondary" onClick={() => setActiveTab("other")}>
                      Review other matches
                    </Button>
                  ) : undefined
                }
              />
            )
          ) : null}
        </>
      )}
      <Inline wrap justify="between">
        <SupportingText>
          {selection.length
            ? `${selection.length} ${selection.length === 1 ? "email" : "emails"} selected`
            : "No emails selected"}
        </SupportingText>
        <ActionGroup>
          {onCancel ? (
            <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
              Cancel
            </Button>
          ) : null}
          <Button
            leadingIcon={submitIcon}
            loading={isSubmitting}
            loadingLabel="Processing…"
            disabled={!selection.length}
            onClick={() => void onSubmit(selection)}
          >
            {submitLabel}
          </Button>
        </ActionGroup>
      </Inline>
    </Stack>
  );
}

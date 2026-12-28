import {
  ActionGroup,
  AlertMessage,
  Badge,
  Button,
  Inline,
  InlineLoadingState,
  ProcessStateCard,
  RecordList,
  Stack,
  SupportingText,
  Text,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { formatTimestamp } from "../../lib/format";
import type { GmailFlowState } from "../../lib/gmail";
import type { GmailSearchCandidate } from "../../lib/types";

import type { TrackedGmailEmail } from "./gmail-interaction-panel-helpers";

type GmailWorkspaceProps = {
  companyName: string;
  roleTitle: string;
  statusFetching: boolean;
  flowState: GmailFlowState;
  currentLabel: string;
  currentTone: "neutral" | "busy" | "success" | "danger";
  message: string;
  progress: number;
  error: string | null;
  needsReconnect: boolean;
  searchResults: GmailSearchCandidate[];
  actionDisabled: boolean;
  clearingEmailId: string | null;
  removedEmails: TrackedGmailEmail[];
  pickedEmails: TrackedGmailEmail[];
  ignoredEmails: TrackedGmailEmail[];
  removedEmailsExpanded: boolean;
  ignoredEmailsExpanded: boolean;
  pendingPickedEmailIds: Set<string>;
  gmailMessageStatesFetching: boolean;
  ignoringEmailId: string | null;
  onConnect: () => void;
  onSearch: () => void;
  onRetry: () => void;
  onParseEmail: (email: GmailSearchCandidate) => void;
  onClearEmail: (email: GmailSearchCandidate) => void;
  onIgnoreEmail: (email: GmailSearchCandidate) => void;
  onRestoreEmail: (email: TrackedGmailEmail) => void;
  onUnignoreEmail: (email: TrackedGmailEmail) => void;
  onUnpickEmail: (email: TrackedGmailEmail) => void;
  onRemovedEmailsExpandedChange: (value: boolean) => void;
  onIgnoredEmailsExpandedChange: (value: boolean) => void;
};

export function GmailWorkspace({
  companyName,
  roleTitle,
  statusFetching,
  flowState,
  currentLabel,
  currentTone,
  message,
  progress,
  error,
  needsReconnect,
  searchResults,
  actionDisabled,
  clearingEmailId,
  removedEmails,
  pickedEmails,
  ignoredEmails,
  removedEmailsExpanded,
  ignoredEmailsExpanded,
  pendingPickedEmailIds,
  gmailMessageStatesFetching,
  ignoringEmailId,
  onConnect,
  onSearch,
  onRetry,
  onParseEmail,
  onClearEmail,
  onIgnoreEmail,
  onRestoreEmail,
  onUnignoreEmail,
  onUnpickEmail,
  onRemovedEmailsExpandedChange,
  onIgnoredEmailsExpandedChange,
}: GmailWorkspaceProps) {
  return (
    <Stack>
      <WorkspacePanel
        title={<bdi>{companyName}</bdi>}
        actions={
          <ActionGroup>
            {statusFetching ? <InlineLoadingState label="Refreshing" /> : null}
            <Badge tone="green">Gmail connected</Badge>
            <Button leadingIcon="search" onClick={onSearch} disabled={actionDisabled}>
              Search Gmail
            </Button>
          </ActionGroup>
        }
      >
        <Text tone="muted">
          <bdi>{roleTitle}</bdi> · Find an email to review before saving an interaction.
        </Text>
      </WorkspacePanel>
      {error && flowState === "failed" ? (
        <AlertMessage title="Gmail action failed" tone="error">
          {error}
          <ActionGroup>
            <Button
              variant="secondary"
              leadingIcon={needsReconnect ? "link" : "refresh"}
              onClick={needsReconnect ? onConnect : onRetry}
            >
              {needsReconnect ? "Reconnect Gmail" : "Retry"}
            </Button>
          </ActionGroup>
        </AlertMessage>
      ) : flowState !== "idle" ? (
        <ProcessStateCard
          title="Gmail flow"
          message={currentLabel}
          description={message}
          tone={currentTone}
          progress={progress}
        />
      ) : null}
      <Stack spacing="normal">
        {searchResults.map((email) => (
          <WorkspacePanel
            key={email.id}
            title={<bdi>{email.subject}</bdi>}
            actions={
              <ActionGroup>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Ignore email"
                  title="Ignore this email permanently"
                  disabled={actionDisabled}
                  loading={ignoringEmailId === email.id}
                  loadingLabel=""
                  leadingIcon="block"
                  onClick={() => onIgnoreEmail(email)}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Clear email"
                  disabled={actionDisabled}
                  loading={clearingEmailId === email.id}
                  loadingLabel=""
                  leadingIcon="delete"
                  onClick={() => onClearEmail(email)}
                />
              </ActionGroup>
            }
          >
            <Stack spacing="compact">
              <SupportingText>
                <bdi>{email.from}</bdi> · <bdi>{formatTimestamp(email.date)}</bdi>
              </SupportingText>
              {email.snippet ? <Text>{email.snippet}</Text> : null}
              <ActionGroup>
                <Badge tone={email.relevance.isRelevant ? "green" : "muted"}>{email.relevance.emailType}</Badge>
                <Badge>Confidence {Math.round(email.relevance.confidence * 100)}%</Badge>
              </ActionGroup>
              <Text tone="muted" size="detail">
                {email.relevance.reason}
              </Text>
              <ActionGroup>
                <Button leadingIcon="auto_awesome" disabled={actionDisabled} onClick={() => onParseEmail(email)}>
                  Parse email
                </Button>
              </ActionGroup>
            </Stack>
          </WorkspacePanel>
        ))}
        {searchResults.length === 0 && flowState === "idle" ? (
          <SupportingText>No candidate emails loaded yet.</SupportingText>
        ) : null}
      </Stack>
      <TrackedEmails
        title="Picked emails"
        empty="No picked emails."
        emails={pickedEmails}
        pendingIds={pendingPickedEmailIds}
        loading={gmailMessageStatesFetching}
        busyId={clearingEmailId}
        action="Remove"
        icon="delete"
        onAction={onUnpickEmail}
      />
      <TrackedEmails
        title="Removed emails"
        empty="No removed emails."
        emails={removedEmails}
        expanded={removedEmailsExpanded}
        onExpanded={onRemovedEmailsExpandedChange}
        loading={gmailMessageStatesFetching}
        busyId={clearingEmailId}
        action="Undo"
        icon="undo"
        onAction={onRestoreEmail}
      />
      <TrackedEmails
        title="Ignored emails"
        empty="No ignored emails."
        emails={ignoredEmails}
        expanded={ignoredEmailsExpanded}
        onExpanded={onIgnoredEmailsExpandedChange}
        loading={gmailMessageStatesFetching}
        busyId={ignoringEmailId}
        action="Unignore"
        icon="undo"
        onAction={onUnignoreEmail}
      />
    </Stack>
  );
}

function TrackedEmails({
  title,
  empty,
  emails,
  expanded = true,
  onExpanded,
  pendingIds,
  loading,
  busyId,
  action,
  icon,
  onAction,
}: {
  title: string;
  empty: string;
  emails: TrackedGmailEmail[];
  expanded?: boolean;
  onExpanded?: (expanded: boolean) => void;
  pendingIds?: Set<string>;
  loading: boolean;
  busyId: string | null;
  action: string;
  icon: string;
  onAction: (email: TrackedGmailEmail) => void;
}) {
  return (
    <WorkspacePanel
      title={title}
      actions={
        <ActionGroup>
          {loading ? <InlineLoadingState label="Refreshing" /> : null}
          {onExpanded ? (
            <Button
              variant="secondary"
              aria-expanded={expanded}
              trailingIcon={expanded ? "expand_less" : "expand_more"}
              onClick={() => onExpanded(!expanded)}
            >
              {expanded ? "Hide" : `Show (${emails.length})`}
            </Button>
          ) : null}
        </ActionGroup>
      }
    >
      {expanded &&
        (emails.length ? (
          <RecordList>
            {emails.map((email) => (
              <Inline key={email.id} wrap justify="between">
                <Stack spacing="tight">
                  <Text weight="strong">{email.subject}</Text>
                  <SupportingText>
                    <bdi>{formatTimestamp(email.date)}</bdi>
                  </SupportingText>
                  {pendingIds?.has(email.id) ? (
                    <ActionGroup>
                      <Badge tone="warning">Pending</Badge>
                    </ActionGroup>
                  ) : null}
                </Stack>
                <Button
                  variant="secondary"
                  leadingIcon={icon}
                  loading={busyId === email.id}
                  onClick={() => onAction(email)}
                >
                  {action}
                </Button>
              </Inline>
            ))}
          </RecordList>
        ) : (
          <SupportingText>{empty}</SupportingText>
        ))}
    </WorkspacePanel>
  );
}

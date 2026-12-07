import { type ReactNode, useState } from "react";

import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";
import { useMutation } from "@tanstack/react-query";

import {
  ActionGroup,
  AlertMessage,
  Button,
  Checkbox,
  IconLink,
  Inline,
  Input,
  MaterialIcon,
  Stack,
  Surface,
  Text,
  Textarea,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { api } from "../../../lib/api";
import type { GmailSearchCandidate, GmailSearchResponse, GmailStatus } from "../../../lib/types";
import type { GmailCandidatesResult, SourceMode } from "../types";
import { formatDate } from "../utils";

import { GmailConnectPrompt } from "./gmail-connect-prompt";
import { GmailEmptyState } from "./gmail-empty-state";
import { GmailLoadingState } from "./gmail-loading-state";
import { StatusBadge } from "./status-badge";

interface SourcePanelProps {
  linkedinSource: ReactNode;
  lockSource: boolean;
  sourceMode: SourceMode;
  setSourceMode: (mode: SourceMode) => void;
  text: string;
  setText: (text: string) => void;
  gmailStatus: UseQueryResult<GmailStatus>;
  gmailConnect: UseMutationResult<{ authUrl: string }, Error, void>;
  gmailSearch: UseMutationResult<GmailSearchResponse, Error, string | null | undefined>;
  gmailCandidates: GmailCandidatesResult | null;
  setGmailCandidates: (candidates: GmailCandidatesResult | null) => void;
  filteredCandidates: GmailSearchCandidate[];
  groupedCandidates: Map<string, GmailSearchCandidate[]>;
  groupedEmailIds: Set<string>;
  emailDateRange: { oldest: string; newest: string } | null;
  gmailPageToken: string | null;
  expandedCompanies: Set<string>;
  setExpandedCompanies: (companies: Set<string>) => void;
  selectedEmails: Set<string>;
  setSelectedEmails: (emails: Set<string>) => void;
  showAllEmails: boolean;
  setShowAllEmails: (show: boolean) => void;
  daysBack: number;
  setDaysBack: (days: number) => void;
  onRefresh: () => void;
}

export function SourcePanel({
  linkedinSource,
  lockSource,
  sourceMode,
  setSourceMode,
  text,
  setText,
  gmailStatus,
  gmailConnect,
  gmailSearch,
  gmailCandidates,
  setGmailCandidates,
  filteredCandidates,
  groupedCandidates,
  groupedEmailIds,
  emailDateRange,
  gmailPageToken,
  expandedCompanies,
  setExpandedCompanies,
  selectedEmails,
  setSelectedEmails,
  showAllEmails,
  setShowAllEmails,
  daysBack,
  setDaysBack,
  onRefresh,
}: SourcePanelProps) {
  const [restoringMessageId, setRestoringMessageId] = useState<string | null>(null);
  const [ignoringMessageId, setIgnoringMessageId] = useState<string | null>(null);

  const restoreMutation = useMutation({
    mutationFn: (messageId: string) => api.gmailRestoreMessage(messageId),
    onSuccess: (_, _messageId) => {
      setRestoringMessageId(null);
      onRefresh();
    },
    onError: (_error, _messageId) => {
      setRestoringMessageId(null);
    },
  });

  const ignoreMutation = useMutation({
    mutationFn: (messageId: string) => api.gmailIgnoreGlobal(messageId),
    onSuccess: (_, messageId) => {
      setIgnoringMessageId(null);
      // Remove the ignored message from selection
      const newSelected = new Set(selectedEmails);
      newSelected.delete(messageId);
      setSelectedEmails(newSelected);
      onRefresh();
    },
    onError: (_error, _messageId) => {
      setIgnoringMessageId(null);
    },
  });

  const handleRestore = (messageId: string) => {
    setRestoringMessageId(messageId);
    restoreMutation.mutate(messageId);
  };

  const handleIgnore = (messageId: string) => {
    setIgnoringMessageId(messageId);
    ignoreMutation.mutate(messageId);
  };

  function renderCandidate(candidate: GmailSearchCandidate) {
    const { id, subject, from, date, snippet, suppressionStatus, usedInOpportunitySlug } = candidate;
    return (
      <Surface key={id} padding="normal">
        <Stack spacing="tight">
          <Checkbox
            variant="record"
            aria-label={subject}
            label={
              <Stack as="span" spacing="tight">
                <Inline as="span" wrap>
                  <Text as="span" weight="strong">
                    {subject}
                  </Text>
                  {suppressionStatus ? <StatusBadge status={suppressionStatus} /> : null}
                </Inline>
                <Text as="span" block size="caption" tone="muted">
                  {from}
                </Text>
                {snippet ? (
                  <Text as="span" size="caption" tone="muted" lines={2}>
                    {snippet}
                  </Text>
                ) : null}
                <Text as="span" block size="caption" tone="muted">
                  {formatDate(new Date(date))}
                </Text>
              </Stack>
            }
            checked={selectedEmails.has(id)}
            onChange={(event) => {
              const next = new Set(selectedEmails);
              if (event.target.checked) next.add(id);
              else next.delete(id);
              setSelectedEmails(next);
            }}
          />
          <Inline wrap justify="end">
            {suppressionStatus === "USED" && usedInOpportunitySlug ? (
              <IconLink href={`/opportunities/${usedInOpportunitySlug}`}>View Opportunity</IconLink>
            ) : suppressionStatus ? (
              <Button
                variant="ghost"
                size="sm"
                leadingIcon="refresh"
                onClick={() => handleRestore(id)}
                loading={restoringMessageId === id}
                loadingLabel="Restoring..."
              >
                Restore
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                leadingIcon="block"
                onClick={() => handleIgnore(id)}
                loading={ignoringMessageId === id}
                loadingLabel="Ignoring..."
              >
                Ignore
              </Button>
            )}
          </Inline>
        </Stack>
      </Surface>
    );
  }

  return (
    <WorkspacePanel title="Source">
      <Stack>
        <ActionGroup>
          {(
            [
              ["raw-text", "description", "Raw Text"],
              ["search-gmail", "mail", "Search Gmail"],
              ["linkedin", "link", "LinkedIn"],
            ] as const
          ).map(([mode, icon, label]) => (
            <Button
              key={mode}
              type="button"
              aria-pressed={sourceMode === mode}
              disabled={lockSource}
              onClick={() => setSourceMode(mode)}
              variant="tab"
            >
              <MaterialIcon name={icon} />
              {label}
            </Button>
          ))}
        </ActionGroup>
        {sourceMode === "linkedin" ? (
          linkedinSource
        ) : sourceMode === "raw-text" ? (
          <div>
            <Text size="detail" tone="muted" after="normal">
              Paste a job post or recruiter message below.
            </Text>
            <Textarea
              long
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Paste the content here…"
              aria-label="Job post or recruiter message"
            />
            <Text size="caption" tone="muted" before="compact">
              Tip: Include as much of the message or job post as possible.
            </Text>
          </div>
        ) : (
          /* Search Gmail Tab Content */
          <div>
            <Stack spacing="compact" after="normal">
              <Text size="detail" tone="muted">
                Search your emails and select the relevant ones
              </Text>

              {gmailStatus.data?.connected && (
                <Inline spacing="normal" wrap>
                  <Inline>
                    <label htmlFor="days-back">
                      <Text as="span" size="detail" tone="muted" nowrap>
                        Last
                      </Text>
                    </label>
                    <Input
                      id="days-back"
                      type="number"
                      min="1"
                      max="365"
                      value={daysBack}
                      onChange={(e) => {
                        const value = Math.max(1, Math.min(365, Number(e.target.value) || 30));
                        setDaysBack(value);
                      }}
                      width="number"
                    />
                    <Text as="span" size="detail" tone="muted" nowrap>
                      days
                    </Text>
                  </Inline>
                  <Checkbox
                    label="Show All"
                    checked={showAllEmails}
                    onChange={(e) => setShowAllEmails(e.target.checked)}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    loading={gmailSearch.isPending}
                    loadingLabel="Searching..."
                    leadingIcon="search"
                    onClick={() => {
                      setGmailCandidates(null);
                      gmailSearch.mutate(null);
                    }}
                  >
                    Search
                  </Button>
                </Inline>
              )}
            </Stack>

            {!gmailStatus.data?.connected ? (
              <GmailConnectPrompt gmailConnect={gmailConnect} />
            ) : gmailSearch.isPending && !gmailCandidates ? (
              <GmailLoadingState daysBack={daysBack} />
            ) : filteredCandidates.length > 0 ? (
              <>
                <Stack spacing="compact">
                  <Inline spacing="normal" wrap>
                    <span>
                      {(() => {
                        // Count grouped companies (2+ emails)
                        const groupedCount = Array.from(groupedCandidates.entries()).filter(
                          ([, candidates]) => candidates.length > 1
                        ).length;
                        // Count single emails (not in groups)
                        const singleCount = filteredCandidates.filter((candidate) => {
                          const emailMatch = candidate.from.match(/<([^>]+)>|([^\s<]+@[^\s>]+)/);
                          const email = emailMatch?.[1] || emailMatch?.[2] || candidate.from;
                          const domain = email.split("@")[1]?.toLowerCase() || "";
                          let companyKey = domain.split(".")[0] || domain;
                          const subjectMatch = candidate.subject.match(/at\s+(\w+)|@\s+(\w+)|with\s+(\w+)/i);
                          if (subjectMatch) {
                            const subjectCompany = (
                              subjectMatch[1] ||
                              subjectMatch[2] ||
                              subjectMatch[3]
                            )?.toLowerCase();
                            if (subjectCompany && subjectCompany.length > 2) {
                              companyKey = subjectCompany;
                            }
                          }
                          const grouped = groupedCandidates.get(companyKey);
                          return !grouped || grouped.length <= 1;
                        }).length;
                        const totalCompanies = groupedCount + singleCount;
                        return `${totalCompanies} new ${totalCompanies === 1 ? "opportunity" : "opportunities"}`;
                      })()}
                    </span>
                    {gmailPageToken ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={gmailSearch.isPending}
                        loadingLabel="Loading..."
                        leadingIcon="refresh"
                        onClick={() => gmailSearch.mutate(gmailPageToken)}
                      >
                        Load More
                      </Button>
                    ) : null}
                  </Inline>
                </Stack>

                <Stack spacing="normal" scroll>
                  {Array.from(groupedCandidates.entries())
                    .filter(([, candidates]) => candidates.length > 1)
                    .sort((a, b) => b[1].length - a[1].length)
                    .map(([companyKey, candidates]) => {
                      const isExpanded = expandedCompanies.has(companyKey);
                      const displayName = companyKey.charAt(0).toUpperCase() + companyKey.slice(1);
                      const allGroupSelected = candidates.every((candidate) => selectedEmails.has(candidate.id));

                      return (
                        <Surface key={companyKey} tone="muted" padding="normal">
                          <Stack spacing="compact">
                            <Inline justify="between">
                              <Button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => {
                                  const next = new Set(expandedCompanies);
                                  if (isExpanded) next.delete(companyKey);
                                  else next.add(companyKey);
                                  setExpandedCompanies(next);
                                }}
                                variant="list-row"
                                size="content"
                                layout="fill"
                                leadingIcon={isExpanded ? "expand_less" : "expand_more"}
                              >
                                {displayName} · {candidates.length} emails
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                leadingIcon={allGroupSelected ? "remove_done" : "done_all"}
                                onClick={() => {
                                  const next = new Set(selectedEmails);
                                  for (const candidate of candidates) {
                                    if (allGroupSelected) next.delete(candidate.id);
                                    else next.add(candidate.id);
                                  }
                                  setSelectedEmails(next);
                                }}
                              >
                                {allGroupSelected ? "Deselect All" : "Select All"}
                              </Button>
                            </Inline>
                            {isExpanded ? <Stack spacing="compact">{candidates.map(renderCandidate)}</Stack> : null}
                          </Stack>
                        </Surface>
                      );
                    })}
                  {filteredCandidates.filter((candidate) => !groupedEmailIds.has(candidate.id)).map(renderCandidate)}
                </Stack>

                <AlertMessage>Select one or more emails to add their content.</AlertMessage>
              </>
            ) : (
              <GmailEmptyState daysBack={daysBack} />
            )}

            {gmailSearch.error ? (
              <AlertMessage tone="error">
                {gmailSearch.error instanceof Error ? gmailSearch.error.message : "Gmail scan failed."}
              </AlertMessage>
            ) : null}
          </div>
        )}
      </Stack>
    </WorkspacePanel>
  );
}

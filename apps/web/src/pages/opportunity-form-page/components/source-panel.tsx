import { useState } from "react";
import { Link } from "react-router-dom";

import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";
import { useMutation } from "@tanstack/react-query";

import { Button, Checkbox, IconLink, MaterialIcon } from "@interviews-tracker/design-system";

import { api } from "../../../lib/api";
import type { GmailSearchCandidate, GmailSearchResponse, GmailStatus } from "../../../lib/types";
import type { GmailCandidatesResult, SourceMode } from "../types";
import { formatDate } from "../utils";

import { GmailConnectPrompt } from "./gmail-connect-prompt";
import { GmailEmptyState } from "./gmail-empty-state";
import { GmailLoadingState } from "./gmail-loading-state";
import { StatusBadge } from "./status-badge";

interface SourcePanelProps {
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

  return (
    <section className="panel p-6">
      <div className="mb-4">
        <h3 className="font-title-lg text-title-lg font-bold">Source</h3>
        <p className="mt-1 text-body-sm text-on-surface-variant">Choose how you want to add the opportunity.</p>
      </div>

      {/* Tabs: Raw Text / Search Gmail */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-outline-variant">
        <button
          type="button"
          onClick={() => setSourceMode("raw-text")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2 font-medium transition ${
            sourceMode === "raw-text"
              ? "border-primary text-primary"
              : "border-transparent text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <MaterialIcon name="description" />
          Raw Text
        </button>
        <button
          type="button"
          onClick={() => setSourceMode("search-gmail")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2 font-medium transition ${
            sourceMode === "search-gmail"
              ? "border-primary text-primary"
              : "border-transparent text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <MaterialIcon name="mail" />
          Search Gmail
        </button>
        <Link className="flex items-center gap-2 px-4 py-2 font-medium text-primary" to="/opportunities/new/linkedin">
          <MaterialIcon name="link" /> LinkedIn link
        </Link>
      </div>

      {/* Raw Text Tab Content */}
      {sourceMode === "raw-text" ? (
        <div>
          <p className="mb-3 text-body-sm text-on-surface-variant">Paste a job post or recruiter message below.</p>
          <textarea
            className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-body-md outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 min-h-[200px]"
            style={{ resize: "vertical" }}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Paste the content here..."
          />
          <p className="mt-2 text-body-xs text-on-surface-variant">
            Tip: Include as much of the message or job post as possible.
          </p>
        </div>
      ) : (
        /* Search Gmail Tab Content */
        <div>
          <div className="mb-3 space-y-2">
            <p className="text-body-sm text-on-surface-variant">Search your emails and select the relevant ones</p>

            {gmailStatus.data?.connected && (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <label htmlFor="days-back" className="text-body-sm text-on-surface-variant whitespace-nowrap">
                    Last
                  </label>
                  <input
                    id="days-back"
                    type="number"
                    min="1"
                    max="365"
                    value={daysBack}
                    onChange={(e) => {
                      const value = Math.max(1, Math.min(365, Number(e.target.value) || 30));
                      setDaysBack(value);
                    }}
                    className="w-16 rounded border border-outline-variant bg-surface-container-low px-2 py-1 text-body-sm text-center outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                  <span className="text-body-sm text-on-surface-variant whitespace-nowrap">days</span>
                </div>
                <Checkbox
                  label="Show All"
                  checked={showAllEmails}
                  onChange={(e) => setShowAllEmails(e.target.checked)}
                />
                <Button
                  className="btn btn-primary btn-sm"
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
              </div>
            )}
          </div>

          {!gmailStatus.data?.connected ? (
            <GmailConnectPrompt gmailConnect={gmailConnect} />
          ) : gmailSearch.isPending && !gmailCandidates ? (
            <GmailLoadingState daysBack={daysBack} />
          ) : filteredCandidates.length > 0 ? (
            <>
              <div className="mb-3 flex items-center justify-between gap-4 text-body-sm text-on-surface-variant">
                <div className="flex items-center gap-3">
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
                          const subjectCompany = (subjectMatch[1] || subjectMatch[2] || subjectMatch[3])?.toLowerCase();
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
                      className="btn btn-secondary btn-sm"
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
                </div>
              </div>

              {/* Email list with grouped companies */}
              <div className="max-h-[400px] space-y-3 overflow-auto">
                {Array.from(groupedCandidates.entries())
                  .filter(([, candidates]) => candidates.length > 1)
                  .sort((a, b) => b[1].length - a[1].length)
                  .map(([companyKey, candidates]) => {
                    const isExpanded = expandedCompanies.has(companyKey);
                    const displayName = companyKey.charAt(0).toUpperCase() + companyKey.slice(1);
                    const allGroupSelected = candidates.every((c) => selectedEmails.has(c.id));
                    const _someGroupSelected = candidates.some((c) => selectedEmails.has(c.id));

                    return (
                      <div
                        key={companyKey}
                        className="rounded-lg border border-outline-variant bg-surface-container-low"
                      >
                        <div className="flex w-full items-center gap-3 p-3">
                          <button
                            type="button"
                            onClick={() => {
                              const newExpanded = new Set(expandedCompanies);
                              if (isExpanded) {
                                newExpanded.delete(companyKey);
                              } else {
                                newExpanded.add(companyKey);
                              }
                              setExpandedCompanies(newExpanded);
                            }}
                            className="flex flex-1 items-center gap-3 text-left hover:opacity-80"
                          >
                            <MaterialIcon name={isExpanded ? "expand_less" : "expand_more"} />
                            <div className="flex-1">
                              <p className="font-body-md font-semibold">{displayName}</p>
                              <p className="text-body-sm text-on-surface-variant">{candidates.length} emails</p>
                            </div>
                            <span className="rounded-full bg-on-surface/10 px-2 py-1 text-xs">{candidates.length}</span>
                          </button>
                          <Button
                            variant="ghost"
                            size="sm"
                            leadingIcon={allGroupSelected ? "remove_done" : "done_all"}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const newSelected = new Set(selectedEmails);
                              if (allGroupSelected) {
                                // Deselect all
                                candidates.forEach((c) => newSelected.delete(c.id));
                              } else {
                                // Select all
                                candidates.forEach((c) => newSelected.add(c.id));
                              }
                              setSelectedEmails(newSelected);
                            }}
                          >
                            {allGroupSelected ? "Deselect All" : "Select All"}
                          </Button>
                        </div>

                        {isExpanded ? (
                          <div className="space-y-2 border-t border-outline-variant p-2">
                            {candidates.map((candidate) => (
                              <label key={candidate.id} className="flex cursor-pointer gap-3 rounded-lg p-2">
                                <div className="mt-1">
                                  <Checkbox
                                    checked={selectedEmails.has(candidate.id)}
                                    onChange={(e) => {
                                      const newSelected = new Set(selectedEmails);
                                      if (e.target.checked) {
                                        newSelected.add(candidate.id);
                                      } else {
                                        newSelected.delete(candidate.id);
                                      }
                                      setSelectedEmails(newSelected);
                                    }}
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <p className="line-clamp-1 text-body-sm font-medium">{candidate.subject}</p>
                                    {candidate.suppressionStatus ? (
                                      <StatusBadge status={candidate.suppressionStatus} />
                                    ) : null}
                                  </div>
                                  <p className="text-body-xs text-on-surface-variant">{candidate.from}</p>
                                  {candidate.snippet ? (
                                    <p className="mt-1 line-clamp-2 text-body-xs text-on-surface-variant">
                                      {candidate.snippet}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="flex shrink-0 flex-col items-end gap-1">
                                  <span className="text-body-xs text-on-surface-variant">
                                    {formatDate(new Date(candidate.date))}
                                  </span>
                                  {candidate.suppressionStatus === "USED" && candidate.usedInOpportunitySlug ? (
                                    <IconLink
                                      href={`/opportunities/${candidate.usedInOpportunitySlug}`}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      View Opportunity
                                    </IconLink>
                                  ) : candidate.suppressionStatus ? (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      leadingIcon="refresh"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleRestore(candidate.id);
                                      }}
                                      loading={restoringMessageId === candidate.id}
                                      loadingLabel="Restoring..."
                                    >
                                      Restore
                                    </Button>
                                  ) : (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      leadingIcon="block"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleIgnore(candidate.id);
                                      }}
                                      loading={ignoringMessageId === candidate.id}
                                      loadingLabel="Ignoring..."
                                    >
                                      Ignore
                                    </Button>
                                  )}
                                </div>
                              </label>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}

                {/* Single emails (not grouped) - only show emails NOT in any group */}
                {filteredCandidates
                  .filter((candidate) => !groupedEmailIds.has(candidate.id))
                  .map((candidate) => (
                    <label
                      key={candidate.id}
                      className="flex cursor-pointer gap-3 rounded-lg border border-outline-variant bg-surface p-3"
                    >
                      <div className="mt-1">
                        <Checkbox
                          checked={selectedEmails.has(candidate.id)}
                          onChange={(e) => {
                            const newSelected = new Set(selectedEmails);
                            if (e.target.checked) {
                              newSelected.add(candidate.id);
                            } else {
                              newSelected.delete(candidate.id);
                            }
                            setSelectedEmails(newSelected);
                          }}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="line-clamp-2 font-body-sm font-semibold">{candidate.subject}</p>
                          {candidate.suppressionStatus ? <StatusBadge status={candidate.suppressionStatus} /> : null}
                        </div>
                        <p className="mt-1 text-body-xs text-on-surface-variant">{candidate.from}</p>
                        {candidate.snippet ? (
                          <p className="mt-2 line-clamp-2 text-body-xs text-on-surface-variant">{candidate.snippet}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-body-xs text-on-surface-variant">
                          {formatDate(new Date(candidate.date))}
                        </span>
                        {candidate.suppressionStatus === "USED" && candidate.usedInOpportunitySlug ? (
                          <IconLink
                            href={`/opportunities/${candidate.usedInOpportunitySlug}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            View Opportunity
                          </IconLink>
                        ) : candidate.suppressionStatus ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            leadingIcon="refresh"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleRestore(candidate.id);
                            }}
                            loading={restoringMessageId === candidate.id}
                            loadingLabel="Restoring..."
                          >
                            Restore
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            leadingIcon="block"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleIgnore(candidate.id);
                            }}
                            loading={ignoringMessageId === candidate.id}
                            loadingLabel="Ignoring..."
                          >
                            Ignore
                          </Button>
                        )}
                      </div>
                    </label>
                  ))}
              </div>

              <div className="mt-3 flex items-center gap-2 text-body-sm text-on-surface-variant">
                <MaterialIcon name="lightbulb" className="text-warning" />
                <span>Select one or more emails to add their content.</span>
              </div>
            </>
          ) : (
            <GmailEmptyState daysBack={daysBack} />
          )}

          {gmailSearch.error ? (
            <div className="mt-4 rounded-lg border border-error/30 bg-error-container px-4 py-3 text-on-error-container">
              {gmailSearch.error instanceof Error ? gmailSearch.error.message : "Gmail scan failed."}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

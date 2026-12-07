import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useMutation } from "@tanstack/react-query";

import {
  ActionGroup,
  AlertMessage,
  Badge,
  Button,
  Drawer,
  IconLink,
  InlineLoadingState,
  Stack,
  SupportingText,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { api } from "../../../lib/api";
import type { JobSearchResult } from "../types";
import { isJobClosed } from "../utils/detect-closed-job";
import { formatJobTitle } from "../utils/parse-job-title";

import { MarkdownContent } from "./markdown-content";

interface JobDetailDrawerProps {
  job: JobSearchResult;
  isOpen: boolean;
  onClose: () => void;
  onAfterClose?: () => void;
  onImportSuccess: () => void;
}

export function JobDetailDrawer({ job, isOpen, onClose, onAfterClose, onImportSuccess }: JobDetailDrawerProps) {
  const [fullDescription, setFullDescription] = useState<string | null>(job.fullDescription);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [parsedTitle, setParsedTitle] = useState<{ jobTitle: string; companyName: string } | null>(null);
  const navigate = useNavigate();

  const {
    mutate: fetchDetails,
    isPending: isFetchingDetails,
    error: detailsError,
  } = useMutation({
    mutationFn: () => api.getJobDetails({ url: job.url }),
    onSuccess: (data) => {
      setFullDescription(data.fullDescription);
      setIsInitialLoad(false);
    },
    onError: () => {
      setIsInitialLoad(false);
    },
  });

  const { mutate: parseTitle } = useMutation({
    mutationFn: () => api.parseJobTitle({ title: job.title }),
    onSuccess: (data) => {
      if (data.jobTitle && data.companyName) {
        setParsedTitle({
          jobTitle: data.jobTitle,
          companyName: data.companyName,
        });
      }
    },
  });

  const handleImport = () => {
    const text = fullDescription || job.snippet;
    navigate("/opportunities/new", {
      state: {
        linkedinUrl: job.url,
        description: text ? [job.title, job.companyName, text].filter(Boolean).join("\n\n") : undefined,
      },
    });
  };

  const handleLoadMore = () => {
    if (!fullDescription) {
      fetchDetails();
    }
  };

  // Auto-fetch full description when drawer opens if we don't have it yet
  useEffect(() => {
    if (isOpen && !fullDescription && !job.snippet) {
      fetchDetails();
    }
  }, [isOpen, fullDescription, job.snippet]);

  // Parse title for better formatting
  useEffect(() => {
    if (isOpen && !parsedTitle) {
      parseTitle();
    }
  }, [isOpen, parsedTitle]);

  const showSkeleton = isInitialLoad && !job.snippet && !fullDescription && isFetchingDetails;
  const displayTitle = formatJobTitle(job.title, job.companyName, parsedTitle);
  const jobIsClosed = isJobClosed(fullDescription);

  return (
    <Drawer
      open={isOpen}
      onClose={onClose}
      onAfterClose={onAfterClose}
      title={displayTitle}
      description={job.companyName}
      footer={
        <ActionGroup>
          <Button leadingIcon="add" onClick={handleImport} disabled={jobIsClosed}>
            {jobIsClosed ? "Job closed" : "Import to pipeline"}
          </Button>
          <IconLink href={job.url} target="_blank" rel="noopener noreferrer">
            View on LinkedIn
          </IconLink>
        </ActionGroup>
      }
    >
      <Stack>
        {jobIsClosed ? (
          <AlertMessage tone="warning" title="This job is no longer accepting applications">
            This position may have been filled or the posting may have expired.
          </AlertMessage>
        ) : null}
        {job.location || job.workModel || job.postedDate ? (
          <ActionGroup>
            {job.location ? <Badge>{job.location}</Badge> : null}
            {job.workModel ? <Badge>{job.workModel}</Badge> : null}
            {job.postedDate ? <Badge>{formatPostedDate(job.postedDate)}</Badge> : null}
          </ActionGroup>
        ) : null}
        {showSkeleton ? (
          <InlineLoadingState label="Loading description" />
        ) : (
          <WorkspacePanel title="Job description">
            <Stack>
              {fullDescription ? (
                <MarkdownContent content={fullDescription} />
              ) : (
                <SupportingText>{job.snippet || "No description available."}</SupportingText>
              )}
              {detailsError ? <AlertMessage tone="error">{detailsError.message}</AlertMessage> : null}
              {!fullDescription ? (
                <ActionGroup>
                  <Button
                    variant="secondary"
                    leadingIcon="description"
                    onClick={handleLoadMore}
                    loading={isFetchingDetails}
                    loadingLabel="Loading description…"
                  >
                    {detailsError ? "Retry description" : "Load full description"}
                  </Button>
                </ActionGroup>
              ) : null}
            </Stack>
          </WorkspacePanel>
        )}
      </Stack>
    </Drawer>
  );
}

function formatPostedDate(date: string): string {
  try {
    const parsed = new Date(date);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Posted today";
    if (diffDays === 1) return "Posted yesterday";
    if (diffDays < 7) return `Posted ${diffDays} days ago`;
    if (diffDays < 30) return `Posted ${Math.floor(diffDays / 7)} weeks ago`;
    return `Posted on ${parsed.toLocaleDateString()}`;
  } catch {
    return `Posted ${date}`;
  }
}

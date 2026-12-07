import { Inline, Stack, Text } from "@interviews-tracker/design-system";

import type { JobSearchResult } from "../types";

import { JobCard } from "./job-card";

interface JobResultsListProps {
  results: JobSearchResult[];
  onJobClick: (job: JobSearchResult) => void;
}

export function JobResultsList({ results, onJobClick }: JobResultsListProps) {
  return (
    <Stack spacing="comfortable">
      <Inline after="comfortable" justify="between">
        <Text as="h2" size="large" weight="medium">
          {results.length} {results.length === 1 ? "job" : "jobs"} found
        </Text>
      </Inline>

      <Stack spacing="normal">
        {results.map((job) => (
          <JobCard key={job.id} job={job} onClick={() => onJobClick(job)} />
        ))}
      </Stack>
    </Stack>
  );
}

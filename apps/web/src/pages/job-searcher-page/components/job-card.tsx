import { ActionGroup, Badge, Button, Stack, TableIdentity } from "@interviews-tracker/design-system";

import { initials } from "../../../lib/format";
import type { JobSearchResult } from "../types";

interface JobCardProps {
  job: JobSearchResult;
  onClick: () => void;
}

export function JobCard({ job, onClick }: JobCardProps) {
  return (
    <Button onClick={onClick} variant="choice" size="content">
      <Stack spacing="compact">
        <TableIdentity
          initials={initials(job.companyName ?? job.title)}
          label={<bdi>{job.title}</bdi>}
          detail={<bdi>{job.companyName}</bdi>}
        />
        <ActionGroup>
          {job.location ? <Badge>{job.location}</Badge> : null}
          {job.workModel ? <Badge>{job.workModel}</Badge> : null}
        </ActionGroup>
      </Stack>
    </Button>
  );
}

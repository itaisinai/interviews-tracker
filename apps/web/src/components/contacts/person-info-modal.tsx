import { useState } from "react";

import {
  ActionGroup,
  Button,
  IconLink,
  Inline,
  JobHistoryTimeline,
  Modal,
  Stack,
  Text,
  WorkspaceAvatar,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { initials } from "../../lib/format";
import type { Person } from "../../lib/types";
import { CompanyLogoAttribution } from "../company-logo/company-logo-attribution";
import { type ResearchExperience, toExperienceTimeline } from "../person-research/research-experience";

type PersonInfoModalProps = {
  person: Person;
  isOpen: boolean;
  onClose: () => void;
  onRefreshResearch?: () => void;
  onMarkAsWrong?: () => void;
  onDelete?: () => void;
  showActions?: {
    refreshResearch?: boolean;
    markAsWrong?: boolean;
    delete?: boolean;
  };
};

export function PersonInfoModal({
  person,
  isOpen,
  onClose,
  onRefreshResearch,
  onMarkAsWrong,
  onDelete,
  showActions = { refreshResearch: true, markAsWrong: true, delete: true },
}: PersonInfoModalProps) {
  const [showAllExperience, setShowAllExperience] = useState(false);
  const hasResearch = Boolean(person.research);
  const experience = Array.isArray(person.research?.experience)
    ? (person.research.experience as ResearchExperience)
    : [];
  const timeline = toExperienceTimeline(experience);
  const current = experience
    .flatMap((entry) =>
      (entry.positions ?? []).map((position) => ({
        position,
        company: entry.company,
      }))
    )
    .find(({ position }) => /present|current/i.test(position.dates ?? ""));
  const companyName = typeof person.company === "string" ? person.company : person.company?.name;
  const subtitle = current ? `${current.position.title} at ${current.company}` : (person.title ?? companyName);
  const count = 3;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={person.name}
      footer={
        <ActionGroup>
          {onRefreshResearch && showActions.refreshResearch ? (
            <Button variant="secondary" leadingIcon="refresh" onClick={onRefreshResearch}>
              {hasResearch ? "Research again" : "Research person"}
            </Button>
          ) : null}
          {hasResearch && onMarkAsWrong && showActions.markAsWrong ? (
            <Button variant="danger" leadingIcon="person_off" onClick={onMarkAsWrong}>
              Wrong person
            </Button>
          ) : null}
          {onDelete && showActions.delete ? (
            <Button variant="danger" leadingIcon="delete" onClick={onDelete}>
              Delete
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Close profile
          </Button>
        </ActionGroup>
      }
    >
      <Stack>
        <Inline wrap>
          <WorkspaceAvatar name={person.name} initials={initials(person.name)} src={person.avatarUrl} />
          {subtitle ? <Text tone="muted">{subtitle}</Text> : null}
          {person.linkedinUrl ? (
            <IconLink href={person.linkedinUrl} target="_blank" rel="noreferrer" title="View LinkedIn Profile">
              LinkedIn profile
            </IconLink>
          ) : null}
        </Inline>
        {person.research?.about ? (
          <WorkspacePanel title="Overview">
            <Text>{person.research.about}</Text>
          </WorkspacePanel>
        ) : null}
        {timeline.length > 0 ? (
          <WorkspacePanel
            title="Experience"
            actions={
              timeline.length > count ? (
                <Button
                  variant="text"
                  trailingIcon={showAllExperience ? "expand_less" : "expand_more"}
                  aria-expanded={showAllExperience}
                  onClick={() => setShowAllExperience(!showAllExperience)}
                >
                  {showAllExperience ? "Show less" : `Show all (${timeline.length})`}
                </Button>
              ) : undefined
            }
          >
            <JobHistoryTimeline companies={showAllExperience ? timeline : timeline.slice(0, count)} />
            {timeline.some((company) => company.companyLogo?.length) ? <CompanyLogoAttribution /> : null}
          </WorkspacePanel>
        ) : null}
        {!hasResearch ? <Text tone="muted">No research yet.</Text> : null}
      </Stack>
    </Modal>
  );
}

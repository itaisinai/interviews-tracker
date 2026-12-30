import { useLayoutEffect, useState } from "react";

import {
  ActionGroup,
  AlertMessage,
  Badge,
  Button,
  Checkbox,
  FormField,
  IconLink,
  Inline,
  InlineLoadingState,
  Input,
  JobHistoryTimeline,
  Modal,
  Stack,
  TableIdentity,
  Text,
  WorkspaceAvatar,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { initials } from "../../lib/format";
import type { PersonResearchResult } from "../../lib/types";
import { CompanyLogoAttribution } from "../company-logo/company-logo-attribution";

import { toExperienceTimeline } from "./research-experience";

type PersonInfo = {
  name: string;
  title?: string | null;
  company?: string | null;
  linkedinUrl?: string | null;
  avatarUrl?: string | null;
};

function Identity({ person }: { person: PersonInfo }) {
  return (
    <Inline wrap>
      <WorkspaceAvatar name={person.name} initials={initials(person.name)} src={person.avatarUrl} />
      <Stack spacing="tight">
        <Text as="h3" size="title" weight="strong">
          {person.name}
        </Text>
        <Text tone="muted">{[person.title, person.company].filter(Boolean).join(" · ")}</Text>
        {person.linkedinUrl ? <IconLink href={person.linkedinUrl}>LinkedIn</IconLink> : null}
      </Stack>
    </Inline>
  );
}

type ConfirmResearchModalProps = {
  isOpen: boolean;
  sessionOpen: boolean;
  onClose: () => void;
  person: PersonInfo;
  onStartResearch: (linkedinUrl: string, saveForLater: boolean) => void;
};

export function ConfirmResearchModal({
  isOpen,
  sessionOpen,
  onClose,
  person,
  onStartResearch,
}: ConfirmResearchModalProps) {
  const [linkedinUrl, setLinkedinUrl] = useState(person.linkedinUrl ?? "");
  const [saveForLater, setSaveForLater] = useState(true);
  const [urlError, setUrlError] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!sessionOpen) return;
    setLinkedinUrl(person.linkedinUrl ?? "");
    setSaveForLater(true);
    setUrlError(null);
  }, [sessionOpen, person.linkedinUrl, person.name]);

  function start() {
    const url = linkedinUrl.trim();
    if (url && !/^https?:\/\/(www\.)?linkedin\.com\//i.test(url)) {
      setUrlError("Please enter a valid LinkedIn profile URL.");
      return;
    }
    setUrlError(null);
    onStartResearch(url, saveForLater);
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Research this person"
      size="md"
      footer={
        <ActionGroup>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button leadingIcon="travel_explore" onClick={start}>
            Start research
          </Button>
        </ActionGroup>
      }
    >
      <Stack>
        <Identity person={person} />
        <Text tone="muted">
          Search public sources for this person’s professional background, current role, education and skills.
        </Text>
        <FormField label="LinkedIn profile URL (optional)" error={urlError ?? undefined}>
          <Input
            type="url"
            value={linkedinUrl}
            onChange={(event) => {
              setLinkedinUrl(event.target.value);
              setUrlError(null);
            }}
            aria-invalid={Boolean(urlError)}
          />
        </FormField>
        <Checkbox
          checked={saveForLater}
          onChange={(event) => setSaveForLater(event.target.checked)}
          label="Save research for later"
          description="View your saved research from the person’s profile."
        />
      </Stack>
    </Modal>
  );
}

export function LoadingResearchModal({ isOpen }: { isOpen: boolean }) {
  return (
    <Modal isOpen={isOpen} onClose={() => {}} title="Researching person" size="sm">
      <InlineLoadingState label="Searching public sources" />
    </Modal>
  );
}

type ReviewModalProps = {
  isOpen: boolean;
  onClose: () => void;
  result: PersonResearchResult;
  saveForLater: boolean;
  onDiscard: () => void;
  onSave: () => void;
  onMarkWrong?: () => void;
  isSaving: boolean;
};

export function ReviewResearchModal({
  isOpen,
  onClose,
  result,
  saveForLater,
  onDiscard,
  onSave,
  onMarkWrong,
  isSaving,
}: ReviewModalProps) {
  const { person, research } = result;
  const [showAllExperience, setShowAllExperience] = useState(false);
  const [showAllEducation, setShowAllEducation] = useState(false);
  const experience = toExperienceTimeline(research.experience ?? []);
  const education = research.education ?? [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Review research result"
      size="lg"
      footer={
        <ActionGroup>
          {onMarkWrong ? (
            <Button variant="danger" leadingIcon="person_remove" onClick={onMarkWrong}>
              Wrong person
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onDiscard}>
            Discard
          </Button>
          <Button leadingIcon="save" loading={isSaving} loadingLabel="Saving…" onClick={onSave}>
            {saveForLater ? "Save research" : "Done"}
          </Button>
        </ActionGroup>
      }
    >
      <Stack>
        <Identity person={person} />
        {research.about ? (
          <WorkspacePanel title="About">
            <Text>{research.about}</Text>
          </WorkspacePanel>
        ) : null}
        {experience.length ? (
          <WorkspacePanel
            title="Experience"
            actions={
              experience.length > 2 ? (
                <Button
                  variant="text"
                  aria-expanded={showAllExperience}
                  trailingIcon={showAllExperience ? "expand_less" : "expand_more"}
                  onClick={() => setShowAllExperience(!showAllExperience)}
                >
                  {showAllExperience ? "Show less" : `Show ${experience.length - 2} more`}
                </Button>
              ) : undefined
            }
          >
            <JobHistoryTimeline companies={showAllExperience ? experience : experience.slice(0, 2)} />
            {experience.some((company) => company.companyLogo?.length) ? <CompanyLogoAttribution /> : null}
          </WorkspacePanel>
        ) : null}
        {education.length ? (
          <WorkspacePanel
            title="Education"
            actions={
              education.length > 2 ? (
                <Button
                  variant="text"
                  aria-expanded={showAllEducation}
                  trailingIcon={showAllEducation ? "expand_less" : "expand_more"}
                  onClick={() => setShowAllEducation(!showAllEducation)}
                >
                  {showAllEducation ? "Show less" : `Show ${education.length - 2} more`}
                </Button>
              ) : undefined
            }
          >
            <Stack spacing="normal">
              {(showAllEducation ? education : education.slice(0, 2)).map((entry, index) => (
                <TableIdentity
                  key={index}
                  initials={initials(entry.institution)}
                  label={entry.institution}
                  detail={[entry.degree, entry.dates].filter(Boolean).join(" · ")}
                />
              ))}
            </Stack>
          </WorkspacePanel>
        ) : null}
        {research.skills?.length ? (
          <WorkspacePanel title="Skills">
            <ActionGroup>
              {research.skills.slice(0, 20).map((skill, index) => (
                <Badge key={index}>{skill}</Badge>
              ))}
              {research.skills.length > 20 ? <Badge>+{research.skills.length - 20} more</Badge> : null}
            </ActionGroup>
          </WorkspacePanel>
        ) : null}
        {research.sources?.length ? (
          <WorkspacePanel title="Sources">
            <Stack spacing="tight">
              {research.sources.map((source, index) => (
                <IconLink key={index} href={source.url}>
                  {source.label}
                </IconLink>
              ))}
            </Stack>
          </WorkspacePanel>
        ) : null}
      </Stack>
    </Modal>
  );
}

type ErrorModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onRetry: () => void;
  message?: string;
};

export function ResearchErrorModal({ isOpen, onClose, onRetry, message }: ErrorModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Research failed"
      size="sm"
      footer={
        <ActionGroup>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button leadingIcon="refresh" onClick={onRetry}>
            Try again
          </Button>
        </ActionGroup>
      }
    >
      <AlertMessage tone="error">{message ?? "Try again or add a LinkedIn profile URL."}</AlertMessage>
    </Modal>
  );
}

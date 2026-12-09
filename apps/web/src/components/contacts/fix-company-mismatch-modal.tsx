import { AlertMessage, Button, DetailList, IconLink, Modal, Stack, Text } from "@interviews-tracker/design-system";

import { getResearchedCompanyName } from "../../lib/person-utils";
import type { Person } from "../../lib/types";

type FixCompanyMismatchModalProps = {
  isOpen: boolean;
  onClose: () => void;
  person: Person;
  opportunityCompanyName: string;
  onAutoRefresh: () => void;
  onManualUpdate: () => void;
};

export function FixCompanyMismatchModal({
  isOpen,
  onClose,
  person,
  opportunityCompanyName,
  onAutoRefresh,
  onManualUpdate,
}: FixCompanyMismatchModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title="Company Mismatch Detected"
      footer={
        <Button onClick={onClose} variant="ghost">
          Cancel
        </Button>
      }
    >
      <Stack>
        <AlertMessage tone="warning" title="LinkedIn profile shows different company">
          <DetailList
            items={[
              { label: "LinkedIn", value: getResearchedCompanyName(person) },
              { label: "Opportunity", value: opportunityCompanyName },
            ]}
          />
        </AlertMessage>
        {person.linkedinUrl ? (
          <DetailList
            items={[
              { label: "LinkedIn Profile", value: <IconLink href={person.linkedinUrl}>{person.linkedinUrl}</IconLink> },
            ]}
          />
        ) : null}
        <Stack spacing="tight">
          <Text as="h3" weight="strong">
            How would you like to fix this?
          </Text>
          <Text size="detail" tone="muted">
            Choose how to update {person.name}'s current job information.
          </Text>
        </Stack>
        <Button
          onClick={() => {
            onAutoRefresh();
            onClose();
          }}
          variant="choice"
          size="content"
          leadingIcon="refresh"
          trailingIcon="arrow_forward"
        >
          <span>
            <Text as="span" weight="strong">
              Auto-refresh from LinkedIn
            </Text>
            <br />
            <Text as="span" size="detail" tone="muted">
              Automatically fetch latest data from their LinkedIn profile
            </Text>
          </span>
        </Button>
        <Button
          onClick={() => {
            onManualUpdate();
            onClose();
          }}
          variant="list-row"
          size="content"
          leadingIcon="edit"
          trailingIcon="arrow_forward"
        >
          <span>
            <Text as="span" weight="strong">
              Manually update current job
            </Text>
            <br />
            <Text as="span" size="detail" tone="muted">
              Paste job description text to update their timeline
            </Text>
          </span>
        </Button>
      </Stack>
    </Modal>
  );
}

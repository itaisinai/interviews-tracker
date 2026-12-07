import { useLayoutEffect, useState } from "react";

import {
  AlertMessage,
  Button,
  FormField,
  IconLink,
  Inline,
  Modal,
  Stack,
  Text,
  Textarea,
} from "@interviews-tracker/design-system";

import type { Person } from "../../lib/types";

type ManualJobUpdateModalProps = {
  isOpen: boolean;
  onClose: () => void;
  person: Person;
  opportunityCompanyName: string;
  onSubmit: (jobDescription: string) => void;
  isLoading?: boolean;
};

export function ManualJobUpdateModal({
  isOpen,
  onClose,
  person,
  opportunityCompanyName,
  onSubmit,
  isLoading,
}: ManualJobUpdateModalProps) {
  const [jobDescription, setJobDescription] = useState("");

  useLayoutEffect(() => {
    if (isOpen) setJobDescription("");
  }, [isOpen, person.slug]);

  const handleSubmit = () => {
    if (jobDescription.trim()) {
      onSubmit(jobDescription.trim());
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Update Current Job"
      footer={
        <Inline wrap justify="end">
          <Button onClick={onClose} variant="ghost" disabled={isLoading}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!jobDescription.trim()}
            loading={isLoading}
            loadingLabel="Parsing..."
            variant="primary"
            leadingIcon="check"
          >
            Parse & Review
          </Button>
        </Inline>
      }
    >
      <Stack>
        <Text tone="muted">
          Paste the current job description from their LinkedIn profile. This will be parsed to extract the current
          position details.
        </Text>
        {person.linkedinUrl ? <IconLink href={person.linkedinUrl}>Open LinkedIn Profile</IconLink> : null}
        <AlertMessage title="Tip">
          Copy the current position section from their LinkedIn profile. Include the company name, job title, start
          date, and any description.
        </AlertMessage>
        <FormField
          label="Current Job Description *"
          hint="The AI will extract the job title, company name, start date, and description from this text."
        >
          <Textarea
            value={jobDescription}
            onChange={(event) => setJobDescription(event.target.value)}
            placeholder={`Example:\n\nSoftware Engineer at ${opportunityCompanyName}\nMar 2024 - Present\n\nBuilding scalable web applications...`}
            long
            required
            disabled={isLoading}
          />
        </FormField>
      </Stack>
    </Modal>
  );
}

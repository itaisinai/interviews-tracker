import {
  AlertMessage,
  Button,
  type CompanyExperience,
  DiffReviewRow,
  Inline,
  JobHistoryTimeline,
  Modal,
  Stack,
  Text,
} from "@interviews-tracker/design-system";

type ReviewJobTimelineModalProps = {
  isOpen: boolean;
  onClose: () => void;
  personName: string;
  currentTimeline: Array<{
    company: string;
    companyUrl?: string;
    totalDuration?: string;
    positions: Array<{
      title: string;
      dates?: string;
      duration?: string;
      description?: string;
    }>;
  }>;
  updatedTimeline: Array<{
    company: string;
    companyUrl?: string;
    totalDuration?: string;
    positions: Array<{
      title: string;
      dates?: string;
      duration?: string;
      description?: string;
    }>;
  }>;
  onApply: () => void;
  isApplying?: boolean;
};

export function ReviewJobTimelineModal({
  isOpen,
  onClose,
  personName,
  currentTimeline,
  updatedTimeline,
  onApply,
  isApplying,
}: ReviewJobTimelineModalProps) {
  // Transform to CompanyExperience format for JobHistoryTimeline
  const transformToCompanyExperience = (timeline: typeof updatedTimeline): CompanyExperience[] => {
    return timeline.map((exp) => {
      const positions = exp.positions.map((pos) => {
        const [startDate = "", endDate = ""] = (pos.dates || "").split(" - ");
        return {
          title: pos.title,
          startDate: startDate.trim(),
          endDate: endDate.trim() || "Present",
          duration: pos.duration || "",
          description: pos.description,
        };
      });

      return {
        companyName: exp.company,
        companyUrl: exp.companyUrl,
        totalDuration: exp.totalDuration || "",
        positions,
      };
    });
  };

  const updatedExperience = transformToCompanyExperience(updatedTimeline);

  // Detect changes for highlighting
  const hasChanges = JSON.stringify(currentTimeline) !== JSON.stringify(updatedTimeline);
  const newCompany = updatedTimeline[0];
  const isNewJob = !currentTimeline.some((exp) => exp.company === newCompany?.company);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Review Timeline Changes"
      footer={
        <Inline wrap>
          <Button onClick={onClose} variant="ghost" disabled={isApplying}>
            Discard
          </Button>
          <Button
            onClick={onApply}
            variant="primary"
            loading={isApplying}
            loadingLabel="Applying..."
            leadingIcon="check"
          >
            Apply Changes
          </Button>
        </Inline>
      }
    >
      <Stack>
        <AlertMessage title={`Review the updated job timeline for ${personName}`}>
          {isNewJob ? "A new current position has been added." : "The existing timeline has been updated."} Check the
          changes below and apply if everything looks correct.
        </AlertMessage>
        {hasChanges ? (
          <Stack spacing="normal">
            <Text as="h3" size="label" weight="strong">
              Changes Summary
            </Text>
            {isNewJob && newCompany ? (
              <AlertMessage tone="success" title="New current position added">
                {newCompany.positions[0]?.title} at {newCompany.company}
                <Text size="caption" tone="muted">
                  {newCompany.positions[0]?.dates}
                </Text>
              </AlertMessage>
            ) : null}
            {currentTimeline.map((oldExperience) => {
              const oldPosition = oldExperience.positions.find((position) => position.dates?.includes("Present"));
              const newExperience = updatedTimeline.find((experience) => experience.company === oldExperience.company);
              const newPosition = newExperience?.positions.find((position) => position.title === oldPosition?.title);
              if (!oldPosition || !newPosition || oldPosition.dates === newPosition.dates) return null;

              return (
                <DiffReviewRow
                  key={`${oldExperience.company}-${oldPosition.title}`}
                  label={`Previous position end date adjusted · ${oldPosition.title} at ${oldExperience.company}`}
                  currentValue={oldPosition.dates}
                  newValue={newPosition.dates}
                  isChanged
                />
              );
            })}
          </Stack>
        ) : null}
        <Stack spacing="normal">
          <Text as="h3" size="label" weight="strong">
            Updated Timeline
          </Text>
          <JobHistoryTimeline companies={updatedExperience} />
        </Stack>
      </Stack>
    </Modal>
  );
}

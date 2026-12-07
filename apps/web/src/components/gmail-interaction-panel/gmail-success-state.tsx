import { ActionGroup, Button, Stack, StatusPanel } from "@interviews-tracker/design-system";

type GmailSuccessStateProps = {
  attached: boolean;
  onViewInteraction?: () => void;
  onImportAnother: () => void;
};

export function GmailSuccessState({ attached, onViewInteraction, onImportAnother }: GmailSuccessStateProps) {
  return (
    <Stack>
      <StatusPanel
        title={attached ? "Email attached" : "Interaction created"}
        description="The Gmail message is linked to this interaction."
        action={
          <ActionGroup>
            {onViewInteraction ? (
              <Button leadingIcon="open_in_new" onClick={onViewInteraction}>
                Open interaction
              </Button>
            ) : null}
            <Button variant="secondary" leadingIcon="search" onClick={onImportAnother}>
              Import another
            </Button>
          </ActionGroup>
        }
      />
    </Stack>
  );
}

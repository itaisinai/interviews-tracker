import type { UseMutationResult } from "@tanstack/react-query";

import { Button, StatusPanel } from "@interviews-tracker/design-system";

interface GmailConnectPromptProps {
  gmailConnect: UseMutationResult<{ authUrl: string }, Error, void>;
}

export function GmailConnectPrompt({ gmailConnect }: GmailConnectPromptProps) {
  return (
    <StatusPanel
      title="Connect your Gmail account"
      action={
        <Button
          variant="primary"
          loading={gmailConnect.isPending}
          loadingLabel="Connecting..."
          leadingIcon="link"
          onClick={() => gmailConnect.mutate()}
        >
          Connect Gmail
        </Button>
      }
    />
  );
}

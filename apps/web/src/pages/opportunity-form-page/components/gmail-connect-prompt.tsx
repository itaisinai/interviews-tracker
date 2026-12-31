import { Button, StatusPanel } from "@interviews-tracker/design-system";

import { useGmailConnect } from "../../../components/gmail-connect-provider";

export function GmailConnectPrompt() {
  const { connect, opening } = useGmailConnect();
  return (
    <StatusPanel
      title="Connect your Gmail account"
      action={
        <Button variant="primary" loading={opening} loadingLabel="Connecting..." leadingIcon="link" onClick={connect}>
          Connect Gmail
        </Button>
      }
    />
  );
}

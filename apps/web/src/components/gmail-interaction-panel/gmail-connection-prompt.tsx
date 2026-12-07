import { AlertMessage, Button, MaterialIcon, Stack, WorkspacePanel } from "@interviews-tracker/design-system";

type GmailConnectionPromptProps = {
  configured: boolean;
  flowState: string;
  shouldReconnect: boolean;
  error: string | null;
  needsReconnect: boolean;
  onConnect: () => void;
};

/**
 * Gmail connection prompt UI - shows when not connected
 */
export function GmailConnectionPrompt({
  configured,
  flowState,
  shouldReconnect,
  error,
  needsReconnect,
  onConnect,
}: GmailConnectionPromptProps) {
  return (
    <WorkspacePanel title="Connect Gmail" actions={<MaterialIcon name="mail" tone="muted" />}>
      <Stack>
        <AlertMessage>Import interactions directly from your Gmail calendar invites and emails.</AlertMessage>
        {!configured ? (
          <AlertMessage tone="error">Gmail OAuth is not configured on this environment.</AlertMessage>
        ) : (
          <Button
            variant="primary"
            loading={flowState === "connecting_gmail"}
            loadingLabel="Connecting..."
            onClick={onConnect}
          >
            <MaterialIcon name="link" size={16} />
            {shouldReconnect ? "Reconnect Gmail" : "Connect Gmail"}
          </Button>
        )}

        {error && flowState === "failed" && (
          <AlertMessage tone="error" title="Connection failed">
            {error}
            {needsReconnect && (
              <Button variant="danger" loading={false} onClick={onConnect}>
                Reconnect Gmail
              </Button>
            )}
          </AlertMessage>
        )}
      </Stack>
    </WorkspacePanel>
  );
}

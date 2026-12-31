import { useQuery } from "@tanstack/react-query";

import { Button, type WorkspaceNotice } from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import { useGmailConnect } from "../gmail-connect-provider";

/** The workspace notice for an expired Gmail connection. Nothing is shown in any other state. */
export function useGmailReconnectNotice(): WorkspaceNotice | undefined {
  const { data: status } = useQuery({
    queryKey: ["gmail-status"],
    queryFn: api.gmailStatus,
    refetchOnWindowFocus: true,
  });
  const { connect, opening, completing } = useGmailConnect();

  if (!status?.configured || !status.needsReconnect) return undefined;

  const button = { variant: "warning", loading: opening || completing, onClick: connect } as const;
  return {
    icon: "link_off",
    message: "Gmail is disconnected",
    action: (
      <Button {...button} leadingIcon="link_off" loadingLabel={completing ? "Connecting…" : "Opening Google…"}>
        Reconnect Gmail
      </Button>
    ),
    compactAction: (
      <Button
        {...button}
        aria-label={button.loading ? undefined : "Reconnect Gmail"}
        loadingLabel={completing ? "Connecting…" : "Opening…"}
      >
        Reconnect
      </Button>
    ),
  };
}

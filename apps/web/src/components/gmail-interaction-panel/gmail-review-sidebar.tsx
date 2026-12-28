import { AlertMessage, Badge, DetailList, Stack, Text, WorkspacePanel } from "@interviews-tracker/design-system";

import { formatTimestamp } from "../../lib/format";
import type { GmailEmailExtractionAnalysis, GmailStructuredEmail } from "../../lib/types";

type GmailReviewSidebarProps = {
  selectedEmail: GmailStructuredEmail;
  analysis: GmailEmailExtractionAnalysis | null;
  confidencePercent: number;
};

export function GmailReviewSidebar({ selectedEmail, analysis, confidencePercent }: GmailReviewSidebarProps) {
  return (
    <WorkspacePanel title="Source email">
      <Stack>
        <Text weight="strong">
          <bdi>{selectedEmail.subject}</bdi>
        </Text>
        <DetailList
          items={[
            { label: "From", value: <bdi>{selectedEmail.fromRaw}</bdi> },
            { label: "Received", value: <bdi>{formatTimestamp(selectedEmail.internalDate)}</bdi> },
            {
              label: "Confidence",
              value: (
                <Badge tone={confidencePercent >= 90 ? "green" : confidencePercent >= 70 ? "warning" : "muted"}>
                  {confidencePercent}%
                </Badge>
              ),
            },
          ]}
        />
        {selectedEmail.snippet ? <Text tone="muted">{selectedEmail.snippet}</Text> : null}
        <AlertMessage title="Extraction source">
          {analysis?.dateSource === "calendar"
            ? "Calendar invite"
            : analysis?.dateSource === "text"
              ? "Email text"
              : "Email metadata"}
        </AlertMessage>
      </Stack>
    </WorkspacePanel>
  );
}

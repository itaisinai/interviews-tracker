import { StatusPanel } from "@interviews-tracker/design-system";

interface GmailEmptyStateProps {
  daysBack?: number;
}

export function GmailEmptyState({ daysBack = 7 }: GmailEmptyStateProps) {
  // Format the time range dynamically
  const timeRange = (() => {
    if (daysBack === 1) return "1 day";
    if (daysBack < 30) return `${daysBack} days`;
    if (daysBack === 30) return "1 month";
    if (daysBack < 60) return `${daysBack} days`;
    if (daysBack < 90) return "2 months";
    if (daysBack < 120) return "3 months";
    if (daysBack < 150) return "4 months";
    if (daysBack < 180) return "5 months";
    if (daysBack < 210) return "6 months";
    if (daysBack < 240) return "7 months";
    if (daysBack < 270) return "8 months";
    if (daysBack < 300) return "9 months";
    if (daysBack < 330) return "10 months";
    if (daysBack < 360) return "11 months";
    return "1 year";
  })();

  return (
    <StatusPanel title="No emails found" description={`No job opportunity emails found in the last ${timeRange}.`} />
  );
}

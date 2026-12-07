import { ProcessStateCard, ProcessSteps, Stack } from "@interviews-tracker/design-system";

type GmailAiSearchProps = {
  companyName: string;
  stage: "searching" | "matching" | "found" | "parsing";
  progress: number;
};

export function GmailAiSearch({ companyName, stage, progress }: GmailAiSearchProps) {
  return (
    <Stack>
      <ProcessStateCard
        title="Gmail import"
        message={stage === "found" ? "Preparing changes for review..." : "Finding information in Gmail..."}
        progress={progress}
        tone={stage === "found" ? "success" : "busy"}
      />
      <ProcessSteps
        steps={[
          { label: `Searching Gmail for ${companyName}`, status: stage === "searching" ? "active" : "done" },
          {
            label: "Finding most relevant email",
            status: stage === "searching" ? "pending" : stage === "matching" ? "active" : "done",
          },
          {
            label: "Extracting interaction details",
            status: stage === "searching" || stage === "matching" ? "pending" : stage === "parsing" ? "active" : "done",
          },
        ]}
      />
    </Stack>
  );
}

import {
  AlertMessage,
  ProcessStateCard,
  ProcessSteps,
  type ProcessStepState,
  Stack,
} from "@interviews-tracker/design-system";

import {
  companyResearchRunMeta,
  type CompanyResearchRunState,
  companyResearchStepMessages,
} from "../../lib/company-research";

type CompanyResearchProgressProps = {
  runState: CompanyResearchRunState;
  stageIndex: number;
  progress: number;
  currentStep: string;
  error: string | null;
};

export function CompanyResearchProgress({
  runState,
  stageIndex,
  progress,
  currentStep,
  error,
}: CompanyResearchProgressProps) {
  const meta = companyResearchRunMeta[runState];
  const steps = companyResearchStepMessages.map((label, index) => {
    let status: ProcessStepState = "pending";
    if (runState === "failed" && index <= stageIndex) status = "error";
    else if (runState === "completed" || (runState !== "failed" && index < stageIndex)) status = "done";
    else if (runState !== "failed" && index === stageIndex) status = "active";
    return { label, status };
  });

  return (
    <Stack>
      <ProcessStateCard
        title="Research run"
        message={meta.label}
        description={runState === "completed" ? meta.description : `${meta.description} Current step: ${currentStep}`}
        progress={progress}
        tone={meta.tone}
      />
      <ProcessSteps steps={steps} />
      {error ? <AlertMessage tone="error">{error}</AlertMessage> : null}
    </Stack>
  );
}

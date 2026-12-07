import { useEffect, useMemo, useRef, useState } from "react";

import { useQueryClient } from "@tanstack/react-query";

import {
  Button,
  Inline,
  Input,
  MaterialIcon,
  RecordIcon,
  Stack,
  Text,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import { type CompanyResearchRunState, companyResearchStepMessages } from "../../lib/company-research";
import type { CompanyResearchExistingData, CompanyResearchResult } from "../../lib/types";

import { Field, splitListInput } from "./company-research-fields";
import { CompanyResearchProgress } from "./company-research-progress";
import { CompanyResearchReview } from "./company-research-review";

type CompanyResearchPanelProps = {
  companySlugOrId: string;
  companyName: string;
  roleTitle?: string | null;
  knownContext?: string | null;
  existingCompanyData?: CompanyResearchExistingData | null;
  targetOpportunitySlug?: string | null;
  onSaved?: (research: CompanyResearchResult, newSlug?: string) => void;
};

export type EditableResearchField = keyof Pick<
  CompanyResearchResult,
  | "companyName"
  | "companySearchName"
  | "linkedinUrl"
  | "funding"
  | "totalRaised"
  | "latestRound"
  | "investmentRounds"
  | "employees"
  | "location"
  | "customersTraction"
  | "companyDescription"
  | "productDescription"
>;

export type EditableResearchListField = keyof Pick<
  CompanyResearchResult,
  "investors" | "domains" | "sourceUrls" | "rawImportantNotes"
>;

export function CompanyResearchPanel({
  companySlugOrId,
  companyName,
  roleTitle,
  knownContext,
  existingCompanyData,
  targetOpportunitySlug,
  onSaved,
}: CompanyResearchPanelProps) {
  const queryClient = useQueryClient();
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [runState, setRunState] = useState<CompanyResearchRunState>("idle");
  const [stageIndex, setStageIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [research, setResearch] = useState<CompanyResearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [editingField, setEditingField] = useState<string | null>(null);
  const activeRunIdRef = useRef(0);

  const isRunning = runState === "searching_web" || runState === "reading_sources" || runState === "extracting_facts";
  const currentStep = useMemo(
    () =>
      companyResearchStepMessages[Math.min(stageIndex, companyResearchStepMessages.length - 1)] ??
      companyResearchStepMessages[0],
    [stageIndex]
  );
  const actionLabel = research ? "Research again" : "Research company";

  useEffect(() => {
    return () => {
      activeRunIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const timer = window.setInterval(() => {
      setProgress((value) => {
        if (value < 60) return Math.min(value + 2.5, 60);
        if (value < 88) return Math.min(value + 1.25, 88);
        return value;
      });
    }, 250);

    return () => window.clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    if (runState === "completed") {
      setProgress(100);
      return;
    }

    if (runState === "failed") {
      setProgress(100);
      return;
    }

    if (runState === "idle") {
      setProgress(0);
    }
  }, [runState]);

  async function runResearch() {
    const runId = activeRunIdRef.current + 1;
    activeRunIdRef.current = runId;
    setError(null);
    setSaveError(null);
    setSaveMessage(null);
    setResearch(null);
    setStageIndex(0);
    setRunState("searching_web");
    setProgress(8);

    const stageTimers = [
      window.setTimeout(() => {
        if (activeRunIdRef.current === runId) setStageIndex(1);
      }, 180),
      window.setTimeout(() => {
        if (activeRunIdRef.current === runId) setStageIndex(2);
      }, 700),
      window.setTimeout(() => {
        if (activeRunIdRef.current === runId) setStageIndex(3);
      }, 1300),
    ];

    try {
      const response = await api.researchCompany(companySlugOrId, {
        companyName,
        roleTitle: roleTitle ?? null,
        knownContext: knownContext ?? null,
        linkedinUrl: linkedinUrl.trim() || null,
        existingCompanyData: existingCompanyData ?? null,
        forceResearch: true,
      });

      stageTimers.forEach((timer) => window.clearTimeout(timer));
      if (activeRunIdRef.current !== runId) {
        return;
      }
      setResearch(response.research);
      setStageIndex(4);
      setRunState("completed");
    } catch (caughtError) {
      stageTimers.forEach((timer) => window.clearTimeout(timer));
      if (activeRunIdRef.current !== runId) {
        return;
      }
      setError(caughtError instanceof Error ? caughtError.message : "Company research failed");
      setRunState("failed");
    }
  }

  async function saveResearch() {
    if (!research) {
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    try {
      const response = await api.applyCompanyResearch(companySlugOrId, {
        targetOpportunitySlug: targetOpportunitySlug ?? null,
        research,
      });

      setSaveMessage(
        `Saved to ${response.updatedOpportunities} opportunity${response.updatedOpportunities === 1 ? "" : " records"}.`
      );

      // If slug changed, pass it to parent to handle navigation
      const slugChanged = response.company.slug !== companySlugOrId;
      const queryKeyToInvalidate = slugChanged ? response.company.slug : companySlugOrId;

      void queryClient.invalidateQueries({
        queryKey: ["company", queryKeyToInvalidate],
      });
      void queryClient.invalidateQueries({ queryKey: ["companies"] });
      void queryClient.invalidateQueries({ queryKey: ["opportunities"] });
      if (targetOpportunitySlug) {
        void queryClient.invalidateQueries({
          queryKey: ["opportunity", targetOpportunitySlug],
        });
      }
      onSaved?.(research, slugChanged ? response.company.slug : undefined);
    } catch (caughtError) {
      setSaveError(caughtError instanceof Error ? caughtError.message : "Unable to save research");
    } finally {
      setIsSaving(false);
    }
  }

  function cancelResearch() {
    setResearch(null);
    setError(null);
    setSaveError(null);
    setSaveMessage(null);
    setEditingField(null);
    setStageIndex(0);
    setRunState("idle");
    setProgress(0);
  }

  function updateResearchField(field: EditableResearchField, value: string | null) {
    setResearch((current) => (current ? { ...current, [field]: value } : current));
  }

  function updateResearchListField(field: EditableResearchListField, value: string) {
    setResearch((current) => (current ? { ...current, [field]: splitListInput(value) } : current));
  }

  function updateResearchRoundsCount(value: string | null) {
    setResearch((current) => {
      if (!current) {
        return current;
      }

      const parsed = value ? Number.parseInt(value, 10) : Number.NaN;
      return {
        ...current,
        roundsCount: Number.isNaN(parsed) ? null : parsed,
      };
    });
  }

  return (
    <WorkspacePanel>
      <Stack>
        <Inline wrap alignment="start" justify="between" spacing="roomy">
          <Stack spacing="normal">
            <Inline spacing="normal">
              <RecordIcon tone="info">
                <MaterialIcon name="travel_explore" />
              </RecordIcon>
              <div>
                <Text size="label" tone="muted">
                  Company research
                </Text>
                <Text as="h3" size="title" weight="strong">
                  {companyName}
                </Text>
              </div>
            </Inline>
            <Text tone="muted">
              {research
                ? "Review the extracted company research before saving it to the CRM."
                : "Searches public sources to fill in missing company facts such as funding, investors, size, location, and traction."}
            </Text>
            <Field label="LinkedIn URL">
              <Input
                value={linkedinUrl}
                onChange={(event) => setLinkedinUrl(event.target.value)}
                placeholder="https://www.linkedin.com/company/..."
              />
            </Field>
          </Stack>
          <Inline wrap spacing="normal">
            <Button variant="primary" onClick={() => void runResearch()} disabled={isRunning || isSaving}>
              <MaterialIcon name="travel_explore" />
              {isRunning ? "Researching..." : actionLabel}
            </Button>
            {research ? (
              <Button variant="secondary" onClick={() => void runResearch()} disabled={isRunning || isSaving}>
                <MaterialIcon name="refresh" />
                Research again
              </Button>
            ) : null}
          </Inline>
        </Inline>

        {runState !== "idle" ? (
          <CompanyResearchProgress
            runState={runState}
            stageIndex={stageIndex}
            progress={progress}
            currentStep={currentStep}
            error={error}
          />
        ) : null}

        {research ? (
          <CompanyResearchReview
            companyName={companyName}
            existingCompanyData={existingCompanyData}
            research={research}
            editingField={editingField}
            isSaving={isSaving}
            saveMessage={saveMessage}
            saveError={saveError}
            onCancel={cancelResearch}
            onSave={() => void saveResearch()}
            onEditField={setEditingField}
            onUpdateField={updateResearchField}
            onUpdateListField={updateResearchListField}
            onUpdateRoundsCount={updateResearchRoundsCount}
          />
        ) : null}
      </Stack>
    </WorkspacePanel>
  );
}

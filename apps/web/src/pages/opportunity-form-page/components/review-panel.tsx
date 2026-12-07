import {
  ActionGroup,
  AlertMessage,
  Badge,
  ContentList,
  EditableText,
  FormGrid,
  Inline,
  PanelGrid,
  Stack,
  SupportingText,
  Surface,
  Text,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { ParserLoadingState } from "../../../components/parser-loading-state/parser-loading-state";
import { labelForJobStatus, labelForPipelineType } from "../../../lib/enum-labels";
import type { ParserRunState } from "../../../lib/parser-run";
import type { Option, PipelineType } from "../../../lib/types";
import type { ParsedJobDescription, SourceMode } from "../types";
import { normalizeJobStatus } from "../utils";

import { ValueRow } from "./value-row";

interface ReviewPanelProps {
  sourceMode: SourceMode;
  isBusy: boolean;
  runState: ParserRunState;
  statusMessage: string;
  progress: number;
  runError: string | null;
  createError: Error | null;
  parseResult: ParsedJobDescription | null;
  companySizeOption: Option | null;
  companyStageOption: Option | null;
  workModelOption: Option | null;
  parsedDomains: string[];
  onUpdateParseResult: (updates: Partial<ParsedJobDescription>) => void;
}

export function ReviewPanel({
  sourceMode,
  isBusy,
  runState,
  statusMessage,
  progress,
  runError,
  createError,
  parseResult,
  companySizeOption,
  companyStageOption,
  workModelOption,
  parsedDomains,
  onUpdateParseResult,
}: ReviewPanelProps) {
  const pipelineType = (parseResult?.pipelineType ?? "POTENTIAL") as PipelineType;

  return (
    <WorkspacePanel title="Review">
      <Stack>
        {isBusy && runState !== "idle" ? (
          <ParserLoadingState state={runState} message={statusMessage} progress={progress} />
        ) : null}
        {runError ? (
          <AlertMessage title="Parsing failed" tone="error">
            {runError}
          </AlertMessage>
        ) : null}
        {createError ? (
          <AlertMessage title="Save failed" tone="error">
            {createError.message}
          </AlertMessage>
        ) : null}
        {/* Parsed Result */}
        {parseResult ? (
          <>
            <ActionGroup>
              <Badge tone="green">{labelForPipelineType(pipelineType)}</Badge>
              <Badge>{labelForJobStatus(normalizeJobStatus(parseResult.status))}</Badge>
            </ActionGroup>
            {(!parseResult.companyName?.trim() || !parseResult.roleTitle?.trim()) && (
              <AlertMessage tone="warning">A company name and role title are required.</AlertMessage>
            )}
            <PanelGrid>
              <ValueRow
                label="Company"
                value={
                  <EditableText
                    label="Company"
                    value={parseResult.companyName ?? ""}
                    onSave={(companyName) => onUpdateParseResult({ companyName })}
                  />
                }
              />
              <ValueRow
                label="Product / Division"
                value={
                  <EditableText
                    label="Product / Division"
                    value={parseResult.product ?? ""}
                    allowEmpty
                    onSave={(product) => onUpdateParseResult({ product: product || null })}
                  />
                }
              />
              <ValueRow
                label="Role"
                value={
                  <EditableText
                    label="Role"
                    value={parseResult.roleTitle ?? ""}
                    onSave={(roleTitle) => onUpdateParseResult({ roleTitle })}
                  />
                }
              />
              <ValueRow label="Status" value={labelForJobStatus(normalizeJobStatus(parseResult.status))} />
              {(companySizeOption?.label || parseResult.company.employees) && (
                <ValueRow
                  label="Company size"
                  value={companySizeOption?.label ?? parseResult.company.employees ?? "-"}
                />
              )}
              {(companyStageOption?.label || parseResult.company.stage) && (
                <ValueRow label="Stage" value={companyStageOption?.label ?? parseResult.company.stage ?? "-"} />
              )}
              {(workModelOption?.label || parseResult.company.workModel) && (
                <ValueRow label="Work model" value={workModelOption?.label ?? parseResult.company.workModel ?? "-"} />
              )}
              {parseResult.company.location && <ValueRow label="Location" value={parseResult.company.location} />}
              {parseResult.process.knownContact && (
                <ValueRow label="Known contact" value={parseResult.process.knownContact} />
              )}
              {parseResult.process.suggestedNextStep && (
                <ValueRow label="Next step" value={parseResult.process.suggestedNextStep} />
              )}
              {parseResult.company.companyDescription && (
                <ValueRow label="Company description" value={parseResult.company.companyDescription} />
              )}
              {parseResult.company.productDescription && (
                <ValueRow label="Product description" value={parseResult.company.productDescription} />
              )}
            </PanelGrid>
            {parsedDomains.length > 0 && (
              <Stack before="comfortable" spacing="tight">
                <Text size="label" tone="muted">
                  Domains
                </Text>
                <Inline before="compact" wrap alignment="start">
                  {parsedDomains.map((domain) => (
                    <Badge key={domain}>{domain}</Badge>
                  ))}
                </Inline>
              </Stack>
            )}
            {(parseResult.role.techStack.length > 0 ||
              parseResult.role.backendFrontendSplit ||
              parseResult.role.compensation ||
              parseResult.company.customersTraction) && (
              <FormGrid before="comfortable" collapseAt="medium">
                {parseResult.role.techStack.length > 0 && (
                  <ValueRow label="Tech stack" value={parseResult.role.techStack.join(", ")} />
                )}
                {parseResult.role.backendFrontendSplit && (
                  <ValueRow label="Backend / frontend split" value={parseResult.role.backendFrontendSplit} />
                )}
                {parseResult.role.compensation && (
                  <ValueRow label="Compensation" value={parseResult.role.compensation} />
                )}
                {parseResult.company.customersTraction && (
                  <ValueRow label="Customers / traction" value={parseResult.company.customersTraction} />
                )}
              </FormGrid>
            )}
            {parseResult.rawImportantNotes.length > 0 ? (
              <Stack before="comfortable" spacing="tight">
                <Text size="label" tone="muted">
                  Important notes
                </Text>
                <Surface tone="muted">
                  <ContentList items={parseResult.rawImportantNotes} />
                </Surface>
              </Stack>
            ) : null}
            <Text tone="muted" before="comfortable">
              The parser will auto-create missing domains and map company size, stage, and work model when the labels
              match existing options.
            </Text>
          </>
        ) : !isBusy && !runError ? (
          <SupportingText>
            {sourceMode === "raw-text" ? "Parsed fields appear here." : "Select Gmail messages to review their fields."}
          </SupportingText>
        ) : null}
      </Stack>
    </WorkspacePanel>
  );
}

import { useState } from "react";

import {
  AlertMessage,
  Badge,
  Button,
  FormGrid,
  IconLink,
  Inline,
  MaterialIcon,
  Stack,
  Surface,
  Text,
} from "@interviews-tracker/design-system";

import type { CompanyResearchExistingData, CompanyResearchResult } from "../../lib/types";

import { diffStatus, EditableDetail } from "./company-research-fields";
import type { EditableResearchField, EditableResearchListField } from "./company-research-panel";

type CompanyResearchReviewProps = {
  companyName: string;
  existingCompanyData?: CompanyResearchExistingData | null;
  research: CompanyResearchResult;
  editingField: string | null;
  isSaving: boolean;
  saveMessage: string | null;
  saveError: string | null;
  onCancel: () => void;
  onSave: () => void;
  onEditField: (field: string | null) => void;
  onUpdateField: (field: EditableResearchField, value: string | null) => void;
  onUpdateListField: (field: EditableResearchListField, value: string) => void;
  onUpdateRoundsCount: (value: string | null) => void;
};

export function CompanyResearchReview({
  companyName,
  existingCompanyData,
  research,
  editingField,
  isSaving,
  saveMessage,
  saveError,
  onCancel,
  onSave,
  onEditField,
  onUpdateField,
  onUpdateListField,
  onUpdateRoundsCount,
}: CompanyResearchReviewProps) {
  const [isSourceUrlsExpanded, setIsSourceUrlsExpanded] = useState(false);

  return (
    <Surface tone="muted" padding="roomy" before="spacious">
      <Inline wrap justify="between" spacing="normal">
        <div>
          <Text size="label" tone="muted">
            Review
          </Text>
          <Text as="h4" size="title" weight="strong">
            Extracted company research
          </Text>
        </div>
        <Inline>
          <Button variant="danger" onClick={onCancel}>
            <MaterialIcon name="close" />
            Cancel
          </Button>
          <Badge tone="active">{research.confidence} confidence</Badge>
          <Button variant="primary" loading={isSaving} loadingLabel="Saving..." leadingIcon="save" onClick={onSave}>
            Save research
          </Button>
        </Inline>
      </Inline>

      {saveMessage ? (
        <AlertMessage before="comfortable" tone="success">
          {saveMessage}
        </AlertMessage>
      ) : null}
      {saveError ? (
        <AlertMessage before="comfortable" tone="error">
          {saveError}
        </AlertMessage>
      ) : null}

      <FormGrid before="roomy">
        <EditableDetail
          label="Company title"
          value={research.companyName}
          editing={editingField === "companyName"}
          onEdit={() => onEditField("companyName")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("companyName", value || companyName)}
          status={diffStatus(companyName, research.companyName)}
        />
        <EditableDetail
          label="English search name"
          value={research.companySearchName}
          editing={editingField === "companySearchName"}
          onEdit={() => onEditField("companySearchName")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("companySearchName", value)}
          status={diffStatus(existingCompanyData?.companySearchName ?? null, research.companySearchName)}
        />
        <EditableDetail
          label="LinkedIn URL"
          value={research.linkedinUrl}
          editing={editingField === "linkedinUrl"}
          onEdit={() => onEditField("linkedinUrl")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("linkedinUrl", value)}
          status={diffStatus(existingCompanyData?.linkedinUrl, research.linkedinUrl)}
        />
        <EditableDetail
          label="Funding"
          value={research.funding}
          editing={editingField === "funding"}
          onEdit={() => onEditField("funding")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("funding", value)}
          status={diffStatus(existingCompanyData?.funding ?? null, research.funding)}
          multiline
        />
        <EditableDetail
          label="Total raised"
          value={research.totalRaised}
          editing={editingField === "totalRaised"}
          onEdit={() => onEditField("totalRaised")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("totalRaised", value)}
          status={diffStatus(existingCompanyData?.totalRaised, research.totalRaised)}
        />
        <EditableDetail
          label="Rounds count"
          value={research.roundsCount != null ? String(research.roundsCount) : null}
          editing={editingField === "roundsCount"}
          onEdit={() => onEditField("roundsCount")}
          onDone={() => onEditField(null)}
          onChange={onUpdateRoundsCount}
          status={diffStatus(
            existingCompanyData?.roundsCount?.toString(),
            research.roundsCount != null ? String(research.roundsCount) : null
          )}
        />
        <EditableDetail
          label="Latest round"
          value={research.latestRound}
          editing={editingField === "latestRound"}
          onEdit={() => onEditField("latestRound")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("latestRound", value)}
          status={diffStatus(existingCompanyData?.latestRound, research.latestRound)}
        />
        <EditableDetail
          label="Investors"
          value={research.investors.length > 0 ? research.investors.join(", ") : null}
          editing={editingField === "investors"}
          onEdit={() => onEditField("investors")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateListField("investors", value ?? "")}
          status={diffStatus(
            existingCompanyData?.investors?.join(", "),
            research.investors.length > 0 ? research.investors.join(", ") : null
          )}
          multiline
        />
        <EditableDetail
          label="Investment rounds"
          value={research.investmentRounds}
          editing={editingField === "investmentRounds"}
          onEdit={() => onEditField("investmentRounds")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("investmentRounds", value)}
          status={diffStatus(existingCompanyData?.investmentRounds ?? null, research.investmentRounds)}
          multiline
        />
        <EditableDetail
          label="Employees"
          value={research.employees}
          editing={editingField === "employees"}
          onEdit={() => onEditField("employees")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("employees", value)}
          status={diffStatus(existingCompanyData?.employees ?? null, research.employees)}
        />
        <EditableDetail
          label="Location"
          value={research.location}
          editing={editingField === "location"}
          onEdit={() => onEditField("location")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("location", value)}
          status={diffStatus(existingCompanyData?.location ?? null, research.location)}
        />
        <EditableDetail
          label="Domains"
          value={research.domains.length > 0 ? research.domains.join(", ") : null}
          editing={editingField === "domains"}
          onEdit={() => onEditField("domains")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateListField("domains", value ?? "")}
          status={diffStatus(null, research.domains.length > 0 ? research.domains.join(", ") : null)}
        />
        <EditableDetail
          label="Customers / traction"
          value={research.customersTraction}
          editing={editingField === "customersTraction"}
          onEdit={() => onEditField("customersTraction")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("customersTraction", value)}
          status={diffStatus(existingCompanyData?.customersTraction ?? null, research.customersTraction)}
          multiline
        />
        <EditableDetail
          label="Company description"
          value={research.companyDescription}
          editing={editingField === "companyDescription"}
          onEdit={() => onEditField("companyDescription")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("companyDescription", value)}
          status={diffStatus(existingCompanyData?.companyDescription ?? null, research.companyDescription)}
          multiline
        />
        <EditableDetail
          label="Product description"
          value={research.productDescription}
          editing={editingField === "productDescription"}
          onEdit={() => onEditField("productDescription")}
          onDone={() => onEditField(null)}
          onChange={(value) => onUpdateField("productDescription", value)}
          status={diffStatus(existingCompanyData?.productDescription ?? null, research.productDescription)}
          multiline
        />
      </FormGrid>

      {research.sourceUrls.length > 0 && (
        <Stack before="roomy" spacing="tight">
          <Button
            type="button"
            onClick={() => setIsSourceUrlsExpanded(!isSourceUrlsExpanded)}
            variant="navigation"
            size="content"
          >
            <Inline>
              <Text size="label" tone="muted">
                Source URLs
              </Text>
              <Badge>{research.sourceUrls.length}</Badge>
            </Inline>
            <MaterialIcon name={isSourceUrlsExpanded ? "expand_less" : "expand_more"} size={20} />
          </Button>
          {isSourceUrlsExpanded && (
            <Stack before="compact" spacing="tight">
              {research.sourceUrls.map((url, index) => (
                <IconLink key={`${url}-${index.toString()}`} href={url}>
                  {url}
                </IconLink>
              ))}
            </Stack>
          )}
        </Stack>
      )}

      {research.rawImportantNotes.length > 0 && (
        <Stack before="roomy" spacing="tight">
          <EditableDetail
            label="Important notes"
            value={research.rawImportantNotes.join("\n")}
            editing={editingField === "rawImportantNotes"}
            onEdit={() => onEditField("rawImportantNotes")}
            onDone={() => onEditField(null)}
            onChange={(value) => onUpdateListField("rawImportantNotes", value ?? "")}
            multiline
          />
        </Stack>
      )}
    </Surface>
  );
}

import {
  ActionGroup,
  AlertMessage,
  Badge,
  DetailList,
  DisclosurePanel,
  IconLink,
  Stack,
  Text,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { LinkedInLink } from "../linkedin-link/linkedin-link";

import type { Opportunity } from "../../lib/types";

export function CompanyDetailsModern({ opportunity }: { opportunity: Opportunity }) {
  const company = opportunity.company;

  return (
    <WorkspacePanel title="Company details">
      <Stack>
        <Text tone="muted">
          <bdi>{company.name}</bdi> · <bdi>{opportunity.roleTitle}</bdi>
        </Text>
        <DisclosurePanel title="Overview" icon="business" defaultExpanded>
          <Stack>
            <DetailList
              items={[
                ...(opportunity.linkedinUrl
                  ? [{ label: "LinkedIn", value: <LinkedInLink href={opportunity.linkedinUrl} name={company.name} /> }]
                  : []),
                { label: "Stage", value: company.companyStage?.label ?? "Not specified" },
                { label: "Size", value: company.employeesRange?.label ?? "Not specified" },
                { label: "Location", value: company.location ?? "Not specified" },
                { label: "Work model", value: opportunity.workModel?.label ?? "Not specified" },
                { label: "Funding", value: company.funding ?? "Not specified" },
              ]}
            />
            {[
              { label: "About company", value: company.description },
              { label: "Product", value: company.productDescription },
              { label: "Traction", value: company.customersTraction },
            ]
              .filter(({ value }) => value)
              .map(({ label, value }) => (
                <Stack key={label} spacing="tight">
                  <Text as="h3" size="label" tone="muted">
                    {label}
                  </Text>
                  <Text>{value}</Text>
                </Stack>
              ))}
          </Stack>
        </DisclosurePanel>
        <DisclosurePanel title="Tech stack" icon="code">
          <DetailList
            items={[
              { label: "Technologies", value: company.techStack ?? "Not specified" },
              { label: "Backend / frontend", value: company.backendFrontendSplit ?? "Not specified" },
              ...(opportunity.domains.length
                ? [
                    {
                      label: "Domains",
                      value: (
                        <ActionGroup>
                          {opportunity.domains.map(({ domain }) => (
                            <Badge key={domain.id}>{domain.label}</Badge>
                          ))}
                        </ActionGroup>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </DisclosurePanel>
        <DisclosurePanel title="Role details" icon="work">
          <DetailList
            items={[
              ...(opportunity.jobUrl
                ? [{ label: "Job posting", value: <IconLink href={opportunity.jobUrl}>View posting</IconLink> }]
                : []),
              { label: "Compensation", value: opportunity.compensationNotes },
              { label: "General notes", value: opportunity.notes },
            ]}
          />
        </DisclosurePanel>
        {opportunity.nextStep ? <AlertMessage title="Next step">{opportunity.nextStep}</AlertMessage> : null}
      </Stack>
    </WorkspacePanel>
  );
}

import { useState } from "react";

import { ContentList, FormGrid, PreparationCard, SectionHeader, Stack, Text } from "@interviews-tracker/design-system";

import type { Opportunity } from "../../lib/types";

export type InterviewPreparationProps = {
  opportunity: Opportunity;
};

export function InterviewPreparation({ opportunity }: InterviewPreparationProps) {
  const [expandedCard, setExpandedCard] = useState<string | null>(null);

  const toggleCard = (cardId: string) => {
    setExpandedCard((current) => (current === cardId ? null : cardId));
  };

  return (
    <section id="interview-preparation-section">
      <SectionHeader
        title="Interview Preparation"
        subtitle="AI-powered insights to help you prepare for this opportunity"
      />

      <FormGrid before="roomy">
        <PreparationCard
          icon="business"
          title="Company Context"
          description="Key information about the company"
          action={{
            label: "Open full preparation",
            onClick: () => toggleCard("company"),
          }}
          content={
            expandedCard === "company" ? (
              <Stack spacing="normal">
                <div>
                  <Text as="div" size="label" tone="muted" weight="medium" after="tight">
                    Stage
                  </Text>
                  <div>{opportunity.company.companyStage?.label || "Not specified"}</div>
                </div>
                <div>
                  <Text as="div" size="label" tone="muted" weight="medium" after="tight">
                    Company Size
                  </Text>
                  <div>{opportunity.company.employeesRange?.label || "Not specified"}</div>
                </div>
              </Stack>
            ) : (
              <Text lines={2}>
                {opportunity.notes || "Research the company's recent developments, culture, and tech stack."}
              </Text>
            )
          }
        />

        <PreparationCard
          icon="work"
          title="Role & Expectations"
          description="What this role looks like"
          action={{
            label: "View role details",
            onClick: () => toggleCard("role"),
          }}
          content={
            expandedCard === "role" ? (
              <Stack spacing="normal">
                <div>
                  <Text as="div" size="label" tone="muted" weight="medium" after="tight">
                    Role Title
                  </Text>
                  <Text as="div" weight="medium">
                    {opportunity.roleTitle}
                  </Text>
                </div>
                {opportunity.company.techStack && (
                  <div>
                    <Text as="div" size="label" tone="muted" weight="medium" after="tight">
                      Tech Stack
                    </Text>
                    <div>{opportunity.company.techStack}</div>
                  </div>
                )}
                {opportunity.company.backendFrontendSplit && (
                  <div>
                    <Text as="div" size="label" tone="muted" weight="medium" after="tight">
                      Focus Area
                    </Text>
                    <div>{opportunity.company.backendFrontendSplit}</div>
                  </div>
                )}
              </Stack>
            ) : (
              <Text lines={2}>
                {opportunity.roleTitle} • {opportunity.company.techStack || "Tech stack not specified"}
              </Text>
            )
          }
        />

        <PreparationCard
          icon="groups"
          title="Interviewers Insights"
          description="Research on people you'll meet"
          action={{
            label: "View contacts",
            onClick: () => {
              document.getElementById("contacts-section")?.scrollIntoView({ behavior: "smooth" });
            },
          }}
          content={
            <Text lines={2}>
              {opportunity.interactions.filter((i) => i.personName).length > 0
                ? `You've interacted with ${opportunity.interactions.filter((i) => i.personName).length} people from this company.`
                : "Add interactions to track who you're meeting with."}
            </Text>
          }
        />

        <PreparationCard
          icon="stars"
          title="Talking Points"
          description="Suggested discussion topics"
          action={{
            label: "Add to notes",
            onClick: () => toggleCard("talking-points"),
          }}
          content={
            <ContentList
              bullets
              items={[
                "Ask about team structure and collaboration",
                "Discuss technical challenges and growth",
                "Understand day-to-day responsibilities",
              ]}
            />
          }
        />
      </FormGrid>
    </section>
  );
}

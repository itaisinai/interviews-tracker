import {
  ActionGroup,
  Button,
  InlineLoadingState,
  MetricGrid,
  PageIntro,
  Stack,
  StatusPanel,
  WorkspaceColumns,
} from "@interviews-tracker/design-system";

import type { Interaction, Opportunity } from "../../lib/types";
import { AppCalendar } from "../calendar";
import { OpportunityInteractionTimeline } from "../interactions-timeline";

import { GmailImportPanel } from "./gmail-import-panel";
import {
  countUpcoming,
  type InteractionCalendarEvent,
  type InteractionFilter,
  type InteractionOpportunityGroup,
} from "./interaction-flow-helpers";

const filters: Array<[InteractionFilter, string]> = [
  ["upcoming", "Upcoming"],
  ["done", "Passed"],
  ["followup", "Waiting for response"],
  ["all", "All"],
];

type InteractionsWorkspaceProps = {
  filter: InteractionFilter;
  showGmailImport: boolean;
  isFetching: boolean;
  interactions: readonly Interaction[];
  visibleGroups: InteractionOpportunityGroup[];
  opportunities: Opportunity[];
  gmailOpportunitySlug: string;
  gmailOpportunity: Opportunity | null;
  selectedInteractionSlug: string | null;
  calendarEvents: InteractionCalendarEvent[];
  followUpCount: number;
  followUpPercent: number;
  onFilterChange: (filter: InteractionFilter) => void;
  onToggleGmailImport: () => void;
  onSelectGmailOpportunity: (opportunitySlug: string) => void;
  onGmailSaved: () => void;
  onSelectInteraction: (interactionSlug: string) => void;
  onDeleteInteraction: (interactionSlug: string) => void;
  isDeletingInteraction: (interactionSlug: string) => boolean;
};

export function InteractionsWorkspace({
  filter,
  showGmailImport,
  isFetching,
  interactions,
  visibleGroups,
  opportunities,
  gmailOpportunitySlug,
  gmailOpportunity,
  selectedInteractionSlug,
  calendarEvents,
  followUpCount,
  followUpPercent,
  onFilterChange,
  onToggleGmailImport,
  onSelectGmailOpportunity,
  onGmailSaved,
  onSelectInteraction,
  onDeleteInteraction,
  isDeletingInteraction,
}: InteractionsWorkspaceProps) {
  return (
    <>
      <PageIntro
        title="Interactions"
        description="Track your networking and interviews."
        actions={
          <>
            {isFetching ? <InlineLoadingState label="Refreshing" /> : null}
            <Button
              variant="secondary"
              leadingIcon="mail"
              aria-expanded={showGmailImport}
              onClick={onToggleGmailImport}
            >
              {showGmailImport ? "Hide Gmail import" : "Add interaction from Gmail"}
            </Button>
          </>
        }
      />
      <Stack>
        {showGmailImport ? (
          <GmailImportPanel
            opportunities={opportunities}
            selectedOpportunitySlug={gmailOpportunitySlug}
            selectedOpportunity={gmailOpportunity}
            onSelectOpportunity={onSelectGmailOpportunity}
            onClose={onToggleGmailImport}
            onSaved={onGmailSaved}
          />
        ) : null}
        <ActionGroup>
          {filters.map(([key, label]) => (
            <Button variant="chip" key={key} aria-pressed={filter === key} onClick={() => onFilterChange(key)}>
              {label}
            </Button>
          ))}
        </ActionGroup>
        <MetricGrid
          items={[
            { label: "Total interactions", value: interactions.length },
            { label: "Upcoming", value: countUpcoming(interactions) },
            { label: "Passed", value: interactions.filter((item) => item.status === "DONE").length },
            { label: "Waiting for response", value: followUpCount },
            { label: "Need follow-up", value: `${followUpPercent}%` },
          ]}
        />
        <WorkspaceColumns
          balance="primary"
          primary={
            visibleGroups.length ? (
              <Stack>
                {visibleGroups.map((group) => (
                  <OpportunityInteractionTimeline
                    key={group.opportunitySlug}
                    companyName={group.companyName}
                    roleTitle={group.roleTitle}
                    interactions={group.interactions}
                    selectedInteractionSlug={selectedInteractionSlug}
                    onSelectInteraction={onSelectInteraction}
                    onDeleteInteraction={onDeleteInteraction}
                    isDeletingInteraction={isDeletingInteraction}
                  />
                ))}
              </Stack>
            ) : (
              <StatusPanel title="No matching interactions" />
            )
          }
          secondary={<AppCalendar events={calendarEvents} onEventClick={(event) => onSelectInteraction(event.id)} />}
        />
      </Stack>
    </>
  );
}

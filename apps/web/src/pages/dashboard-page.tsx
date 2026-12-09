import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useQuery } from "@tanstack/react-query";

import {
  ActionGroup,
  Button,
  InlineLoadingState,
  MetricGrid,
  PageErrorState,
  PageIntro,
  PageLoadingState,
  RecordList,
  Stack,
  SupportingText,
  TableIdentity,
  TextLink,
  WorkspaceColumns,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { Badge } from "../components/badge";
import { AppCalendar } from "../components/calendar";
import { InteractionsDrawer } from "../components/interactions-drawer";
import { buildInteractionCalendarEvents } from "../components/interactions-flow";
import { api } from "../lib/api";
import { formatDateTime, initials, isSameLocalDay } from "../lib/format";
import { promoteOverdueInteractionStatusForRead } from "../lib/interaction-status";
import type { Opportunity } from "../lib/types";

function PipelineRecords({ opportunities }: { opportunities: Opportunity[] }) {
  if (!opportunities.length) return <SupportingText>No opportunities in this section.</SupportingText>;
  return (
    <RecordList>
      {opportunities.map((item) => (
        <TextLink as={Link} key={item.slug} to={`/opportunities/${item.slug}`}>
          <TableIdentity
            initials={initials(item.company.name)}
            label={<bdi>{item.company.name}</bdi>}
            detail={
              <ActionGroup>
                <bdi>{item.roleTitle}</bdi>
                <Badge value={item.status} />
              </ActionGroup>
            }
          />
          {item.nextStep ? <SupportingText>{item.nextStep}</SupportingText> : null}
        </TextLink>
      ))}
    </RecordList>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [selectedInteractionId, setSelectedInteractionId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const { data, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["dashboard"],
    queryFn: api.dashboard,
  });
  const interactions = useQuery({ queryKey: ["interactions"], queryFn: api.interactions });
  const calendarEvents = useMemo(() => buildInteractionCalendarEvents(interactions.data ?? []), [interactions.data]);
  const selectedInteraction =
    interactions.data?.find((item) => item.slug === selectedInteractionId) ??
    data?.upcomingInteractions.find((item) => item.slug === selectedInteractionId) ??
    null;
  const selectedOpportunity = selectedInteraction?.jobOpportunity
    ? {
        ...selectedInteraction.jobOpportunity,
        interactions: (interactions.data ?? []).filter(
          (item) => item.jobOpportunity?.slug === selectedInteraction.jobOpportunity?.slug
        ),
      }
    : null;

  if (isError && !data)
    return <PageErrorState title="Dashboard" description={error.message} onRetry={() => void refetch()} />;
  if (!data)
    return <PageLoadingState title="Dashboard" description="Loading your pipeline and upcoming interactions." />;

  // The dashboard endpoint omits completed interactions. Keep today's completed rows in the list.
  const displayedInteractions = new Map(data.upcomingInteractions.map((item) => [item.slug, item]));
  for (const item of interactions.data ?? []) {
    if (item.status === "DONE" && isSameLocalDay(new Date(item.date), now)) {
      displayedInteractions.set(item.slug, item);
    }
  }
  const interactionRows = [...displayedInteractions.values()].sort(
    (left, right) => new Date(left.date).getTime() - new Date(right.date).getTime()
  );

  const totalPipeline = data.counts.activeProcesses + data.counts.potential;
  const pipelineHealth = Math.round((data.counts.activeProcesses / Math.max(1, totalPipeline)) * 100);

  return (
    <>
      <PageIntro
        title="Dashboard"
        description="Your pipeline and upcoming conversations."
        actions={
          <>
            {isFetching ? <InlineLoadingState label="Refreshing" /> : null}
            <Button leadingIcon="add" onClick={() => navigate("/opportunities/new")}>
              New opportunity
            </Button>
          </>
        }
      />
      <Stack>
        <MetricGrid
          items={[
            { label: "Active processes", value: data.counts.activeProcesses },
            { label: "Potential", value: data.counts.potential },
            { label: "Upcoming interactions", value: data.counts.upcomingInteractions },
            { label: "Offers", value: data.counts.offers ?? 0 },
            { label: "Pipeline health", value: `${pipelineHealth}%` },
          ]}
        />
        <WorkspaceColumns
          balance="primary"
          primary={
            <WorkspacePanel
              title="Upcoming interactions"
              actions={
                <Button variant="text" onClick={() => navigate("/interactions")}>
                  View all
                </Button>
              }
            >
              {interactionRows.length ? (
                <RecordList>
                  {interactionRows.map((item) => {
                    const label = item.jobOpportunity?.company?.name ?? item.type;
                    const { status } = promoteOverdueInteractionStatusForRead(item, now);
                    const completed = status === "DONE" || status === "NEEDS_FOLLOW_UP";
                    return (
                      <Button
                        key={item.slug}
                        variant="list-row"
                        size="content"
                        aria-label={`Open interaction for ${label}${completed ? " (ended)" : ""}`}
                        onClick={() => setSelectedInteractionId(item.slug)}
                      >
                        <TableIdentity
                          initials={initials(label)}
                          label={<bdi>{label}</bdi>}
                          struckThrough={completed}
                          detail={
                            <>
                              <bdi>{formatDateTime(item.date)}</bdi> · {item.type}
                              {item.agenda ? <div>{item.agenda}</div> : null}
                              {item.followUp ? <div>{item.followUp}</div> : null}
                            </>
                          }
                        />
                      </Button>
                    );
                  })}
                </RecordList>
              ) : (
                <SupportingText>No upcoming interactions.</SupportingText>
              )}
            </WorkspacePanel>
          }
          secondary={
            <AppCalendar events={calendarEvents} onEventClick={(event) => setSelectedInteractionId(event.id)} />
          }
        />
        <WorkspaceColumns
          primary={
            <WorkspacePanel
              title="Active processes"
              actions={
                <Button variant="text" onClick={() => navigate("/opportunities")}>
                  View all
                </Button>
              }
            >
              <PipelineRecords opportunities={data.activeProcesses} />
            </WorkspacePanel>
          }
          secondary={
            <WorkspacePanel
              title="Advanced interviews"
              actions={
                <Button variant="text" onClick={() => navigate("/opportunities")}>
                  View all
                </Button>
              }
            >
              <PipelineRecords opportunities={data.advancedStatusOpportunities} />
            </WorkspacePanel>
          }
        />
      </Stack>
      <InteractionsDrawer
        selectedInteraction={selectedInteraction}
        selectedOpportunity={selectedOpportunity}
        onClose={() => setSelectedInteractionId(null)}
        onSelectInteraction={setSelectedInteractionId}
      />
    </>
  );
}

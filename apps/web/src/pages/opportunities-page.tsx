import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";

import type { OpportunitySource, PipelineType } from "@interviews-tracker/core";
import {
  ActionGroup,
  Button,
  Collapsible,
  DataTable,
  DetailList,
  HighlightBanner,
  IconButton,
  IconLink,
  InlineLoadingState,
  ListToolbar,
  Modal,
  PageErrorState,
  PageIntro,
  SearchField,
  SegmentedControl,
  Select,
  Stack,
  StatusPanel,
  SupportingText,
  TableIdentity,
  TextLink,
} from "@interviews-tracker/design-system";

import { Badge } from "../components/badge";
import { InteractionsDrawer } from "../components/interactions-drawer";
import { SourceBadge } from "../components/opportunity-detail/source-badge";
import { api } from "../lib/api";
import { jobStatusOptions } from "../lib/enum-labels";
import { formatDate, formatDateTime, initials } from "../lib/format";

import { buildSelectedOpportunityForInteraction } from "./interactions-page-selection";

type OpportunityListItem = Awaited<ReturnType<typeof api.opportunitiesList>>[number] & {
  source?: OpportunitySource | null;
};

const deleteMutationKey = ["delete-opportunity"];

const interviewTypes = new Set([
  "Interview",
  "Hiring Manager Interview",
  "Technical Interview",
  "HR Screen",
  "Recruiter Screen",
  "Onsite",
]);

const sortOptions = [
  { value: "updated", label: "Newest update" },
  { value: "company", label: "Company" },
  { value: "role", label: "Role" },
] as const;

type Sort = (typeof sortOptions)[number]["value"];

const pipelineFilterOptions: Array<{ value: PipelineType; label: string }> = [
  { value: "POTENTIAL", label: "Potential / research" },
  { value: "ACTIVE_PROCESS", label: "Active" },
  { value: "ARCHIVED", label: "Archived / rejected" },
];

function matchesPipeline(item: OpportunityListItem, pipeline: PipelineType) {
  if (pipeline === "ACTIVE_PROCESS") return item.interactions.length > 0 && item.status !== "REJECTED";
  if (pipeline === "POTENTIAL") return item.pipelineType === pipeline && item.interactions.length === 0;
  return item.pipelineType === pipeline;
}

export function OpportunitiesPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [pipelines, setPipelines] = useState<PipelineType[]>(["ACTIVE_PROCESS"]);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [sort, setSort] = useState<Sort>("updated");
  const [details, setDetails] = useState<OpportunityListItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [selectedInteractionSlug, setSelectedInteractionSlug] = useState<string | null>(null);
  const activeDetails = useRef<string | null>(null);
  const searchFocus = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const opportunities = useQuery({
    queryKey: ["opportunities-list"],
    queryFn: api.opportunitiesList,
    staleTime: 5 * 60 * 1000,
  });
  const interactions = useQuery({
    queryKey: ["interactions"],
    queryFn: api.interactions,
  });

  const selectedInteraction = interactions.data?.find((item) => item.slug === selectedInteractionSlug) ?? null;
  const selectedOpportunity = useMemo(
    () =>
      selectedInteraction
        ? buildSelectedOpportunityForInteraction(selectedInteraction, interactions.data ?? [], [])
        : null,
    [interactions.data, selectedInteraction]
  );

  const data = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return (opportunities.data ?? [])
      .filter((item) => {
        if (
          term &&
          !item.company.name.toLocaleLowerCase().includes(term) &&
          !item.roleTitle.toLocaleLowerCase().includes(term)
        )
          return false;
        if (status && item.status !== status) return false;
        return !pipelines.length || pipelines.some((pipeline) => matchesPipeline(item, pipeline));
      })
      .sort((a, b) => {
        if (sort === "company") return a.company.name.localeCompare(b.company.name);
        if (sort === "role") return a.roleTitle.localeCompare(b.roleTitle);
        return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      });
  }, [opportunities.data, search, status, pipelines, sort]);

  const { bannerInterview, bannerOpportunity, nextByOpportunity, now } = useMemo(() => {
    const now = Date.now();
    const visibleSlugs = new Set(data.map((item) => item.slug));
    const upcoming = (interactions.data ?? [])
      .filter(
        (item) =>
          item.status === "SCHEDULED" &&
          Date.parse(item.date) >= now &&
          item.jobOpportunity &&
          visibleSlugs.has(item.jobOpportunity.slug)
      )
      .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    const bannerInterview = upcoming.find((item) => interviewTypes.has(item.type));
    const bannerOpportunity = data.find((item) => item.slug === bannerInterview?.jobOpportunity?.slug);
    const nextByOpportunity = new Map<string, (typeof upcoming)[number]>();
    for (const item of upcoming) {
      const slug = item.jobOpportunity?.slug;
      if (slug && !nextByOpportunity.has(slug)) nextByOpportunity.set(slug, item);
    }
    return { bannerInterview, bannerOpportunity, nextByOpportunity, now };
  }, [data, interactions.data]);

  const deleteOpportunity = useMutation({
    mutationKey: deleteMutationKey,
    mutationFn: (slug: string) => api.deleteOpportunity(slug),
    onSuccess: async (_, slug) => {
      queryClient.setQueryData<OpportunityListItem[]>(["opportunities-list"], (previous) =>
        previous?.filter((item) => item.slug !== slug)
      );
      await Promise.all(
        ["opportunities-list", "dashboard", "companies-list", "interactions"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] })
        )
      );
      if (activeDetails.current === slug) dismissDetails();
    },
  });

  const deletingSlugs = useMutationState({
    filters: { mutationKey: deleteMutationKey, status: "pending" },
    select: ({ state }) => state.variables,
  });

  function dismissDetails() {
    activeDetails.current = null;
    setDetails(null);
    setConfirmDelete(false);
    deleteOpportunity.reset();
  }

  function clearFilters() {
    setSearch("");
    setStatus("");
    setPipelines([]);
  }

  // The default Active segment is not a filter the user applied, so it alone offers nothing to clear.
  const pipelinesChanged = pipelines.length > 0 && pipelines.join() !== "ACTIVE_PROCESS";
  const hasAppliedFilters = Boolean(status || search || pipelinesChanged);

  const columns = useMemo<ColumnDef<OpportunityListItem>[]>(
    () => [
      {
        id: "identity",
        header: "Opportunity",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <TableIdentity
              initials={initials(item.company.name)}
              detail={<bdi>{item.roleTitle}</bdi>}
              label={
                <TextLink as={Link} to={`/opportunities/${item.slug}`}>
                  <bdi>{item.company.name}</bdi>
                </TextLink>
              }
            />
          );
        },
      },
      { id: "status", header: "Status", cell: ({ row }) => <Badge value={row.original.status} /> },
      { id: "pipeline", header: "Pipeline", cell: ({ row }) => <Badge value={row.original.pipelineType} /> },
      {
        id: "interaction",
        header: "Next interaction",
        cell: ({ row }) => {
          const next = nextByOpportunity.get(row.original.slug);
          const fallback = interactions.data
            ? undefined
            : row.original.interactions.reduce<(typeof row.original.interactions)[number] | undefined>(
                (earliest, item) => {
                  const startsAt = Date.parse(item.date);
                  return startsAt >= now && (!earliest || startsAt < Date.parse(earliest.date)) ? item : earliest;
                },
                undefined
              );
          const item = next ?? fallback;
          return item ? (
            <>
              <div>{item.type}</div>
              <SupportingText>
                <bdi>{formatDateTime(item.date)}</bdi>
              </SupportingText>
            </>
          ) : (
            <SupportingText>Unscheduled</SupportingText>
          );
        },
      },
      {
        id: "actions",
        header: "Details",
        cell: ({ row }) => (
          <IconButton
            icon="more_horiz"
            label={
              deletingSlugs.includes(row.original.slug)
                ? `Deleting opportunity for ${row.original.company.name}`
                : `Details for ${row.original.company.name}`
            }
            variant="ghost"
            loading={deletingSlugs.includes(row.original.slug)}
            onClick={() => {
              activeDetails.current = row.original.slug;
              setDetails(row.original);
            }}
          />
        ),
      },
    ],
    [deletingSlugs, interactions.data, nextByOpportunity, now]
  );

  const createAction = (
    <Button leadingIcon="add" onClick={() => navigate("/opportunities/new")}>
      New opportunity
    </Button>
  );

  return (
    <>
      <PageIntro
        compactAction
        title="Opportunities"
        description="Manage your active pipeline and potential leads."
        actions={createAction}
      />
      <Stack>
        {bannerInterview && bannerOpportunity ? (
          <HighlightBanner
            caption="Next interview"
            title={<bdi>{bannerOpportunity.company.name}</bdi>}
            detail={
              <>
                <bdi>{bannerOpportunity.roleTitle}</bdi> · {bannerInterview.type}
              </>
            }
            when={<bdi>{formatDateTime(bannerInterview.date)}</bdi>}
            action={
              <Button
                variant="secondary"
                trailingIcon="arrow_forward"
                onClick={() => setSelectedInteractionSlug(bannerInterview.slug)}
              >
                Open interview
              </Button>
            }
          />
        ) : null}
        <ListToolbar
          search={
            <SearchField
              ref={searchFocus}
              aria-label="Search company or role"
              placeholder="Company or role"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          }
          filters={
            <>
              <SegmentedControl
                label="Pipeline"
                options={pipelineFilterOptions}
                value={pipelines}
                onChange={setPipelines}
              />
              <Button
                variant="ghost"
                trailingIcon={showMoreFilters ? "keyboard_arrow_up" : "keyboard_arrow_down"}
                aria-expanded={showMoreFilters}
                aria-controls="more-filters"
                onClick={() => setShowMoreFilters(!showMoreFilters)}
              >
                {showMoreFilters ? "Fewer filters" : "More filters"}
              </Button>
              <Collapsible axis="inline" id="more-filters" open={showMoreFilters}>
                <Select
                  variant="toolbar"
                  aria-label="Status"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option value="">All statuses</option>
                  {jobStatusOptions.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </Collapsible>
            </>
          }
          sort={
            <Select
              variant="toolbar"
              labelPrefix="Sort by:"
              aria-label="Sort opportunities"
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          }
        />
        {hasAppliedFilters || opportunities.isFetching ? (
          <ActionGroup>
            {status ? (
              <Button
                size="sm"
                variant="secondary"
                trailingIcon="close"
                aria-label="Remove status filter"
                onClick={() => setStatus("")}
              >
                {jobStatusOptions.find((item) => item.value === status)?.label}
              </Button>
            ) : null}
            {hasAppliedFilters ? (
              <Button size="sm" variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
            {opportunities.isFetching ? (
              <InlineLoadingState
                label={opportunities.isLoading ? "Loading opportunities" : "Refreshing opportunities"}
              />
            ) : null}
          </ActionGroup>
        ) : null}
        {opportunities.isError ? (
          <PageErrorState
            title="Opportunities unavailable"
            description={opportunities.error.message}
            onRetry={() => void opportunities.refetch()}
          />
        ) : interactions.isError ? (
          <PageErrorState
            title="Interactions unavailable"
            description={interactions.error.message}
            onRetry={() => void interactions.refetch()}
          />
        ) : null}
        {data.length ? (
          <DataTable
            variant="records"
            data={data}
            columns={columns}
            getRowProps={(opportunity) => ({ title: `Open ${opportunity.company.name} / ${opportunity.roleTitle}` })}
            onRowClick={(opportunity) => navigate(`/opportunities/${opportunity.slug}`)}
            enableColumnResizing={false}
            mobileLabels={{ status: "Status", pipeline: "Pipeline", interaction: "Next interaction" }}
          />
        ) : !opportunities.isLoading && !opportunities.isError ? (
          <StatusPanel
            title={opportunities.data?.length ? "No matching opportunities" : "No opportunities yet"}
            action={
              opportunities.data?.length ? (
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : (
                createAction
              )
            }
          />
        ) : null}
      </Stack>
      <Modal
        isOpen={Boolean(details)}
        onClose={dismissDetails}
        fallbackFocus={() => searchFocus.current}
        title={confirmDelete ? "Delete opportunity?" : "Opportunity details"}
        size="sm"
        footer={
          details ? (
            <ActionGroup>
              <Button variant="secondary" onClick={confirmDelete ? () => setConfirmDelete(false) : dismissDetails}>
                {confirmDelete ? "Cancel" : "Close"}
              </Button>
              <Button
                variant="danger"
                loading={deleteOpportunity.isPending}
                onClick={() => {
                  if (confirmDelete) deleteOpportunity.mutate(details.slug);
                  else setConfirmDelete(true);
                }}
              >
                {deleteOpportunity.isError ? "Retry deletion" : "Delete opportunity"}
              </Button>
            </ActionGroup>
          ) : undefined
        }
      >
        {details ? (
          <Stack>
            <TableIdentity
              initials={initials(details.company.name)}
              label={<bdi>{details.company.name}</bdi>}
              detail={<bdi>{details.roleTitle}</bdi>}
            />
            {confirmDelete ? (
              <p>
                {deleteOpportunity.isError
                  ? deleteOpportunity.error.message
                  : "This permanently removes the opportunity from your pipeline."}
              </p>
            ) : (
              <DetailList
                items={[
                  { label: "Source", value: details.source ? <SourceBadge source={details.source} /> : null },
                  { label: "Referrer / connection", value: details.referrerOrConnection },
                  { label: "Next step", value: details.nextStep },
                  { label: "Updated", value: <bdi>{formatDate(details.updatedAt)}</bdi> },
                  {
                    label: "Job link",
                    value: details.jobUrl ? <IconLink href={details.jobUrl}>Open job link</IconLink> : null,
                  },
                ]}
              />
            )}
          </Stack>
        ) : null}
      </Modal>
      <InteractionsDrawer
        selectedInteraction={selectedInteraction}
        selectedOpportunity={selectedOpportunity}
        onClose={() => setSelectedInteractionSlug(null)}
        onSelectInteraction={setSelectedInteractionSlug}
      />
    </>
  );
}

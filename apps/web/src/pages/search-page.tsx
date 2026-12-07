import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { useQuery } from "@tanstack/react-query";

import {
  ActionGroup,
  Button,
  PageIntro,
  PageLoadingState,
  RecordList,
  SearchField,
  Stack,
  StatusPanel,
  SupportingText,
  TableIdentity,
  TextLink,
  WorkspaceColumns,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { api } from "../lib/api";
import { initials } from "../lib/format";
import {
  buildGlobalSearchResults,
  countSearchResults,
  type GlobalSearchResults,
  SEARCH_DEBOUNCE_MS,
  SEARCH_MIN_QUERY_LENGTH,
} from "../lib/global-search";

const filters: Array<{ key: "all" | keyof GlobalSearchResults; label: string }> = [
  { key: "all", label: "All results" },
  { key: "companies", label: "Companies" },
  { key: "opportunities", label: "Opportunities" },
  { key: "interactions", label: "Interactions" },
];
const sectionLabels = { companies: "Companies", opportunities: "Opportunities", interactions: "Interactions" } as const;

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initial = searchParams.get("q") ?? "";
  const urlQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(initial);
  const [debouncedQuery, setDebouncedQuery] = useState(initial);
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("all");

  const enabled = debouncedQuery.trim().length >= SEARCH_MIN_QUERY_LENGTH;
  const companies = useQuery({ queryKey: ["companies"], queryFn: api.companies, enabled });
  const opportunities = useQuery({
    queryKey: ["opportunities", "global-search"],
    queryFn: () => api.opportunities(),
    enabled,
  });
  const interactions = useQuery({ queryKey: ["interactions"], queryFn: api.interactions, enabled });

  useEffect(() => {
    setQuery(urlQuery);
    setDebouncedQuery(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const value = query.trim();
      setDebouncedQuery(value);
      setSearchParams(value ? { q: value } : {}, { replace: true });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [query, setSearchParams]);

  const results = useMemo(
    () =>
      buildGlobalSearchResults({
        companies: companies.data ?? [],
        opportunities: opportunities.data ?? [],
        interactions: interactions.data ?? [],
        query: debouncedQuery,
      }),
    [companies.data, debouncedQuery, interactions.data, opportunities.data]
  );
  const total = countSearchResults(results);
  const isLoading = enabled && (companies.isLoading || opportunities.isLoading || interactions.isLoading);
  const visibleSections = (Object.keys(sectionLabels) as Array<keyof GlobalSearchResults>).filter(
    (key) => filter === "all" || filter === key
  );

  if (isLoading) return <PageLoadingState title="Search" description="Searching your career workspace." />;

  return (
    <>
      <PageIntro title="Search" description="Find companies, opportunities and interactions." />
      <Stack>
        <SearchField
          aria-label="Search results query"
          onClear={query ? () => setQuery("") : undefined}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search workspace"
        />
        <WorkspaceColumns
          balance="secondary"
          primary={
            <ActionGroup>
              {filters.map((item) => {
                const count = item.key === "all" ? total : results[item.key].length;
                return (
                  <Button
                    key={item.key}
                    variant="chip"
                    aria-pressed={filter === item.key}
                    onClick={() => setFilter(item.key)}
                  >
                    {item.label} · {count}
                  </Button>
                );
              })}
            </ActionGroup>
          }
          secondary={
            total ? (
              <Stack>
                <SupportingText>
                  {total} {total === 1 ? "result" : "results"} for “{debouncedQuery.trim()}”
                </SupportingText>
                {visibleSections.map((key) =>
                  results[key].length ? (
                    <WorkspacePanel key={key} title={sectionLabels[key]}>
                      <RecordList>
                        {results[key].map((item) => (
                          <TextLink as={Link} key={`${item.type}-${item.id}`} to={item.href}>
                            <TableIdentity
                              initials={initials(item.title)}
                              label={<bdi>{item.title}</bdi>}
                              detail={<bdi>{item.subtitle}</bdi>}
                            />
                          </TextLink>
                        ))}
                      </RecordList>
                    </WorkspacePanel>
                  ) : null
                )}
                {filter !== "all" && results[filter].length === 0 ? (
                  <StatusPanel title={`No matches in ${sectionLabels[filter]}`} />
                ) : null}
              </Stack>
            ) : (
              <StatusPanel
                title="No results found"
                description="Try a different company, role or interaction."
                action={
                  query ? (
                    <Button variant="secondary" onClick={() => setQuery("")}>
                      Clear search
                    </Button>
                  ) : undefined
                }
              />
            )
          }
        />
      </Stack>
    </>
  );
}

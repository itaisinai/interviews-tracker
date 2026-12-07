import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useQuery } from "@tanstack/react-query";

import {
  AnchoredControl,
  AnchoredPanel,
  Button,
  InlineLoadingState,
  MaterialIcon,
  RecordIcon,
  RecordText,
  SearchField,
  Stack,
  StatusPanel,
  Surface,
  Text,
} from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import {
  buildGlobalSearchResults,
  flattenSearchResults,
  type GlobalSearchResults,
  SEARCH_DEBOUNCE_MS,
  SEARCH_MIN_QUERY_LENGTH,
  type SearchResult,
} from "../../lib/global-search";

const sections: Array<{ key: keyof GlobalSearchResults; label: string }> = [
  { key: "companies", label: "In Companies" },
  { key: "opportunities", label: "In Opportunities" },
  { key: "interactions", label: "In Interactions" },
];

export function GlobalSearchBox({ placeholder = "Search..." }: { placeholder?: string }) {
  const navigate = useNavigate();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [open, setOpen] = useState(false);

  const enabled = debouncedQuery.trim().length >= SEARCH_MIN_QUERY_LENGTH;
  const companies = useQuery({ queryKey: ["companies"], queryFn: api.companies, enabled });
  const opportunities = useQuery({
    queryKey: ["opportunities", "global-search"],
    queryFn: () => api.opportunities(),
    enabled,
  });
  const interactions = useQuery({ queryKey: ["interactions"], queryFn: api.interactions, enabled });

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    function onDocumentMouseDown(event: MouseEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocumentMouseDown);
    return () => document.removeEventListener("mousedown", onDocumentMouseDown);
  }, []);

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
  const visibleResults = flattenSearchResults(results).slice(0, 5);
  const isLoading = enabled && (companies.isFetching || opportunities.isFetching || interactions.isFetching);
  const shouldShowDropdown = open && query.trim().length >= SEARCH_MIN_QUERY_LENGTH;

  function goToSearch() {
    const value = query.trim();
    setOpen(false);
    navigate(`/search${value ? `?q=${encodeURIComponent(value)}` : ""}`);
  }

  function goToResult(result: SearchResult) {
    setOpen(false);
    setQuery("");
    navigate(result.href);
  }

  return (
    <AnchoredControl ref={wrapperRef} width="field">
      <SearchField
        aria-label="Global search"
        placeholder={placeholder}
        value={query}
        clearLabel="Clear global search"
        onClear={
          query
            ? () => {
                setQuery("");
                setOpen(false);
              }
            : undefined
        }
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "Enter" && query.trim()) goToSearch();
        }}
      />
      <AnchoredPanel
        open={shouldShowDropdown}
        label="Search suggestions"
        onEscape={() => {
          wrapperRef.current?.querySelector("input")?.focus();
          setOpen(false);
        }}
      >
        <Stack spacing="compact" scroll>
          {isLoading ? (
            <Surface border="none">
              <InlineLoadingState label="Searching..." />
            </Surface>
          ) : visibleResults.length ? (
            sections.map((section) => {
              const items = visibleResults.filter((item) => item.type === section.key);
              if (!items.length) return null;
              return (
                <section key={section.key} aria-label={section.label}>
                  <Surface border="none" padding="compact">
                    <Text size="label" tone="muted">
                      {section.label}
                    </Text>
                  </Surface>
                  {items.map((item) => (
                    <Button
                      type="button"
                      key={`${item.type}-${item.id}`}
                      variant="list-row"
                      size="content"
                      onClick={() => goToResult(item)}
                    >
                      <RecordIcon>
                        <MaterialIcon name={item.icon} />
                      </RecordIcon>
                      <RecordText title={item.title} description={item.subtitle} clamp />
                    </Button>
                  ))}
                </section>
              );
            })
          ) : (
            <StatusPanel title="No results found" description="Try searching for something else" />
          )}
        </Stack>
        <Button type="button" variant="navigation" size="content" onClick={goToSearch}>
          <span>View all search results</span>
          <MaterialIcon name="chevron_right" />
        </Button>
      </AnchoredPanel>
    </AnchoredControl>
  );
}

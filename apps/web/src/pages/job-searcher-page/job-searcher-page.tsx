import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  ActionGroup,
  Button,
  FormField,
  InlineLoadingState,
  Input,
  Modal,
  PageErrorState,
  PageLoadingState,
  Stack,
  StatusPanel,
} from "@interviews-tracker/design-system";

import { PageIntro } from "../../components/app-layout";
import { api } from "../../lib/api";

import { JobDetailDrawer } from "./components/job-detail-drawer";
import { JobResultsList } from "./components/job-results-list";
import { type SavedJobSearch, SavedSearches } from "./components/saved-searches";
import { SearchForm } from "./components/search-form";
import type { JobSearchResult, SearchFilters } from "./types";

export function JobSearcherPage() {
  const [filters, setFilters] = useState<SearchFilters>({
    query: "",
    location: "",
    remoteOnly: false,
  });
  const [activeSearch, setActiveSearch] = useState<SearchFilters | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobSearchResult | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const queryClient = useQueryClient();

  const {
    data: searchResults = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["job-search", activeSearch],
    queryFn: () =>
      api.searchJobs({
        query: activeSearch!.query,
        location: activeSearch!.location || undefined,
        remoteOnly: activeSearch!.remoteOnly,
        limit: 20,
      }),
    enabled: activeSearch !== null && activeSearch.query.trim().length > 0,
    staleTime: 10 * 60 * 1000,
  });

  const { data: savedSearches = [] } = useQuery({
    queryKey: ["saved-job-searches"],
    queryFn: api.listSavedJobSearches,
    staleTime: 5 * 60 * 1000,
  });

  const {
    mutate: createSavedSearch,
    isPending: isSavingSearch,
    error: saveSearchError,
    reset: resetSaveSearch,
  } = useMutation({
    mutationFn: api.createSavedJobSearch,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["saved-job-searches"] });
      setIsSaveDialogOpen(false);
      setSaveName("");
    },
  });

  const { mutate: deleteSavedSearch } = useMutation({
    mutationFn: api.deleteSavedJobSearch,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["saved-job-searches"] });
    },
  });

  const handleJobClick = (job: JobSearchResult) => {
    setSelectedJob(job);
    setIsDrawerOpen(true);
  };

  const handleDrawerClose = () => {
    setIsDrawerOpen(false);
  };

  const handleImportSuccess = () => {
    handleDrawerClose();
  };

  const handleSearch = () => {
    setActiveSearch(filters);
  };

  const handleSaveSearch = () => {
    const defaultName = filters.location ? `${filters.query} in ${filters.location}` : filters.query;
    resetSaveSearch();
    setSaveName(defaultName);
    setIsSaveDialogOpen(true);
  };

  const handleConfirmSave = () => {
    const name = saveName.trim();
    if (name) {
      createSavedSearch({
        name,
        query: filters.query,
        location: filters.location || undefined,
        remoteOnly: filters.remoteOnly,
      });
    }
  };

  const handleSelectSavedSearch = (search: SavedJobSearch) => {
    const newFilters = {
      query: search.query,
      location: search.location || "",
      remoteOnly: search.remoteOnly,
    };
    setFilters(newFilters);
    setActiveSearch(newFilters);
  };

  const handleDeleteSavedSearch = (id: string) => {
    if (confirm("Delete this saved search?")) {
      deleteSavedSearch(id);
    }
  };

  return (
    <>
      <PageIntro
        title="Job Searcher"
        description="Search for job opportunities on LinkedIn and import them to your pipeline"
        actions={isFetching ? <InlineLoadingState label="Searching" /> : undefined}
      />

      <Stack>
        <SearchForm
          filters={filters}
          onFiltersChange={setFilters}
          onSearch={handleSearch}
          onSaveSearch={handleSaveSearch}
          isLoading={isFetching}
          canSave={filters.query.trim().length > 0}
        />

        <SavedSearches
          searches={savedSearches}
          onSelectSearch={handleSelectSavedSearch}
          onDeleteSearch={handleDeleteSavedSearch}
        />

        {!activeSearch && (
          <StatusPanel title="Start your job search" description="Enter a job title, skills or company name." />
        )}

        {isLoading && activeSearch && <PageLoadingState title="" description="Searching LinkedIn..." />}

        {isError && activeSearch && (
          <PageErrorState
            title="Search Failed"
            description={(error as Error)?.message ?? "Failed to search jobs"}
            onRetry={() => void refetch()}
          />
        )}

        {!isLoading && !isError && activeSearch && searchResults.length === 0 && (
          <StatusPanel title="No jobs found" description="Try adjusting your search query or filters." />
        )}

        {!isLoading && !isError && searchResults.length > 0 && (
          <JobResultsList results={searchResults} onJobClick={handleJobClick} />
        )}
      </Stack>
      <Modal
        isOpen={isSaveDialogOpen}
        title="Name saved search"
        size="sm"
        onClose={() => setIsSaveDialogOpen(false)}
        footer={
          <ActionGroup>
            <Button variant="secondary" onClick={() => setIsSaveDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="save-job-search" loading={isSavingSearch} disabled={!saveName.trim()}>
              Save search
            </Button>
          </ActionGroup>
        }
      >
        <form
          id="save-job-search"
          onSubmit={(event) => {
            event.preventDefault();
            handleConfirmSave();
          }}
        >
          <FormField label="Search name" error={saveSearchError?.message}>
            <Input value={saveName} onChange={(event) => setSaveName(event.target.value)} required />
          </FormField>
        </form>
      </Modal>

      {selectedJob && (
        <JobDetailDrawer
          key={selectedJob.url}
          job={selectedJob}
          isOpen={isDrawerOpen}
          onClose={handleDrawerClose}
          onAfterClose={() => setSelectedJob(null)}
          onImportSuccess={handleImportSuccess}
        />
      )}
    </>
  );
}

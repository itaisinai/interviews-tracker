import {
  ActionGroup,
  Button,
  Checkbox,
  FormField,
  Input,
  Stack,
  WorkspaceColumns,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import type { SearchFilters } from "../types";

interface SearchFormProps {
  filters: SearchFilters;
  onFiltersChange: (filters: SearchFilters) => void;
  onSearch: () => void;
  onSaveSearch: () => void;
  isLoading: boolean;
  canSave: boolean;
}

export function SearchForm({ filters, onFiltersChange, onSearch, onSaveSearch, isLoading, canSave }: SearchFormProps) {
  return (
    <WorkspacePanel>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSearch();
        }}
      >
        <Stack>
          <WorkspaceColumns
            balance="primary"
            primary={
              <FormField label="Job title or keywords">
                <Input
                  value={filters.query}
                  onChange={(event) => onFiltersChange({ ...filters, query: event.target.value })}
                  placeholder="Platform Engineer"
                  disabled={isLoading}
                />
              </FormField>
            }
            secondary={
              <FormField label="Location (optional)">
                <Input
                  value={filters.location}
                  onChange={(event) => onFiltersChange({ ...filters, location: event.target.value })}
                  placeholder="City or region"
                  disabled={isLoading}
                />
              </FormField>
            }
          />
          <ActionGroup>
            <Checkbox
              checked={filters.remoteOnly}
              label="Remote jobs only"
              onChange={(event) => onFiltersChange({ ...filters, remoteOnly: event.target.checked })}
              disabled={isLoading}
            />
            <Button type="submit" leadingIcon="search" loading={isLoading} disabled={!filters.query.trim()}>
              Search jobs
            </Button>
            {canSave ? (
              <Button variant="secondary" leadingIcon="bookmark" onClick={onSaveSearch} disabled={isLoading}>
                Save search
              </Button>
            ) : null}
          </ActionGroup>
        </Stack>
      </form>
    </WorkspacePanel>
  );
}

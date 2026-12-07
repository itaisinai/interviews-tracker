import { Badge, Button, Inline, MaterialIcon, Text, WorkspacePanel } from "@interviews-tracker/design-system";

export type SavedJobSearch = {
  id: string;
  name: string;
  query: string;
  location: string | null;
  remoteOnly: boolean;
  createdAt: string;
  updatedAt: string;
};

interface SavedSearchesProps {
  searches: SavedJobSearch[];
  onSelectSearch: (search: SavedJobSearch) => void;
  onDeleteSearch: (id: string) => void;
}

export function SavedSearches({ searches, onSelectSearch, onDeleteSearch }: SavedSearchesProps) {
  if (searches.length === 0) {
    return null;
  }

  return (
    <WorkspacePanel title="Saved Searches" actions={<MaterialIcon name="bookmark" tone="muted" />}>
      <Inline wrap alignment="start">
        {searches.map((search) => (
          <Inline key={search.id}>
            <Button variant="secondary" onClick={() => onSelectSearch(search)}>
              <Text as="span" size="detail" weight="medium">
                {search.name}
              </Text>
              {search.remoteOnly && (
                <Badge tone="neutral">
                  <MaterialIcon name="home" size={12} />
                  Remote
                </Badge>
              )}
              {search.location && (
                <Badge tone="neutral">
                  <MaterialIcon name="location_on" size={12} />
                  {search.location}
                </Badge>
              )}
            </Button>
            <Button
              onClick={() => onDeleteSearch(search.id)}
              aria-label={`Delete search: ${search.name}`}
              variant="danger"
              size="icon"
              title="Delete search"
            >
              <MaterialIcon name="close" size={14} tone="danger" />
            </Button>
          </Inline>
        ))}
      </Inline>
    </WorkspacePanel>
  );
}

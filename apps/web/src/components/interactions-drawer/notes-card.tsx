import { ContentList, Inline, MaterialIcon, Surface, Text } from "@interviews-tracker/design-system";

type NotesCardProps = {
  notes: string | null;
};

export function NotesCard({ notes }: NotesCardProps) {
  if (!notes) {
    return null;
  }

  // Parse notes into bullet points if they contain dashes or asterisks
  const lines = notes.split("\n").filter((line) => line.trim());
  const hasBullets = lines.some((line) => /^[-*•]\s/.test(line.trim()));

  return (
    <Surface>
      <Inline after="normal">
        <MaterialIcon name="notes" size={18} tone="muted" />
        <Text as="h3" size="detail" weight="strong">
          Notes
        </Text>
      </Inline>

      {hasBullets ? (
        <ContentList bullets items={lines.map((line) => line.trim().replace(/^[-*•]\s*/, ""))} />
      ) : (
        <Text size="detail" preserveWhitespace>
          {notes}
        </Text>
      )}
    </Surface>
  );
}

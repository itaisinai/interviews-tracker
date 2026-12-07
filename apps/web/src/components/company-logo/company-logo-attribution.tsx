import { Text, TextLink } from "@interviews-tracker/design-system";

export function CompanyLogoAttribution() {
  return (
    <Text as="span" block size="caption" tone="muted">
      <TextLink href="https://www.logo.dev/" target="_blank" rel="noopener noreferrer">
        Logos provided by Logo.dev
      </TextLink>
    </Text>
  );
}

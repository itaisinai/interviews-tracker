import { useMemo } from "react";

import { ContentList, Stack, Text } from "@interviews-tracker/design-system";

interface MarkdownContentProps {
  content: string;
}

export function MarkdownContent({ content }: MarkdownContentProps) {
  const formattedContent = useMemo(() => {
    if (!content) return null;

    const lines = content.split("\n");
    const elements: JSX.Element[] = [];
    let currentParagraph: string[] = [];
    let listItems: string[] = [];
    let inList = false;

    const flushParagraph = () => {
      if (currentParagraph.length > 0) {
        const text = currentParagraph.join(" ").trim();
        if (text) {
          elements.push(
            <Text key={`p-${elements.length}`} after="comfortable">
              {text}
            </Text>
          );
        }
        currentParagraph = [];
      }
    };

    const flushList = () => {
      if (listItems.length > 0) {
        elements.push(
          <Stack key={`ul-${elements.length}`} after="comfortable">
            <ContentList bullets items={listItems} />
          </Stack>
        );
        listItems = [];
        inList = false;
      }
    };

    lines.forEach((line, index) => {
      const trimmed = line.trim();

      // Headers (##, ###, ####)
      if (trimmed.startsWith("#### ")) {
        flushParagraph();
        flushList();
        elements.push(
          <Text key={`h4-${index}`} as="h4" weight="strong" before="spacious" after="normal">
            {trimmed.slice(5)}
          </Text>
        );
      } else if (trimmed.startsWith("### ")) {
        flushParagraph();
        flushList();
        elements.push(
          <Text key={`h3-${index}`} as="h3" size="large" weight="strong" before="spacious" after="normal">
            {trimmed.slice(4)}
          </Text>
        );
      } else if (trimmed.startsWith("## ")) {
        flushParagraph();
        flushList();
        elements.push(
          <Text key={`h2-${index}`} as="h2" size="heading" weight="strong" before="wide" after="comfortable">
            {trimmed.slice(3)}
          </Text>
        );
      } else if (trimmed.startsWith("# ")) {
        flushParagraph();
        flushList();
        elements.push(
          <Text as="h2" size="heading" weight="strong" before="wide" after="comfortable" key={`h1-${index}`}>
            {trimmed.slice(2)}
          </Text>
        );
      }
      // Bullet points (-, *)
      else if (trimmed.match(/^[-*]\s+/)) {
        flushParagraph();
        inList = true;
        listItems.push(trimmed.slice(2));
      }
      // Empty line
      else if (trimmed === "") {
        if (inList) {
          flushList();
        } else {
          flushParagraph();
        }
      }
      // Regular text
      else {
        if (inList) {
          flushList();
        }
        currentParagraph.push(trimmed);
      }
    });

    // Flush remaining content
    flushList();
    flushParagraph();

    return elements;
  }, [content]);

  return <Stack spacing="compact">{formattedContent}</Stack>;
}

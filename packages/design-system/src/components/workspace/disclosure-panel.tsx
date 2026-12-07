import { type ReactNode, useId, useState } from "react";

import { Button } from "../button/index.js";

import { Collapsible } from "./collapsible";

export function DisclosurePanel({
  title,
  icon,
  defaultExpanded = false,
  children,
}: {
  title: string;
  icon?: string;
  defaultExpanded?: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const contentId = useId();

  return (
    <section className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest">
      <Button
        variant="navigation"
        leadingIcon={icon}
        trailingIcon={expanded ? "expand_less" : "expand_more"}
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="min-w-0 flex-1 break-words text-start">{title}</span>
      </Button>
      <Collapsible id={contentId} open={expanded}>
        <div className="min-w-0 border-t border-outline-variant px-4 py-3">{children}</div>
      </Collapsible>
    </section>
  );
}

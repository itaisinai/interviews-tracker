import type { ReactNode } from "react";

import { Button } from "../button/index.js";

export function TimelineRail({ children }: { children: ReactNode }) {
  return <ol className="relative ms-2 grid min-w-0 gap-3 border-s border-outline-variant ps-3 sm:ps-4">{children}</ol>;
}

export function TimelineItem({
  selected = false,
  upcoming = false,
  summary,
  onActivate,
  opensDialog = false,
  actions,
  children,
}: {
  selected?: boolean;
  upcoming?: boolean;
  summary: ReactNode;
  onActivate?: () => void;
  opensDialog?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li
      className={`relative grid min-w-0 gap-2 rounded-lg p-2 ${selected ? "bg-[rgb(var(--color-action-wash))]" : ""} ${onActivate ? "[&_a]:relative [&_a]:z-10" : ""}`}
    >
      <span
        aria-hidden="true"
        className={`absolute -start-[1.125rem] top-5 size-2.5 rounded-full border border-primary sm:-start-[1.375rem] ${upcoming ? "bg-surface-container-lowest" : "bg-primary"}`}
      />
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-48">
          {onActivate ? (
            <Button
              variant="record"
              size="content"
              className="after:absolute after:inset-0 after:cursor-pointer"
              aria-current={selected ? "true" : undefined}
              aria-haspopup={opensDialog ? "dialog" : undefined}
              onClick={onActivate}
            >
              {summary}
            </Button>
          ) : (
            summary
          )}
        </div>
        {onActivate && actions ? <div className="relative z-10">{actions}</div> : actions}
      </div>
      {children}
    </li>
  );
}

export function TimelineHeader({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 [&>button]:mt-2 [&>button_svg]:transition-transform [&>button_svg]:duration-200 [&>button[aria-expanded=true]_svg]:rotate-180 motion-reduce:[&>button_svg]:transition-none">
      {children}
    </div>
  );
}

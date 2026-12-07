import type { ReactNode } from "react";

export function TimelineRail({ children }: { children: ReactNode }) {
  return <ol className="relative ms-2 grid min-w-0 gap-3 border-s border-outline-variant ps-3 sm:ps-4">{children}</ol>;
}

export function TimelineSummary({ children }: { children: ReactNode }) {
  return (
    <div className="[&>a]:block [&>a]:rounded-lg [&>a]:p-2 [&>a]:transition-colors [&>a]:duration-200 motion-reduce:[&>a]:transition-none [&>a:hover]:bg-surface-container-low [&>a:focus-visible]:outline [&>a:focus-visible]:outline-2 [&>a:focus-visible]:outline-primary">
      {children}
    </div>
  );
}

export function TimelineItem({
  interactive = false,
  selected = false,
  upcoming = false,
  summary,
  actions,
  children,
}: {
  interactive?: boolean;
  selected?: boolean;
  upcoming?: boolean;
  summary: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li
      className={`relative grid min-w-0 gap-2 rounded-lg p-2 ${selected ? "bg-[rgb(var(--color-action-wash))]" : ""} ${interactive ? "[&_[data-timeline-row-trigger]]:after:absolute [&_[data-timeline-row-trigger]]:after:inset-0 [&_[data-timeline-row-trigger]]:after:cursor-pointer [&_a]:relative [&_a]:z-10" : ""}`}
    >
      <span
        aria-hidden="true"
        className={`absolute -start-[1.125rem] top-5 size-2.5 rounded-full border border-primary sm:-start-[1.375rem] ${upcoming ? "bg-surface-container-lowest" : "bg-primary"}`}
      />
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-48">{summary}</div>
        {interactive && actions ? <div className="relative z-10">{actions}</div> : actions}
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

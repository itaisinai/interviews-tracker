import type { ReactNode } from "react";

export function TimelineRail({ children }: { children: ReactNode }) {
  return <ol className="relative grid min-w-0 gap-3 border-s border-outline-variant ps-3 sm:ps-4">{children}</ol>;
}

export function TimelineItem({
  selected = false,
  upcoming = false,
  summary,
  actions,
  children,
}: {
  selected?: boolean;
  upcoming?: boolean;
  summary: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li
      className={`relative grid min-w-0 gap-2 rounded-lg p-2 ${selected ? "bg-[rgb(var(--color-action-wash))]" : ""}`}
    >
      <span
        aria-hidden="true"
        className={`absolute -start-[1.125rem] top-5 size-2.5 rounded-full border border-primary sm:-start-[1.375rem] ${upcoming ? "bg-surface-container-lowest" : "bg-primary"}`}
      />
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-48">{summary}</div>
        {actions}
      </div>
      {children}
    </li>
  );
}

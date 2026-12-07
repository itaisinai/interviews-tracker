import type { ReactNode } from "react";

export type DiffReviewRowProps = {
  label: string;
  icon?: ReactNode;
  currentValue: ReactNode;
  newValue: ReactNode;
  isChanged: boolean;
  className?: string;
};

export function DiffReviewRow({ label, icon, currentValue, newValue, isChanged, className = "" }: DiffReviewRowProps) {
  return (
    <section
      className={`grid min-w-0 gap-2 rounded-lg border p-3 ${
        isChanged
          ? "border-primary/45 bg-[rgb(var(--color-action-wash))]"
          : "border-outline-variant bg-surface-container-low"
      } ${className}`}
    >
      <h3 className="flex items-center gap-2 text-label-md font-semibold text-on-surface-variant">
        {icon}
        {label}
      </h3>
      <dl className="grid min-w-0 gap-2 text-body-md sm:grid-cols-2">
        {[
          { caption: "Current", value: currentValue },
          { caption: "Suggested", value: newValue },
        ].map(({ caption, value }) => (
          <div
            key={caption}
            className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-2 sm:grid-cols-1"
          >
            <dt className="text-label-md text-on-surface-variant">{caption}</dt>
            <dd className="break-words [overflow-wrap:anywhere]">{value ?? "Empty"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

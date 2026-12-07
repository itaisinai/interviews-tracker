import type { ReactNode } from "react";

import { spaceBefore, type Spacing } from "./spacing.js";
import { ActionGroup, WorkspacePanel } from "./workspace-layout.js";

export function HighlightBanner({
  caption,
  title,
  detail,
  when,
  action,
}: {
  caption: string;
  title: ReactNode;
  detail: ReactNode;
  when: ReactNode;
  action: ReactNode;
}) {
  return (
    <section
      aria-label={caption}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-[rgb(var(--color-interview-banner))] px-4 py-3 md:px-5 md:py-4"
    >
      <div className="min-w-0">
        <p className="text-label-md font-semibold uppercase text-primary">{caption}</p>
        <p className="break-words text-body-lg font-semibold">{title}</p>
        <p className="break-words text-body-md text-on-surface-variant">{detail}</p>
      </div>
      <ActionGroup>
        {when}
        {action}
      </ActionGroup>
    </section>
  );
}

export function TableIdentity({
  as: Element = "div",
  label,
  detail,
  initials,
  metadata,
  avatarSize = "compact",
}: {
  as?: "div" | "span";
  label: ReactNode;
  detail: ReactNode;
  initials: string;
  metadata?: ReactNode;
  avatarSize?: "compact" | "content";
}) {
  return (
    <Element className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2">
      <span
        aria-hidden="true"
        className={`grid shrink-0 place-items-center rounded-lg bg-[rgb(var(--color-action-wash))] font-semibold text-primary ${avatarSize === "content" ? "w-12 self-stretch text-body-lg" : "h-8 w-8 text-label-md"}`}
      >
        {initials}
      </span>
      <Element className="min-w-0 break-words [overflow-wrap:anywhere]">
        <Element className="block font-semibold text-on-background [&_a:hover]:underline">{label}</Element>
        <Element className="block text-on-surface-variant">{detail}</Element>
      </Element>
      {metadata ? <Element className="col-start-2 block">{metadata}</Element> : null}
    </Element>
  );
}

export function SupportingText({ children }: { children: ReactNode }) {
  return <span className="text-body-md text-on-surface-variant">{children}</span>;
}

export function DetailList({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="divide-y divide-outline-variant">
      {items.map(({ label, value }) => (
        <div key={label} className="grid grid-cols-[minmax(6rem,1fr)_minmax(0,2fr)] items-baseline gap-3 py-2">
          <dt className="text-on-surface-variant">{label}</dt>
          <dd className="break-words [overflow-wrap:anywhere]">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MetricGrid({ items }: { items: ReadonlyArray<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-[repeat(auto-fit,minmax(90px,1fr))] sm:gap-4">
      {items.map(({ label, value }) => (
        <div
          className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-2 sm:p-4"
          key={label}
        >
          <dt className="break-words text-label-md text-on-surface-variant">{label}</dt>
          <dd className="text-2xl font-semibold tabular-nums md:text-headline-md">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function StatusPanel({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <WorkspacePanel title={title}>
      <div className="grid justify-items-start gap-3">
        {description ? <p className="break-words text-body-md text-on-surface-variant">{description}</p> : null}
        {action}
      </div>
    </WorkspacePanel>
  );
}

export function AlertMessage({
  tone = "info",
  title,
  before = "none",
  children,
}: {
  tone?: "info" | "warning" | "error" | "success";
  title?: string;
  before?: Spacing;
  children: ReactNode;
}) {
  const tones = {
    info: "bg-[rgb(var(--color-info-background))] text-[rgb(var(--color-info-text))]",
    warning: "bg-[rgb(var(--color-warning-background))] text-[rgb(var(--color-warning-text))]",
    error: "bg-[rgb(var(--color-danger-background))] text-[rgb(var(--color-danger-text))]",
    success: "bg-[rgb(var(--color-action-wash))] text-primary",
  };
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`grid gap-1 rounded-lg p-3 text-body-md ${tones[tone]} ${spaceBefore[before]}`}
    >
      {title ? <strong>{title}</strong> : null}
      {children}
    </div>
  );
}

export type ProcessStepState = "pending" | "active" | "done" | "error";

export function ProcessSteps({ steps }: { steps: Array<{ label: string; status: ProcessStepState }> }) {
  const tones: Record<ProcessStepState, string> = {
    pending: "bg-outline-variant",
    active: "animate-pulse bg-primary",
    done: "bg-primary",
    error: "bg-error",
  };
  return (
    <ol className="grid gap-2">
      {steps.map(({ label, status }) => (
        <li
          key={label}
          aria-current={status === "active" ? "step" : undefined}
          className="flex items-center gap-3 rounded-lg bg-surface-container-low p-3 text-body-md text-on-surface"
        >
          <span className={`size-2.5 shrink-0 rounded-full ${tones[status]}`} aria-hidden="true" />
          <span className="sr-only">{status === "done" ? "Complete: " : status === "error" ? "Failed: " : ""}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export function ContentList({ items, bullets = false }: { items: ReactNode[]; bullets?: boolean }) {
  return (
    <ul className={`space-y-2 text-body-md ${bullets ? "list-disc ps-5 marker:text-primary" : ""}`}>
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

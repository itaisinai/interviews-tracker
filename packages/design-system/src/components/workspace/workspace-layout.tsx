import type { ReactNode } from "react";

import { spaceAfter, spaceBefore, type Spacing } from "./spacing.js";

export function PageIntro({
  title,
  avatar,
  description,
  actions,
  compactAction = false,
}: {
  title: ReactNode;
  avatar?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  compactAction?: boolean;
}) {
  const titleHeading = (
    <h1 className="min-w-0 break-words text-2xl font-semibold tracking-tight text-on-background md:text-headline-lg [&_button]:[font-size:inherit] [&_a]:transition-colors [&_a:hover]:text-primary">
      {title}
    </h1>
  );
  const heading = avatar ? (
    <Inline spacing="normal">
      {avatar}
      {titleHeading}
    </Inline>
  ) : (
    titleHeading
  );
  const details = description ? <div className="text-body-md text-on-surface-variant">{description}</div> : null;

  if (compactAction) {
    return (
      <header className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 md:mb-6 md:gap-x-5">
        {heading}
        {actions ? <ActionGroup>{actions}</ActionGroup> : null}
        <div className="col-span-2">{details}</div>
      </header>
    );
  }

  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3 md:mb-8 md:items-end md:gap-5">
      <div className="grid min-w-0 gap-1">
        {heading}
        {details}
      </div>
      {actions ? <ActionGroup>{actions}</ActionGroup> : null}
    </header>
  );
}

export function Stack({
  as: Element = "div",
  children,
  spacing = "adaptive",
  before = "none",
  after = "none",
  scroll = false,
}: {
  as?: "div" | "span";
  children: ReactNode;
  before?: Spacing;
  after?: Spacing;
  scroll?: boolean;
  spacing?: "adaptive" | "tight" | "compact" | "normal" | "comfortable" | "roomy" | "spacious";
}) {
  const spaces = {
    adaptive: "grid gap-4 md:gap-5",
    tight: "space-y-1",
    compact: "space-y-2",
    normal: "space-y-3",
    comfortable: "space-y-4",
    roomy: "space-y-6",
    spacious: "space-y-8",
  };
  return (
    <Element
      className={`min-w-0 ${Element === "span" && spacing !== "adaptive" ? "block" : ""} ${spaces[spacing]} ${spaceBefore[before]} ${spaceAfter[after]} ${scroll ? "max-h-[25rem] overflow-auto" : ""}`}
    >
      {children}
    </Element>
  );
}

export function ActionGroup({ children }: { children: ReactNode }) {
  return <Inline wrap>{children}</Inline>;
}

export function Inline({
  as: Element = "div",
  children,
  wrap = false,
  before = "none",
  after = "none",
  spacing = "compact",
  alignment = "center",
  justify = "start",
}: {
  as?: "div" | "span";
  children: ReactNode;
  wrap?: boolean;
  before?: Spacing;
  after?: Spacing;
  spacing?: "tight" | "compact" | "normal" | "roomy";
  alignment?: "center" | "start" | "end" | "baseline";
  justify?: "start" | "end" | "between" | "center";
}) {
  const spaces = { tight: "gap-1", compact: "gap-2", normal: "gap-3", roomy: "gap-4" };
  const items = { center: "items-center", start: "items-start", end: "items-end", baseline: "items-baseline" };
  const positions = {
    start: "justify-start",
    end: "justify-end",
    between: "justify-between",
    center: "justify-center",
  };
  return (
    <Element
      className={`flex min-w-0 ${wrap ? "flex-wrap" : ""} ${spaces[spacing]} ${items[alignment]} ${positions[justify]} ${spaceBefore[before]} ${spaceAfter[after]}`}
    >
      {children}
    </Element>
  );
}

export function ListToolbar({
  search,
  filters,
  sort,
  direction,
}: {
  search: ReactNode;
  filters: ReactNode;
  sort: ReactNode;
  direction?: ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 min-[435px]:grid-cols-[minmax(0,1fr)_auto] md:flex md:flex-wrap">
      <div className="min-w-0 min-[435px]:col-span-2 md:max-w-80 md:flex-1 md:basis-44">{search}</div>
      <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-2 min-[435px]:col-span-1">
        {filters}
        {direction}
      </div>
      <div className="col-start-2 row-start-1 min-[435px]:row-start-2">{sort}</div>
    </div>
  );
}

export function WorkspacePanel({
  title,
  actions,
  children,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="grid min-w-0 gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5">
      {title || actions ? (
        <header className="flex flex-wrap items-center justify-between gap-2">
          {title ? <h2 className="text-title-md font-semibold">{title}</h2> : null}
          {actions}
        </header>
      ) : null}
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function WorkspaceColumns({
  primary,
  secondary,
  balance = "balanced",
}: {
  primary: ReactNode;
  secondary: ReactNode;
  balance?: "balanced" | "primary" | "secondary";
}) {
  const layout = {
    balanced: "lg:grid-cols-2",
    primary: "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]",
    secondary: "lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)]",
  };
  return (
    <div className={`grid min-w-0 items-start gap-4 md:gap-5 ${layout[balance]}`}>
      <div className="min-w-0">{primary}</div>
      <div className="min-w-0">{secondary}</div>
    </div>
  );
}

export function RecordList({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-0 divide-y divide-outline-variant/75 [&>a]:block [&>a]:rounded-lg [&>a]:p-2 [&>a:hover]:bg-surface-container-low">
      {children}
    </div>
  );
}

export function PanelGrid({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

export function FieldAction({ field, action }: { field: ReactNode; action: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      {field}
      {action}
    </div>
  );
}

export function DateTimeFieldLayout({ date, start, end }: { date: ReactNode; start: ReactNode; end: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-2 items-start gap-2">
      <div className="col-span-2 min-w-0">{date}</div>
      <div className="min-w-0">{start}</div>
      <div className="min-w-0">{end}</div>
    </div>
  );
}

export function FormGrid({
  children,
  before = "none",
  collapseAt = "wide",
  columns = 2,
}: {
  children: ReactNode;
  before?: Spacing;
  collapseAt?: "compact" | "medium" | "wide" | "never";
  columns?: 2 | 3;
}) {
  const layouts = {
    never: "",
    compact: columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3",
    medium: columns === 2 ? "md:grid-cols-2" : "md:grid-cols-3",
    wide: columns === 2 ? "lg:grid-cols-2" : "lg:grid-cols-3",
  };
  return <div className={`grid min-w-0 gap-4 ${layouts[collapseAt]} ${spaceBefore[before]}`}>{children}</div>;
}

export function PanelActions({ children }: { children: ReactNode }) {
  return (
    <div className="mt-2 border-t border-outline-variant pt-4">
      <Inline wrap justify="between" spacing="normal">
        {children}
      </Inline>
    </div>
  );
}

export function FlexItem({ children }: { children: ReactNode }) {
  return <div className="min-w-0 flex-1">{children}</div>;
}

export function RangeFields({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      {children}
    </div>
  );
}

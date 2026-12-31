import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";

import type { IconTone } from "../material-icon/icon.js";
import { MaterialIcon } from "../material-icon/index.js";
import { useOverlaySnapshot } from "../overlay/overlay-motion.js";

import { Collapsible } from "./collapsible";
import { DisclosurePanel } from "./disclosure-panel";

type WorkspaceMenuProps = {
  id: string;
  open: boolean;
  onEscape: () => void;
};

/** A problem that needs the user, shown on every page until it is fixed. */
export type WorkspaceNotice = {
  icon: string;
  message: string;
  /** Shown in the header, where there is room for a full label. */
  action: ReactNode;
  /** Shown beside the message in the strip that replaces the header action on narrow screens. */
  compactAction: ReactNode;
};

type WorkspaceShellProps = {
  brand: ReactNode;
  mobileBrand?: ReactNode;
  mobileControls?: ReactNode;
  sidebarControl: ReactNode;
  sidebarMenu: WorkspaceMenuProps;
  mobileMenu: WorkspaceMenuProps & { contents: ReactNode; onOutside: () => void };
  navigation: ReactNode;
  mobileNavigation: ReactNode;
  account: ReactNode;
  search: ReactNode;
  notice?: WorkspaceNotice;
  headerActions: ReactNode;
  breadcrumbs?: ReactNode;
  children: ReactNode;
};

const workspaceContentWidth = "mx-auto w-full min-w-0 max-w-[1280px] px-4 sm:px-6";

export function WorkspaceShell({
  brand,
  mobileBrand = brand,
  mobileControls,
  sidebarControl,
  sidebarMenu,
  mobileMenu,
  navigation,
  mobileNavigation,
  account,
  search,
  notice,
  headerActions,
  breadcrumbs,
  children,
}: WorkspaceShellProps) {
  const workspace = useRef<HTMLDivElement>(null);
  // Keeps the last notice on screen while it closes
  const shownNotice = useOverlaySnapshot(Boolean(notice), notice);
  const header = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const root = workspace.current;
    const toolbar = header.current;
    if (!root || !toolbar) return;
    const measure = () => root.style.setProperty("--workspace-header-height", `${toolbar.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  const mobileTrigger = useRef<HTMLDivElement>(null);
  const mobilePanel = useRef<HTMLDivElement>(null);
  const mobileMenuOpen = mobileMenu.open;
  const dismissMobileMenu = mobileMenu.onOutside;
  useEffect(() => {
    if (!mobileMenuOpen) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!mobileTrigger.current?.contains(target) && !mobilePanel.current?.contains(target)) {
        dismissMobileMenu();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [mobileMenuOpen, dismissMobileMenu]);

  return (
    <div
      ref={workspace}
      data-workspace-layout
      className="min-h-dvh bg-background pt-[var(--dev-banner-height,0px)] text-on-background"
    >
      <header
        ref={header}
        className="sticky top-[var(--dev-banner-height,0px)] z-40 border-b border-outline-variant bg-surface-container-lowest"
      >
        <div className="flex min-h-16 items-center justify-between gap-2 px-4 md:ps-5 md:pe-6">
          <div className="hidden min-w-0 items-center gap-2 md:flex">
            {brand}
            <div className="shrink-0">{sidebarControl}</div>
          </div>
          <div className="flex min-w-0 items-center gap-2 md:hidden">
            {mobileControls ? <div ref={mobileTrigger}>{mobileControls}</div> : null}
            {mobileBrand}
          </div>
          <div className="hidden min-w-0 flex-1 md:block md:max-w-md">{search}</div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <div className="hidden md:contents">
              <Collapsible open={Boolean(notice)} axis="inline">
                {shownNotice?.action}
              </Collapsible>
            </div>
            {headerActions}
          </div>
        </div>
        <p role="status" className="sr-only">
          {notice?.message}
        </p>
        <div className="md:hidden">
          <Collapsible open={Boolean(notice)}>
            {shownNotice ? (
              <div className="flex items-center justify-between gap-3 border-t border-outline-variant bg-warning-container px-4 py-1.5 text-body-md font-semibold text-on-warning-container">
                {/* The status above already announces this message */}
                <span aria-hidden="true" className="flex min-w-0 items-center gap-2">
                  <MaterialIcon name={shownNotice.icon} size={18} />
                  {shownNotice.message}
                </span>
                <div className="shrink-0">{shownNotice.compactAction}</div>
              </div>
            ) : null}
          </Collapsible>
        </div>
        {breadcrumbs ? (
          <div data-workspace-columns data-sidebar-open={sidebarMenu.open} className="border-t border-outline-variant">
            <div className={`${workspaceContentWidth} col-start-2 py-2`}>{breadcrumbs}</div>
          </div>
        ) : null}
        <div className="pointer-events-none absolute inset-x-0 top-full overflow-hidden md:hidden">
          <div ref={mobilePanel} className="mr-auto w-[min(18rem,calc(100vw-2rem))]">
            <SlidingWorkspaceMenu id={mobileMenu.id} open={mobileMenuOpen} onEscape={mobileMenu.onEscape}>
              {mobileMenu.contents}
            </SlidingWorkspaceMenu>
          </div>
        </div>
      </header>
      <div data-workspace-columns data-sidebar-open={sidebarMenu.open}>
        <aside className="sticky top-[calc(var(--dev-banner-height,0px)+var(--workspace-header-height,4rem))] hidden h-[calc(100dvh-var(--dev-banner-height,0px)-var(--workspace-header-height,4rem))] min-w-0 self-start border-e border-outline-variant bg-surface-container-low md:block">
          <div
            id={sidebarMenu.id}
            className="h-full overflow-y-auto p-3"
            onKeyDown={(event) => {
              if (sidebarMenu.open && event.key === "Escape") {
                event.stopPropagation();
                sidebarMenu.onEscape();
              }
            }}
          >
            <nav
              aria-label="Workspace"
              className="grid gap-1 [&_a[aria-current]]:bg-[rgb(var(--color-action-wash))] [&_a[aria-current]]:font-semibold [&_a[aria-current]]:text-primary [&_a]:grid [&_a]:min-h-11 [&_a]:min-w-0 [&_a]:grid-cols-[2rem_minmax(0,1fr)] [&_a]:items-center [&_a]:gap-2 [&_a]:rounded-lg [&_a]:px-2 [&_a]:text-on-surface-variant [&_a>svg]:justify-self-center [&_a:hover]:bg-surface-container"
            >
              {navigation}
            </nav>
            <div className="mt-3 grid gap-2 border-t border-outline-variant pt-3">{account}</div>
          </div>
        </aside>
        <main className={`${workspaceContentWidth} pb-24 pt-5 md:pb-10 md:pt-7`}>{children}</main>
      </div>
      <nav
        aria-label="Mobile workspace"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-outline-variant bg-surface-container-lowest pb-[env(safe-area-inset-bottom)] md:hidden [&_a[aria-current]]:border-primary [&_a[aria-current]]:text-primary [&_a]:flex [&_a]:min-h-14 [&_a]:min-w-0 [&_a]:flex-col [&_a]:items-center [&_a]:justify-center [&_a]:gap-1 [&_a]:border-t-2 [&_a]:border-transparent [&_a]:text-center [&_a]:text-[12px] [&_a]:leading-tight [&_a]:text-on-surface-variant"
      >
        {mobileNavigation}
      </nav>
    </div>
  );
}

function SlidingWorkspaceMenu({ id, open, onEscape, children }: WorkspaceMenuProps & { children: ReactNode }) {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (menu.current) menu.current.inert = !open;
  }, [open]);

  return (
    <div
      ref={menu}
      id={id}
      data-workspace-menu="mobile"
      data-expanded={open}
      className="pointer-events-auto max-h-[min(60dvh,calc(100dvh-var(--workspace-header-height,4rem)-var(--dev-banner-height,0px)))] overflow-y-auto rounded-ee-xl border border-outline-variant bg-surface-container-lowest px-4 py-3 shadow-lg"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.stopPropagation();
          onEscape();
        }
      }}
    >
      {children}
    </div>
  );
}

export function WorkspaceBrand({ name, compact = false }: { name: string; compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2 font-semibold">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[rgb(var(--color-action-wash))] text-primary">
        <MaterialIcon name="work_outline" />
      </span>
      {compact ? <span className="sr-only">{name}</span> : <span className="truncate">{name}</span>}
    </div>
  );
}

export function WorkspaceAvatar({
  name,
  initials,
  src,
  hideOnMobile = false,
}: {
  name: string;
  initials: string;
  src?: string | null;
  hideOnMobile?: boolean;
}) {
  return (
    <span
      title={name}
      className={`size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[rgb(var(--color-action-wash))] text-label-md font-semibold text-primary ${hideOnMobile ? "hidden md:grid" : "grid"}`}
    >
      {src ? (
        <img alt={name} src={src} className="size-full object-cover" />
      ) : (
        <span aria-label={name}>{initials}</span>
      )}
    </span>
  );
}

export type AccessPanelTone = "neutral" | "info" | "warning" | "error";

const accessPanelToneStyles: Record<AccessPanelTone, { tile: string; icon: IconTone }> = {
  neutral: { tile: "bg-surface-container", icon: "muted" },
  info: { tile: "bg-[rgb(var(--color-info-background))]", icon: "info" },
  warning: { tile: "bg-warning-container", icon: "warning" },
  error: { tile: "bg-error-container", icon: "danger" },
};

export function AccessPanel({
  title,
  description,
  brand,
  tone = "neutral",
  icon,
  details,
  children,
}: {
  title: string;
  description: string;
  brand?: ReactNode;
  tone?: AccessPanelTone;
  /** MaterialIcon name shown in a status tile above the title. */
  icon?: string;
  /** Raw diagnostic text, collapsed behind a "Technical details" disclosure. */
  details?: { label?: string; content: string };
  children?: ReactNode;
}) {
  const toneStyle = accessPanelToneStyles[tone];
  const isAlert = tone === "warning" || tone === "error";

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10 text-on-background">
      <section className="grid w-full min-w-0 max-w-md grid-cols-[minmax(0,1fr)] gap-5 justify-self-center rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 sm:p-8">
        {brand ? (
          <>
            {brand}
            <hr className="border-outline-variant" />
          </>
        ) : null}
        <div className="grid min-w-0 gap-4">
          {icon ? (
            <span aria-hidden="true" className={`grid size-12 place-items-center rounded-xl ${toneStyle.tile}`}>
              <MaterialIcon name={icon} size={24} tone={toneStyle.icon} />
            </span>
          ) : null}
          <div className="min-w-0" role={isAlert ? "alert" : undefined}>
            <h1 className="text-headline-md font-semibold tracking-tight">{title}</h1>
            <p className="mt-2 text-body-md text-on-surface-variant [overflow-wrap:anywhere]">{description}</p>
          </div>
        </div>
        {children ? <div className="grid min-w-0 gap-2">{children}</div> : null}
        {details ? (
          <DisclosurePanel title={details.label ?? "Technical details"} icon="code">
            <pre className="whitespace-pre-wrap font-mono text-label-md text-on-surface-variant [overflow-wrap:anywhere] select-all">
              {details.content}
            </pre>
          </DisclosurePanel>
        ) : null}
      </section>
    </main>
  );
}

export function EnvironmentBanner({ children }: { children: ReactNode }) {
  return (
    <div
      data-environment-banner
      className="fixed inset-x-0 top-0 z-[9999] flex h-12 items-center justify-center overflow-hidden bg-warning-container px-4 text-center font-semibold text-on-warning-container"
    >
      {children}
    </div>
  );
}

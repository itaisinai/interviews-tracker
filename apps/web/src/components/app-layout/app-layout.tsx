import { createContext, Suspense, useContext, useId, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { useAuth0 } from "@auth0/auth0-react";

import {
  type BreadcrumbItem,
  Breadcrumbs,
  Button,
  IconButton,
  Inline,
  MaterialIcon,
  PageLoadingState,
  RecordList,
  Stack,
  TextLink,
  WorkspaceAvatar,
  WorkspaceBrand,
  WorkspaceShell,
} from "@interviews-tracker/design-system";

import { initials } from "../../lib/format";
import { signOutUser } from "../../lib/sign-out";
import { useWorkspaceTheme } from "../../lib/workspace-theme";
import { GmailConnectProvider } from "../gmail-connect-provider";
import { NotificationsBell } from "../notifications";
import { TelegramBot } from "../telegram-bot";

import { AppErrorBoundary } from "./app-error-boundary";
import { GlobalSearchBox } from "./global-search-box";
import { useGmailReconnectNotice } from "./use-gmail-reconnect-notice";

const BreadcrumbsContext = createContext<{
  breadcrumbs: BreadcrumbItem[];
  setBreadcrumbs: (items: BreadcrumbItem[]) => void;
}>({
  breadcrumbs: [],
  setBreadcrumbs: () => {},
});

export function useBreadcrumbs() {
  return useContext(BreadcrumbsContext);
}

const nav = [
  { to: "/", label: "Dashboard", icon: "dashboard", mobile: true },
  { to: "/opportunities", label: "Opportunities", icon: "work", mobile: true },
  { to: "/interactions", label: "Interactions", icon: "forum", mobile: true },
  { to: "/companies", label: "Companies", icon: "business" },
  { to: "/job-searcher", label: "Job Searcher", icon: "manage_search" },
  { to: "/search", label: "Search", icon: "search", mobile: true },
  { to: "/notifications", label: "Notifications", icon: "notifications" },
  { to: "/settings", label: "Settings", icon: "settings", mobile: true },
  { to: "/opportunities/new", label: "New Opportunity", icon: "add_circle" },
];

function WorkspaceNavigation({ mobile = false, compact = false }: { mobile?: boolean; compact?: boolean }) {
  return nav
    .filter((item) => !mobile || item.mobile)
    .map((item) => (
      <TextLink
        as={NavLink}
        key={item.to}
        to={item.to}
        end={item.to === "/"}
        aria-label={item.label}
        title={compact ? item.label : undefined}
      >
        {({ isActive }) => (
          <>
            <MaterialIcon name={item.icon} filled={isActive} />
            {!compact && item.label}
          </>
        )}
      </TextLink>
    ));
}

export function AppLayout() {
  return (
    <GmailConnectProvider>
      <AppWorkspace />
    </GmailConnectProvider>
  );
}

function AppWorkspace() {
  const notice = useGmailReconnectNotice();
  const { logout, user } = useAuth0();
  const location = useLocation();
  const [showMore, setShowMore] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const sidebarMenuId = useId();
  const mobileMenuId = useId();
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([]);
  const [theme, toggleTheme] = useWorkspaceTheme();
  const displayName = user?.name ?? user?.email ?? "User";
  function closeMobileMenuAndFocus() {
    setShowMore(false);
    mobileToggle.current?.focus({ preventScroll: true });
  }

  return (
    <BreadcrumbsContext.Provider value={{ breadcrumbs, setBreadcrumbs }}>
      <WorkspaceShell
        brand={<WorkspaceBrand name="Interview Tracker" />}
        mobileBrand={<WorkspaceBrand name="Interview Tracker" />}
        mobileControls={
          <IconButton
            ref={mobileToggle}
            icon="menu"
            label="More workspace destinations"
            variant="ghost"
            aria-controls={mobileMenuId}
            aria-expanded={showMore}
            onClick={() => setShowMore((open) => !open)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setShowMore(false);
            }}
          />
        }
        mobileMenu={{
          id: mobileMenuId,
          open: showMore,
          onOutside: () => setShowMore(false),
          onEscape: closeMobileMenuAndFocus,
          contents: (
            <Stack>
              <nav aria-label="More workspace destinations">
                <RecordList>
                  {nav
                    .filter((item) => !item.mobile)
                    .map((item) => (
                      <TextLink as={NavLink} key={item.to} to={item.to} onClick={closeMobileMenuAndFocus}>
                        <Inline as="span">
                          <MaterialIcon name={item.icon} />
                          {item.label}
                        </Inline>
                      </TextLink>
                    ))}
                </RecordList>
              </nav>
              <Button variant="secondary" leadingIcon="logout" onClick={() => signOutUser(logout)}>
                Sign out
              </Button>
            </Stack>
          ),
        }}
        sidebarControl={
          <IconButton
            ref={sidebarToggle}
            variant="ghost"
            icon="menu"
            label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-controls={sidebarMenuId}
            aria-expanded={!sidebarCollapsed}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSidebarCollapsed(true);
            }}
          />
        }
        sidebarMenu={{
          id: sidebarMenuId,
          open: !sidebarCollapsed,
          onEscape: () => {
            setSidebarCollapsed(true);
            sidebarToggle.current?.focus({ preventScroll: true });
          },
        }}
        navigation={<WorkspaceNavigation compact={sidebarCollapsed} />}
        mobileNavigation={<WorkspaceNavigation mobile />}
        account={
          <Button
            variant="ghost"
            leadingIcon="logout"
            aria-label="Sign out"
            title="Sign out"
            onClick={() => signOutUser(logout)}
          >
            {!sidebarCollapsed && "Sign out"}
          </Button>
        }
        search={<GlobalSearchBox placeholder="Search workspace" key={location.pathname} />}
        notice={notice}
        headerActions={
          <>
            <IconButton
              label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              variant="ghost"
              icon={theme === "dark" ? "light_mode" : "dark_mode"}
              onClick={toggleTheme}
            />
            <NotificationsBell />
            <WorkspaceAvatar
              name={displayName}
              initials={initials(displayName) || "U"}
              src={user?.picture}
              hideOnMobile
            />
          </>
        }
        breadcrumbs={breadcrumbs.length > 0 ? <Breadcrumbs items={breadcrumbs} /> : undefined}
      >
        <AppErrorBoundary resetKey={location.key}>
          <Suspense fallback={<PageLoadingState title="Workspace page" />}>
            <Outlet />
          </Suspense>
        </AppErrorBoundary>
      </WorkspaceShell>
      <TelegramBot />
    </BreadcrumbsContext.Provider>
  );
}

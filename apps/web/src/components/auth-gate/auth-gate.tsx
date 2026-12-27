import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { Auth0Provider, useAuth0 } from "@auth0/auth0-react";

import { AccessPanel, Button, DetailList, WorkspaceBrand } from "@interviews-tracker/design-system";

import { setAccessDeniedHandler, setAccessTokenGetter } from "../../lib/api";
import { CurrentUserContext } from "../../lib/current-user";
import { queryClient } from "../../lib/query-client";
import { signOutUser } from "../../lib/sign-out";

import { DevModeAuthBypass } from "./dev-mode-bypass";

const brand = <WorkspaceBrand name="Interview Tracker" />;

const devModeBypassAuth = import.meta.env.VITE_DEV_MODE_BYPASS_AUTH === "true";
const devModeUserEmail = (import.meta.env.VITE_DEV_MODE_USER_EMAIL as string | undefined)?.trim() || "dev@local.test";

const auth0Domain = import.meta.env.VITE_AUTH0_DOMAIN as string | undefined;
const auth0ClientId = import.meta.env.VITE_AUTH0_CLIENT_ID as string | undefined;
const auth0Audience = import.meta.env.VITE_AUTH0_AUDIENCE as string | undefined;

const tokenAuthorizationParams = {
  audience: auth0Audience,
  scope: "openid profile email",
};

/** Auth0 error codes that mean the session is gone and a fresh sign-in will fix it. */
const reloginErrorCodes = [
  "login_required",
  "consent_required",
  "interaction_required",
  "missing_refresh_token",
  "invalid_grant",
];
const knownErrorCodes = [...reloginErrorCodes, "access_denied"];

const autoReloginKey = "auth:auto-relogin-at";
const autoReloginWindowMs = 60_000;

type AuthFailure = { code: string | undefined; message: string; details: string };

function describeAuthError(error: unknown, fallbackMessage: string): AuthFailure {
  const message = error instanceof Error ? error.message : fallbackMessage;
  const reportedCode = (error as { error?: unknown } | null)?.error;
  const code =
    typeof reportedCode === "string" && reportedCode
      ? reportedCode
      : knownErrorCodes.find((candidate) => message.includes(candidate));

  return { code, message, details: `Error code: ${code ?? "unknown"}\n${message}` };
}

function readAutoReloginAt() {
  try {
    return Number(window.sessionStorage.getItem(autoReloginKey)) || 0;
  } catch {
    return 0;
  }
}

function writeAutoReloginAt(value: number | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(autoReloginKey);
    else window.sessionStorage.setItem(autoReloginKey, String(value));
  } catch {
    // Storage can be unavailable (private mode); the guard then degrades to no guard.
  }
}

type TokenFailure = AuthFailure & { kind: "relogin" | "relogin-blocked" | "unknown" };

function AuthenticatedOnly({ children }: { children: ReactNode }) {
  const { error, getAccessTokenSilently, isAuthenticated, isLoading, loginWithRedirect, logout, user } = useAuth0();
  const [isTokenGetterReady, setIsTokenGetterReady] = useState(false);
  const [tokenFailure, setTokenFailure] = useState<TokenFailure | null>(null);
  const [tokenAttempt, setTokenAttempt] = useState(0);
  const userId = user?.email?.trim().toLowerCase() || user?.sub || null;
  // The API decides who may use the workspace; remember which account it refused
  const [deniedUser, setDeniedUser] = useState<string | null>(null);
  const isDenied = Boolean(userId && deniedUser === userId);

  // Auth0 can swap the account under a running tab (signed in elsewhere): drop the other one's cache
  const previousUser = useRef(userId);
  if (previousUser.current !== userId) {
    if (previousUser.current) queryClient.clear();
    previousUser.current = userId;
  }

  const signIn = useCallback(
    () =>
      loginWithRedirect({
        authorizationParams: { ...tokenAuthorizationParams, connection: "google-oauth2" },
        appState: { returnTo: window.location.pathname + window.location.search },
      }),
    [loginWithRedirect]
  );
  const signOut = () => signOutUser(logout);

  useEffect(() => {
    let cancelled = false;

    async function prepareToken() {
      if (!isAuthenticated) {
        setAccessTokenGetter(undefined);
        setIsTokenGetterReady(false);
        setTokenFailure(null);
        return;
      }

      try {
        setIsTokenGetterReady(false);
        setTokenFailure(null);

        const token = await getAccessTokenSilently({ authorizationParams: tokenAuthorizationParams });

        if (!token) {
          throw new Error("Auth0 returned an empty access token");
        }

        if (cancelled) return;

        writeAutoReloginAt(null);
        setAccessDeniedHandler(() => setDeniedUser(userId));
        setAccessTokenGetter(() => getAccessTokenSilently({ authorizationParams: tokenAuthorizationParams }));
        setIsTokenGetterReady(true);
      } catch (caught) {
        if (cancelled) return;

        setAccessTokenGetter(undefined);
        setIsTokenGetterReady(false);

        const failure = describeAuthError(caught, "Failed to get Auth0 access token");

        if (!failure.code || !reloginErrorCodes.includes(failure.code)) {
          setTokenFailure({ ...failure, kind: "unknown" });
          return;
        }

        const now = Date.now();
        if (now - readAutoReloginAt() < autoReloginWindowMs) {
          setTokenFailure({ ...failure, kind: "relogin-blocked" });
          return;
        }

        writeAutoReloginAt(now);
        setTokenFailure({ ...failure, kind: "relogin" });
        try {
          await signIn();
        } catch (redirectError) {
          if (cancelled) return;
          setTokenFailure({ ...describeAuthError(redirectError, "Failed to start sign-in"), kind: "unknown" });
        }
      }
    }

    void prepareToken();

    return () => {
      cancelled = true;
      setAccessDeniedHandler(undefined);
      setAccessTokenGetter(undefined);
      setIsTokenGetterReady(false);
    };
    // tokenAttempt re-runs token acquisition when the user presses "Try again".
  }, [getAccessTokenSilently, isAuthenticated, signIn, tokenAttempt, userId]);

  if (isLoading) {
    return (
      <AccessPanel
        brand={brand}
        title="Checking your session"
        description="One moment while we confirm you're signed in."
      />
    );
  }

  if (error) {
    const failure = describeAuthError(error, error.message);

    if (failure.code === "access_denied") {
      return (
        <AccessPanel
          brand={brand}
          tone="warning"
          icon="block"
          title="Sign-in was cancelled"
          description="You didn't finish signing in with Google."
          details={{ content: failure.details }}
        >
          <Button variant="primary" layout="full" leadingIcon="login" onClick={() => void signIn()}>
            Try again
          </Button>
        </AccessPanel>
      );
    }

    return (
      <AccessPanel
        brand={brand}
        tone="error"
        icon="error"
        title="We couldn't sign you in"
        description="Something went wrong while signing in. Try again in a moment."
        details={{ content: failure.details }}
      >
        <Button variant="primary" layout="full" leadingIcon="login" onClick={() => void signIn()}>
          Try again
        </Button>
        <Button variant="secondary" layout="full" leadingIcon="logout" onClick={signOut}>
          Sign out
        </Button>
      </AccessPanel>
    );
  }

  if (!isAuthenticated) {
    return (
      <AccessPanel
        brand={brand}
        title="Sign in to Interview Tracker"
        description="Use your authorized Google account to continue."
      >
        <Button variant="primary" layout="full" leadingIcon="login" onClick={() => void signIn()}>
          Continue with Google
        </Button>
      </AccessPanel>
    );
  }

  if (isDenied) {
    return (
      <AccessPanel
        brand={brand}
        tone="warning"
        icon="person_off"
        title="This account doesn't have access"
        description={`${user?.email ?? "This Google account"} isn't authorized for this workspace.`}
      >
        <DetailList items={[{ label: "Account", value: user?.email ?? "No email returned by Auth0" }]} />
        <Button variant="primary" layout="full" leadingIcon="logout" onClick={signOut}>
          Use a different account
        </Button>
      </AccessPanel>
    );
  }

  if (tokenFailure?.kind === "relogin") {
    return (
      <AccessPanel
        brand={brand}
        icon="login"
        title="Signing you in again"
        description="Your session expired, so we're taking you to Google sign-in."
        details={{ content: tokenFailure.details }}
      />
    );
  }

  if (tokenFailure?.kind === "relogin-blocked") {
    return (
      <AccessPanel
        brand={brand}
        tone="warning"
        icon="schedule"
        title="Your session expired"
        description="Sign in again to pick up where you left off."
        details={{ content: tokenFailure.details }}
      >
        <Button variant="primary" layout="full" leadingIcon="login" onClick={() => void signIn()}>
          Sign in again
        </Button>
        <Button variant="secondary" layout="full" leadingIcon="logout" onClick={signOut}>
          Use a different account
        </Button>
      </AccessPanel>
    );
  }

  if (tokenFailure) {
    return (
      <AccessPanel
        brand={brand}
        tone="error"
        icon="error"
        title="We couldn't connect to your workspace"
        description="You're signed in, but we couldn't reach your data. Try again, or sign out and back in."
        details={{ content: tokenFailure.details }}
      >
        <Button
          variant="primary"
          layout="full"
          leadingIcon="refresh"
          onClick={() => setTokenAttempt((attempt) => attempt + 1)}
        >
          Try again
        </Button>
        <Button variant="secondary" layout="full" leadingIcon="logout" onClick={signOut}>
          Sign out
        </Button>
      </AccessPanel>
    );
  }

  if (!isTokenGetterReady || !userId) {
    return (
      <AccessPanel
        brand={brand}
        title="Getting your workspace ready"
        description="Connecting to your interview data."
      />
    );
  }

  return (
    <CurrentUserContext.Provider key={userId} value={userId}>
      {children}
    </CurrentUserContext.Provider>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  // Dev mode bypass - check FIRST before Auth0 validation
  if (devModeBypassAuth) {
    return <DevModeAuthBypass userEmail={devModeUserEmail}>{children}</DevModeAuthBypass>;
  }

  if (!auth0Domain || !auth0ClientId || !auth0Audience) {
    const missing = Object.entries({
      VITE_AUTH0_DOMAIN: auth0Domain,
      VITE_AUTH0_CLIENT_ID: auth0ClientId,
      VITE_AUTH0_AUDIENCE: auth0Audience,
    })
      .filter(([, value]) => !value)
      .map(([name]) => name);

    return (
      <AccessPanel
        brand={brand}
        tone="error"
        icon="settings"
        title="Sign-in isn't set up"
        description="This deployment is missing its authentication settings."
        details={{ content: `Missing environment variables: ${missing.join(", ")}` }}
      />
    );
  }

  return (
    <Auth0Provider
      domain={auth0Domain}
      clientId={auth0ClientId}
      cacheLocation="localstorage"
      useRefreshTokens
      authorizationParams={{
        audience: auth0Audience,
        redirect_uri: window.location.origin,
        scope: "openid profile email",
      }}
      onRedirectCallback={(appState) => {
        window.history.replaceState({}, document.title, appState?.returnTo ?? window.location.pathname);
      }}
    >
      <AuthenticatedOnly>{children}</AuthenticatedOnly>
    </Auth0Provider>
  );
}

import { type ReactNode, useEffect, useState } from "react";

import { Auth0Provider, useAuth0 } from "@auth0/auth0-react";

import { AccessPanel, Button, DetailList, MaterialIcon, WorkspaceBrand } from "@interviews-tracker/design-system";

import { setAccessTokenGetter } from "../../lib/api";

import { DevModeAuthBypass } from "./dev-mode-bypass";

const brand = <WorkspaceBrand name="Interview Tracker" />;

const devModeBypassAuth = import.meta.env.VITE_DEV_MODE_BYPASS_AUTH === "true";
const devModeUserEmail = (import.meta.env.VITE_DEV_MODE_USER_EMAIL as string | undefined)?.trim() || "dev@local.test";

const auth0Domain = import.meta.env.VITE_AUTH0_DOMAIN as string | undefined;
const auth0ClientId = import.meta.env.VITE_AUTH0_CLIENT_ID as string | undefined;
const auth0Audience = import.meta.env.VITE_AUTH0_AUDIENCE as string | undefined;
const allowedEmail = (import.meta.env.VITE_ALLOWED_EMAIL as string | undefined)?.trim().toLowerCase();

function AuthenticatedOnly({ children }: { children: ReactNode }) {
  const { error, getAccessTokenSilently, isAuthenticated, isLoading, loginWithRedirect, user } = useAuth0();
  const [isTokenGetterReady, setIsTokenGetterReady] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const email = user?.email?.trim().toLowerCase();
  const hasAllowedEmail = Boolean(allowedEmail && email && email === allowedEmail);

  useEffect(() => {
    let cancelled = false;

    async function prepareToken() {
      if (!isAuthenticated || !hasAllowedEmail) {
        setAccessTokenGetter(undefined);
        setIsTokenGetterReady(false);
        setTokenError(null);
        return;
      }

      try {
        setIsTokenGetterReady(false);
        setTokenError(null);

        const token = await getAccessTokenSilently({
          authorizationParams: {
            audience: auth0Audience,
            scope: "openid profile email",
          },
        });

        if (!token) {
          throw new Error("Auth0 returned an empty access token");
        }

        if (cancelled) return;

        setAccessTokenGetter(() =>
          getAccessTokenSilently({
            authorizationParams: {
              audience: auth0Audience,
              scope: "openid profile email",
            },
          })
        );

        setIsTokenGetterReady(true);
      } catch (error) {
        if (cancelled) return;

        setAccessTokenGetter(undefined);
        setIsTokenGetterReady(false);

        const message = error instanceof Error ? error.message : "Failed to get Auth0 access token";
        setTokenError(message);

        if (message.includes("login_required") || message.includes("consent_required")) {
          void loginWithRedirect({
            authorizationParams: {
              audience: auth0Audience,
              scope: "openid profile email",
              connection: "google-oauth2",
            },
          });
        }
      }
    }

    void prepareToken();

    return () => {
      cancelled = true;
      setAccessTokenGetter(undefined);
      setIsTokenGetterReady(false);
    };
  }, [getAccessTokenSilently, hasAllowedEmail, isAuthenticated, loginWithRedirect]);

  if (isLoading) {
    return <AccessPanel brand={brand} title="Loading" description="Checking your session." />;
  }

  if (error) {
    return (
      <AccessPanel brand={brand} title="Login Error" description={error.message}>
        <Button
          variant="primary"
          onClick={() =>
            void loginWithRedirect({
              authorizationParams: { connection: "google-oauth2" },
            })
          }
        >
          <MaterialIcon name="login" />
          Try Again
        </Button>
      </AccessPanel>
    );
  }

  if (!isAuthenticated) {
    return (
      <AccessPanel
        brand={brand}
        title="Sign in"
        description="Use your authorized Google account to access Interview Tracker."
      >
        <Button
          variant="primary"
          onClick={() =>
            void loginWithRedirect({
              authorizationParams: { connection: "google-oauth2" },
            })
          }
        >
          <MaterialIcon name="login" />
          Continue with Google
        </Button>
      </AccessPanel>
    );
  }

  if (!hasAllowedEmail) {
    return (
      <AccessPanel
        brand={brand}
        title="Access Denied"
        description="This Google account is not allowed to access this workspace."
      >
        <DetailList items={[{ label: "Account", value: user?.email ?? "No email returned by Auth0" }]} />
      </AccessPanel>
    );
  }

  if (tokenError) {
    return (
      <AccessPanel brand={brand} title="Token Error" description={tokenError}>
        <Button
          variant="primary"
          onClick={() =>
            void loginWithRedirect({
              authorizationParams: {
                audience: auth0Audience,
                scope: "openid profile email",
                connection: "google-oauth2",
              },
            })
          }
        >
          <MaterialIcon name="login" />
          Try Again
        </Button>
      </AccessPanel>
    );
  }

  if (!isTokenGetterReady) {
    return <AccessPanel brand={brand} title="Loading" description="Preparing your API session." />;
  }

  return <>{children}</>;
}

export function AuthGate({ children }: { children: ReactNode }) {
  // Dev mode bypass - check FIRST before Auth0 validation
  if (devModeBypassAuth) {
    return <DevModeAuthBypass userEmail={devModeUserEmail}>{children}</DevModeAuthBypass>;
  }

  if (!auth0Domain || !auth0ClientId || !auth0Audience || !allowedEmail) {
    return (
      <AccessPanel
        brand={brand}
        title="Auth0 Not Configured"
        description="Set VITE_AUTH0_DOMAIN, VITE_AUTH0_CLIENT_ID, VITE_AUTH0_AUDIENCE, and VITE_ALLOWED_EMAIL to use the app."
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

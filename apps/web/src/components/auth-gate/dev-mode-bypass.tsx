import { type ReactNode, useEffect, useState } from "react";

import {
  AccessPanel,
  EnvironmentBanner,
  Inline,
  MaterialIcon,
  Text,
  WorkspaceBrand,
} from "@interviews-tracker/design-system";

import { setAccessTokenGetter } from "../../lib/api";
import { CurrentUserContext } from "../../lib/current-user";

interface DevModeBannerProps {
  userEmail: string;
}

function DevModeBanner({ userEmail }: DevModeBannerProps) {
  return (
    <EnvironmentBanner>
      <Inline justify="center">
        <MaterialIcon name="warning" filled />
        <Text as="span" size="detail" lines={1}>
          Dev mode · {userEmail}
        </Text>
      </Inline>
    </EnvironmentBanner>
  );
}

interface DevModeAuthBypassProps {
  userEmail: string;
  children: ReactNode;
}

export function DevModeAuthBypass({ userEmail, children }: DevModeAuthBypassProps) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    // Set up mock token getter for API client
    // Backend doesn't validate this token in dev mode, but we need something
    setAccessTokenGetter(() => Promise.resolve("dev-mode-bypass-token"));
    setIsReady(true);

    // Log prominent warning in console
    console.log(
      "%c⚠️ DEV MODE AUTHENTICATION BYPASS ENABLED",
      "color: orange; font-size: 20px; font-weight: bold; padding: 10px;"
    );
    console.log(`%cUsing test user: ${userEmail}`, "color: orange; font-size: 14px; font-weight: bold;");
    console.log(
      "%cAuth0 is BYPASSED. This should NEVER happen in production.",
      "color: orange; font-size: 14px; font-weight: bold;"
    );
    console.log("%cAll data is isolated to this test user email.", "color: orange; font-size: 12px;");

    return () => {
      setAccessTokenGetter(undefined);
      setIsReady(false);
    };
  }, [userEmail]);

  if (!isReady) {
    return (
      <AccessPanel
        title="Dev Mode"
        description="Initializing dev mode session..."
        brand={<WorkspaceBrand name="Interview Tracker" />}
      />
    );
  }

  return (
    <>
      <DevModeBanner userEmail={userEmail} />
      <CurrentUserContext.Provider value={userEmail.toLowerCase()}>{children}</CurrentUserContext.Provider>
    </>
  );
}

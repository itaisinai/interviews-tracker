import type { useAuth0 } from "@auth0/auth0-react";

import { queryClient } from "./query-client";
import { clearUserData } from "./user-storage";

/** Sign out and leave nothing of this user's behind for the next one. */
export function signOutUser(logout: ReturnType<typeof useAuth0>["logout"]) {
  clearUserData();
  queryClient.clear();
  void logout({ logoutParams: { returnTo: window.location.origin } });
}

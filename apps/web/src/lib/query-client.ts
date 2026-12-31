import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

import { ApiError } from "@interviews-tracker/api-client";

/** Any request can be the one that finds out Gmail has expired, so let the whole app know. */
function onError(error: Error) {
  if (error instanceof ApiError && error.code === "GMAIL_RECONNECT_REQUIRED") {
    void queryClient.invalidateQueries({ queryKey: ["gmail-status"] });
  }
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

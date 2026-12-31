import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button, Modal, Text } from "@interviews-tracker/design-system";

import { api } from "../lib/api";
import { hasUnsavedInput } from "../lib/unsaved-input";

const returnParams = ["gmailCode", "gmailState", "gmailError"];

type Outcome = { title: string; message: string; failed?: boolean };

const notConnected = (message: string): Outcome => ({ title: "Gmail wasn't connected", message, failed: true });

const GmailConnectContext = createContext({
  /** Go to Google in this tab, and come back to the current page. */
  connect: () => {},
  opening: false,
  completing: false,
});

export const useGmailConnect = () => useContext(GmailConnectContext);

/**
 * Starts a Gmail connection, and finishes it after Google's redirect. The API only forwards the
 * code, so the connection is completed here, as the signed-in user.
 */
export function GmailConnectProvider({ children }: { children: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const usedCode = useRef<string | null>(null);

  const open = useMutation({
    mutationFn: () => api.gmailConnect({ returnTo: `${window.location.pathname}${window.location.search}` }),
    onSuccess: ({ authUrl }) => window.location.assign(authUrl),
    onError: () =>
      setOutcome({
        title: "Couldn't open Google",
        message: "Your Gmail connection hasn't changed. Try again in a moment.",
        failed: true,
      }),
  });
  // Stay busy after success, while the browser leaves for Google
  const opening = open.isPending || open.isSuccess;

  const complete = useMutation({
    mutationFn: api.gmailCompleteConnect,
    onSuccess: () => setOutcome({ title: "Gmail connected", message: "You can now import interview emails." }),
    onError: (error) => setOutcome(notConnected(error.message)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["gmail-status"] }),
  });

  // The browser's Back button can restore this page exactly as it was left, still busy
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) open.reset();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [open.reset]);

  useEffect(() => {
    if (!returnParams.some((name) => searchParams.has(name))) return;
    const code = searchParams.get("gmailCode");
    const state = searchParams.get("gmailState");
    const error = searchParams.get("gmailError");

    // Remove the one-time code from the address bar and history
    const rest = new URLSearchParams(searchParams);
    for (const name of returnParams) rest.delete(name);
    setSearchParams(rest, { replace: true });

    if (error) {
      setOutcome(notConnected(error === "access_denied" ? "Gmail access wasn't granted." : error));
    } else if (code && state && usedCode.current !== code) {
      usedCode.current = code;
      complete.mutate({ code, state });
    }
  }, [searchParams, setSearchParams, complete.mutate]);

  function connect() {
    if (
      hasUnsavedInput() &&
      !window.confirm(
        "Continue to Google? This page will close for Google sign-in, and anything you haven't saved will be lost."
      )
    )
      return;
    open.mutate();
  }

  return (
    <GmailConnectContext.Provider value={{ connect, opening, completing: complete.isPending }}>
      {children}
      <Modal
        isOpen={Boolean(outcome)}
        onClose={() => setOutcome(null)}
        title={outcome?.title ?? ""}
        size="sm"
        footer={
          outcome?.failed ? (
            <>
              <Button variant="secondary" onClick={() => setOutcome(null)}>
                Not now
              </Button>
              <Button loading={opening} loadingLabel="Opening Google…" onClick={() => open.mutate()}>
                Try again
              </Button>
            </>
          ) : (
            <Button onClick={() => setOutcome(null)}>Close</Button>
          )
        }
      >
        <Text>{outcome?.message}</Text>
      </Modal>
    </GmailConnectContext.Provider>
  );
}

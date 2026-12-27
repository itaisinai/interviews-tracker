import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button, Modal, Text } from "@interviews-tracker/design-system";

import { api } from "../lib/api";

const returnParams = ["gmailCode", "gmailState", "gmailError"];

/**
 * Finishes a Gmail connection after Google's redirect. The API only forwards the code, so the
 * connection is completed here, as the signed-in user.
 */
export function GmailConnectReturn() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [outcome, setOutcome] = useState<{ title: string; message: string } | null>(null);
  const usedCode = useRef<string | null>(null);
  const complete = useMutation({
    mutationFn: api.gmailCompleteConnect,
    onSuccess: () => {
      setOutcome({ title: "Gmail connected", message: "You can now import interview emails." });
      void queryClient.invalidateQueries({ queryKey: ["gmail-status"] });
    },
    onError: (error) => setOutcome({ title: "Gmail wasn't connected", message: error.message }),
  });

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
      setOutcome({
        title: "Gmail wasn't connected",
        message: error === "access_denied" ? "Gmail access wasn't granted." : error,
      });
    } else if (code && state && usedCode.current !== code) {
      usedCode.current = code;
      complete.mutate({ code, state });
    }
  }, [searchParams, setSearchParams, complete.mutate]);

  return (
    <Modal
      isOpen={Boolean(outcome)}
      onClose={() => setOutcome(null)}
      title={outcome?.title ?? ""}
      size="sm"
      footer={<Button onClick={() => setOutcome(null)}>Close</Button>}
    >
      <Text>{outcome?.message}</Text>
    </Modal>
  );
}

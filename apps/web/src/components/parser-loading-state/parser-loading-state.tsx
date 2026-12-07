import { ProcessStateCard } from "@interviews-tracker/design-system";

import type { ParserRunState } from "../../lib/parser-run";
import { parserRunStateMeta } from "../../lib/parser-run";

export function ParserLoadingState({
  state,
  message,
  progress,
}: {
  state: Exclude<ParserRunState, "idle">;
  message?: string;
  progress: number;
}) {
  const meta = parserRunStateMeta[state];
  const tone = state === "failed" ? "danger" : state === "completed" ? "success" : "busy";
  return (
    <ProcessStateCard
      title="Parser run"
      message={meta.label}
      description={message ?? meta.description}
      tone={tone}
      progress={progress}
    />
  );
}

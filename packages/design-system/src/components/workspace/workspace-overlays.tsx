import { forwardRef, type ReactNode } from "react";

import { useOverlaySnapshot, usePopoverMotion } from "../overlay/overlay-motion.js";

export function AnchoredPanel({
  children,
  open = true,
  label,
  placement = "input",
  onEscape,
}: {
  children: ReactNode;
  open?: boolean;
  label: string;
  placement?: "input" | "header";
  onEscape?: () => void;
}) {
  const { element, present, state } = usePopoverMotion(open);
  const contents = useOverlaySnapshot(open, children);
  if (!present) return null;

  return (
    <section
      ref={element}
      data-overlay-motion="popover"
      data-overlay-state={state}
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key === "Escape") onEscape?.();
      }}
      className={`z-50 max-h-[65dvh] overflow-auto rounded-xl border border-outline-variant bg-surface-container-lowest shadow-xl ${
        placement === "header"
          ? "fixed inset-x-4 top-[calc(var(--dev-banner-height,0px)+4rem)] md:absolute md:inset-x-auto md:end-0 md:top-[calc(100%+0.5rem)] md:w-[min(480px,70vw)]"
          : "absolute inset-x-0 top-[calc(100%+0.5rem)]"
      }`}
    >
      {contents}
    </section>
  );
}

export const AnchoredControl = forwardRef<
  HTMLDivElement,
  {
    children: ReactNode;
    width?: "content" | "field";
  }
>(function AnchoredControl({ children, width = "content" }, ref) {
  return (
    <div ref={ref} className={`relative min-w-0 ${width === "field" ? "w-full max-w-md" : ""}`}>
      {children}
    </div>
  );
});

export function ChatMessages({ children }: { children: ReactNode }) {
  return (
    <div role="log" aria-label="Messages" className="flex min-h-32 max-h-[50dvh] flex-col gap-3 overflow-y-auto pb-2">
      {children}
    </div>
  );
}

export function ChatMessage({
  direction,
  time,
  children,
}: {
  direction: "sent" | "received";
  time?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`max-w-[88%] break-words rounded-xl p-3 [overflow-wrap:anywhere] [&_a]:text-primary [&_a]:underline ${direction === "sent" ? "self-end bg-[rgb(var(--color-action-wash))]" : "self-start bg-surface-container-low"}`}
    >
      <div className="whitespace-pre-wrap">{children}</div>
      {time ? <p className="mt-1 text-label-sm text-on-surface-variant">{time}</p> : null}
    </div>
  );
}

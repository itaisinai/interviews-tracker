import { type ReactNode, useId } from "react";
import { createPortal } from "react-dom";

import { IconButton } from "../icon-button/index.js";
import { useNativeDialogMotion, useOverlaySnapshot } from "../overlay/overlay-motion.js";
import { ActionGroup } from "../workspace/workspace-layout.js";

export function Drawer({
  open,
  title,
  description,
  actions,
  children,
  footer,
  onClose,
  onAfterClose,
  size = "standard",
}: {
  open: boolean;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  onAfterClose?: () => void;
  size?: "standard" | "wide" | "full";
}) {
  const { element, present, state, closeButton } = useNativeDialogMotion(open, { onAfterClose });
  const content = useOverlaySnapshot(open, { title, description, actions, children, footer, size });
  const titleId = useId();

  if (!present || typeof document === "undefined") return null;

  const widths = {
    standard: "max-w-xl",
    wide: "max-w-3xl",
    full: "max-w-none",
  };

  return createPortal(
    <dialog
      ref={element}
      data-overlay-motion="drawer"
      data-overlay-state={state}
      aria-labelledby={titleId}
      className={`inset-y-0 start-auto end-0 m-0 h-dvh max-h-none w-full border-s border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-xl backdrop:bg-black/35 ${widths[content.size]}`}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (open) onClose();
      }}
      onClick={(event) => {
        if (!open || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right) onClose();
      }}
    >
      <div className="flex h-full min-w-0 flex-col">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-surface-container-lowest px-4 py-3 md:px-6">
          <div className="min-w-0 break-words [overflow-wrap:anywhere]">
            <h2 id={titleId} className="text-title-md font-semibold">
              {content.title}
            </h2>
            {content.description ? (
              <div className="text-body-md text-on-surface-variant">{content.description}</div>
            ) : null}
          </div>
          <ActionGroup>
            {content.actions}
            <IconButton ref={closeButton} variant="ghost" icon="close" label="Close" onClick={onClose} />
          </ActionGroup>
        </header>
        <div className="min-h-0 min-w-0 flex-1 overflow-auto px-4 py-4 md:px-6">{content.children}</div>
        {content.footer ? (
          <footer className="border-t border-outline-variant px-4 py-3 md:px-6">{content.footer}</footer>
        ) : null}
      </div>
    </dialog>,
    document.body
  );
}

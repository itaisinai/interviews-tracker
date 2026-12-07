import { type ReactNode, useId } from "react";
import { createPortal } from "react-dom";

import { IconButton } from "../icon-button/index.js";
import { useNativeDialogMotion, useOverlaySnapshot } from "../overlay/overlay-motion.js";

export type ModalProps = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  fallbackFocus?: () => HTMLElement | null;
  size?: "sm" | "md" | "lg";
};

const sizes = { sm: "max-w-md", md: "max-w-2xl", lg: "max-w-4xl" };

export function Modal({ isOpen, onClose, title, children, footer, size = "md", fallbackFocus }: ModalProps) {
  const { element, present, state, closeButton } = useNativeDialogMotion(isOpen, { fallbackFocus });
  const content = useOverlaySnapshot(isOpen, { title, children, footer, size });
  const titleId = useId();

  if (!present || typeof document === "undefined") return null;

  return createPortal(
    <dialog
      ref={element}
      data-overlay-motion="modal"
      data-overlay-state={state}
      aria-labelledby={titleId}
      className={`m-auto w-[calc(100%-2rem)] min-w-0 overflow-clip rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-xl backdrop:bg-black/40 ${sizes[content.size]}`}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (isOpen) onClose();
      }}
      onClick={(event) => {
        if (isOpen && event.currentTarget === event.target) {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            onClose();
        }
      }}
    >
      <header className="flex min-w-0 items-center justify-between gap-3 border-b border-outline-variant px-4 py-3 md:px-6">
        <h2 id={titleId} className="break-words text-title-md font-semibold">
          {content.title}
        </h2>
        <IconButton ref={closeButton} variant="ghost" icon="close" label="Close" onClick={onClose} />
      </header>
      <div className="max-h-[calc(100dvh-12rem)] overflow-y-auto px-4 py-4 md:px-6">{content.children}</div>
      {content.footer ? (
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant px-4 py-3 md:px-6">
          {content.footer}
        </footer>
      ) : null}
    </dialog>,
    document.body
  );
}

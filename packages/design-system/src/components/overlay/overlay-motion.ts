import { useLayoutEffect, useRef, useState } from "react";

const focusOrigins = new WeakMap<Element, HTMLElement | null>();

export function useOverlaySnapshot<T>(open: boolean, value: T): T {
  const latest = useRef(value);
  useLayoutEffect(() => {
    if (open) latest.current = value;
  }, [open, value]);
  return open ? value : latest.current;
}

function useOverlayMotion<Element extends HTMLElement>(open: boolean, onExited?: () => void) {
  const element = useRef<Element>(null);
  const [retained, setRetained] = useState(open);
  const onExitedRef = useRef(onExited);
  useLayoutEffect(() => {
    onExitedRef.current = onExited;
  }, [onExited]);

  useLayoutEffect(() => {
    const node = element.current;
    if (!node) return;
    if (open) {
      node.inert = false;
      if (!retained) setRetained(true);
      return;
    }
    if (!retained) return;

    node.inert = true;
    let active = true;
    const finish = () => {
      if (!active) return;
      active = false;
      onExitedRef.current?.();
      setRetained(false);
    };
    const exitAnimation = node
      .getAnimations?.()
      .find(
        (animation) =>
          "animationName" in animation &&
          (animation.animationName === "ds-overlay-exit" || animation.animationName === "ds-dialog-slide-exit")
      );
    if (!exitAnimation) {
      finish();
      return;
    }

    // A canceled animation or a change to reduced motion should also finish the dismissal.
    void exitAnimation.finished.then(finish, finish);
    return () => {
      active = false;
    };
  }, [open, retained]);

  return { element, present: open || retained, state: open ? "open" : "closing" } as const;
}

export function usePopoverMotion(open: boolean) {
  return useOverlayMotion<HTMLElement>(open);
}

export function useNativeDialogMotion(
  open: boolean,
  { fallbackFocus, onAfterClose }: { fallbackFocus?: () => HTMLElement | null; onAfterClose?: () => void } = {}
) {
  const origin = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const motion = useOverlayMotion<HTMLDialogElement>(open, () => {
    if (motion.element.current) closeDialog(motion.element.current);
    onAfterClose?.();
  });

  function closeDialog(dialog: HTMLDialogElement) {
    if (!dialog.open) return;
    const active = dialog.ownerDocument.activeElement;
    const shouldRestore = !active || active === dialog.ownerDocument.body || dialog.contains(active);
    dialog.close();
    const target = origin.current;
    if (shouldRestore) {
      if (target?.isConnected && !target.matches(":disabled, [inert]") && !target.closest("[inert]")) {
        target.focus({ preventScroll: true });
      } else {
        fallbackFocus?.()?.focus({ preventScroll: true });
      }
    }
    origin.current = null;
    focusOrigins.delete(dialog);
  }

  const latestClose = useRef(closeDialog);
  useLayoutEffect(() => {
    latestClose.current = closeDialog;
  });

  useLayoutEffect(() => {
    if (!motion.present || !motion.element.current) return;
    const dialog = motion.element.current;
    const doc = dialog.ownerDocument;
    const active = doc.activeElement;
    const closingDialogs = 'dialog[open][data-overlay-state="closing"]';
    const predecessor =
      active && active !== doc.body
        ? active.closest(closingDialogs)
        : Array.from(doc.querySelectorAll(closingDialogs)).at(-1);
    origin.current = predecessor
      ? (focusOrigins.get(predecessor) ?? null)
      : active instanceof HTMLElement && active !== doc.body
        ? active
        : null;
    focusOrigins.set(dialog, origin.current);
    dialog.showModal();
    closeButton.current?.focus({ preventScroll: true });
    return () => latestClose.current(dialog);
  }, [motion.element, motion.present]);

  useLayoutEffect(() => {
    const dialog = motion.element.current;
    if (open && dialog && !dialog.contains(dialog.ownerDocument.activeElement)) {
      closeButton.current?.focus({ preventScroll: true });
    }
  }, [open, motion.element]);

  return { ...motion, closeButton };
}

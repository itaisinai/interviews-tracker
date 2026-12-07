import { type ReactNode, useLayoutEffect, useRef } from "react";

export function Collapsible({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (content.current) content.current.inert = !open;
  }, [open]);

  return (
    <div id={id} className="ds-collapsible" data-open={open} aria-hidden={!open}>
      <div ref={content} className="ds-collapsible-content">
        {children}
      </div>
    </div>
  );
}

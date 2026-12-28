import { type ReactNode, useLayoutEffect, useRef } from "react";

export function Collapsible({
  open,
  id,
  axis = "block",
  children,
}: {
  open: boolean;
  id?: string;
  /** `inline` expands sideways, for controls revealed within a row. */
  axis?: "block" | "inline";
  children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (content.current) content.current.inert = !open;
  }, [open]);

  return (
    <div id={id} className="ds-collapsible" data-open={open} data-axis={axis} aria-hidden={!open}>
      <div ref={content} className="ds-collapsible-content">
        {children}
      </div>
    </div>
  );
}

import type { HTMLAttributes } from "react";

import { spaceAfter, spaceBefore, type Spacing } from "./spacing.js";

type SurfaceProps = Omit<HTMLAttributes<HTMLElement>, "className" | "style"> & {
  as?: "div" | "section" | "article";
  tone?: "elevated" | "muted" | "selected" | "info" | "warning" | "danger";
  border?: "normal" | "dashed" | "none";
  padding?: "compact" | "normal" | "comfortable" | "roomy" | "spacious";
  before?: Spacing;
  after?: Spacing;
};

const tones = {
  elevated: "border-outline-variant bg-surface-container-lowest text-on-surface",
  muted: "border-outline-variant bg-surface-container-low text-on-surface",
  selected: "border-primary/35 bg-[rgb(var(--color-action-wash))] text-on-surface",
  info: "border-tertiary/35 bg-tertiary-container text-on-tertiary-container",
  warning: "border-warning/35 bg-warning-container text-on-warning-container",
  danger: "border-error/35 bg-error-container text-on-error-container",
};

const paddings = { compact: "p-2", normal: "p-3", comfortable: "p-4", roomy: "p-5", spacious: "p-6" };
const borders = { normal: "border", dashed: "border-2 border-dashed", none: "" };

export function Surface({
  as: Element = "div",
  tone = "elevated",
  border = "normal",
  padding = "comfortable",
  before = "none",
  after = "none",
  ...props
}: SurfaceProps) {
  return (
    <Element
      className={`min-w-0 rounded-xl ${tones[tone]} ${paddings[padding]} ${borders[border]} ${spaceBefore[before]} ${spaceAfter[after]}`}
      {...props}
    />
  );
}

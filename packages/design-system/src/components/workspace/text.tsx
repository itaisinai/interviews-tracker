import type { HTMLAttributes } from "react";

import { spaceAfter, spaceBefore, type Spacing } from "./spacing.js";

type TextProps = Omit<HTMLAttributes<HTMLElement>, "className"> & {
  as?: "p" | "span" | "div" | "h2" | "h3" | "h4" | "dt" | "dd";
  size?: "caption" | "detail" | "body" | "large" | "title" | "heading" | "label";
  tone?: "default" | "muted" | "primary" | "error" | "warning";
  weight?: "normal" | "medium" | "strong";
  lines?: 1 | 2 | 3;
  align?: "start" | "center" | "end";
  nowrap?: boolean;
  preserveWhitespace?: boolean;
  block?: boolean;
  before?: Spacing;
  after?: Spacing;
};

const sizes = {
  caption: "text-[12px] leading-4",
  detail: "text-[13px] leading-5",
  body: "text-body-md",
  large: "text-body-lg",
  title: "text-title-md",
  heading: "text-headline-md",
  label: "text-label-md uppercase",
};

const tones = {
  default: "text-on-surface",
  muted: "text-on-surface-variant",
  primary: "text-primary",
  error: "text-error",
  warning: "text-[rgb(var(--color-warning-text))]",
};

const weights = { normal: "", medium: "font-medium", strong: "font-semibold" };

const clamps = { 1: "truncate", 2: "line-clamp-2", 3: "line-clamp-3" };

export function Text({
  as: Element = "p",
  size = "body",
  tone = "default",
  weight = "normal",
  lines,
  align = "start",
  nowrap = false,
  preserveWhitespace = false,
  block = false,
  before = "none",
  after = "none",
  ...props
}: TextProps) {
  const alignment = { start: "text-start", center: "text-center", end: "text-end" }[align];
  return (
    <Element
      className={[
        "min-w-0",
        sizes[size],
        tones[tone],
        weights[weight],
        alignment,
        lines && clamps[lines],
        nowrap ? "whitespace-nowrap" : "break-words [overflow-wrap:anywhere]",
        preserveWhitespace && "whitespace-pre-wrap",
        block && "block",
        spaceBefore[before],
        spaceAfter[after],
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}

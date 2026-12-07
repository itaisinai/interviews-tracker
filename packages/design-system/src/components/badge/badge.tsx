import type { ReactNode } from "react";

export type BadgeTone = "green" | "blue" | "violet" | "red" | "rose" | "neutral" | "muted" | "warning" | "active";

const tones: Record<BadgeTone, string> = {
  active: "bg-[rgb(var(--color-action-wash))] text-primary",
  green: "bg-[rgb(var(--color-action-wash))] text-primary",
  blue: "bg-[rgb(var(--color-info-background))] text-[rgb(var(--color-info-text))]",
  violet: "bg-[rgb(var(--color-violet-background))] text-[rgb(var(--color-violet-text))]",
  red: "bg-[rgb(var(--color-danger-background))] text-[rgb(var(--color-danger-text))]",
  rose: "bg-[rgb(var(--color-danger-background))] text-[rgb(var(--color-danger-text))]",
  neutral: "bg-surface-container text-on-surface-variant",
  muted: "bg-surface-container text-on-surface-variant",
  warning: "bg-[rgb(var(--color-warning-background))] text-[rgb(var(--color-warning-text))]",
};

export function Badge({
  children,
  tone = "neutral",
  className = "",
  title,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={[
        "inline-flex items-center max-w-full rounded-full px-2.5 py-1 font-label-md text-[12px] leading-tight",
        tones[tone],
        className,
      ].join(" ")}
    >
      {children}
    </span>
  );
}

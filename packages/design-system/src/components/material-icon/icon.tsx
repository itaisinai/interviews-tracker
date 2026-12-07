import type { LucideIcon } from "lucide-react";

export type IconTone =
  | "inherit"
  | "brand"
  | "muted"
  | "quiet"
  | "default"
  | "danger"
  | "info"
  | "warning"
  | "on-primary";

const tones: Record<IconTone, string> = {
  inherit: "",
  brand: "text-primary",
  muted: "text-on-surface-variant",
  quiet: "text-on-surface-variant/75",
  default: "text-on-surface",
  danger: "text-error",
  info: "text-tertiary",
  warning: "text-warning",
  "on-primary": "text-on-primary",
};

export type IconAppearance = {
  tone?: IconTone;
  size?: number;
  spinning?: boolean;
};

export function Icon({
  glyph: Mark,
  tone = "inherit",
  size,
  spinning = false,
}: IconAppearance & { glyph: LucideIcon }) {
  return (
    <Mark
      aria-hidden="true"
      size={size ?? 20}
      className={`inline-block shrink-0 align-middle ${tones[tone]} ${spinning ? "animate-spin" : ""}`}
    />
  );
}

export { tones as iconTones };

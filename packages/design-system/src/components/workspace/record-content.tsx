import type { ReactNode } from "react";

export function RecordIcon({
  children,
  tone = "brand",
  size = "normal",
}: {
  children: ReactNode;
  tone?: "brand" | "warning" | "muted" | "info" | "danger" | "accent";
  size?: "normal" | "large";
}) {
  const tones = {
    brand: "rounded-xl bg-primary-container text-primary",
    warning: "rounded-full bg-warning text-white",
    muted: "rounded-xl bg-surface-container text-on-surface-variant",
    info: "rounded-xl bg-tertiary-container text-on-tertiary-container",
    danger: "rounded-xl bg-error-container text-on-error-container",
    accent: "rounded-xl bg-[rgb(var(--color-violet-background))] text-[rgb(var(--color-violet-text))]",
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${tones[tone]} ${size === "large" ? "size-12" : tone === "warning" ? "size-6" : "size-9"}`}
    >
      {children}
    </span>
  );
}

export function RecordText({
  title,
  description,
  clamp = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  clamp?: boolean;
}) {
  return (
    <span className="min-w-0 flex-1">
      <span className={`block text-label-lg font-semibold text-on-background ${clamp ? "truncate" : "break-words"}`}>
        {title}
      </span>
      {description ? (
        <span className={`mt-1 block text-body-sm text-on-surface-variant ${clamp ? "truncate" : "break-words"}`}>
          {description}
        </span>
      ) : null}
    </span>
  );
}

export function RecordMeta({ children, hideOnCompact = false }: { children: ReactNode; hideOnCompact?: boolean }) {
  return (
    <span className={`shrink-0 text-label-sm text-on-surface-variant ${hideOnCompact ? "hidden sm:block" : ""}`}>
      {children}
    </span>
  );
}

export function StatusDot({ label, active }: { label: string; active: boolean }) {
  return (
    <span
      className={`size-2.5 shrink-0 rounded-full ${active ? "bg-primary" : ""}`}
      role={active ? "img" : undefined}
      aria-label={active ? label : undefined}
      aria-hidden={!active}
    />
  );
}

export function CountBadge({ count, label }: { count: number; label: string }) {
  return (
    <span
      className="absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[12px] font-bold text-on-primary"
      aria-label={label}
    >
      {count}
    </span>
  );
}

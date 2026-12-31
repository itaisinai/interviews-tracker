import { type ButtonHTMLAttributes, forwardRef, type ReactNode } from "react";

import { MaterialIcon } from "../material-icon/index.js";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outlined"
  | "ghost"
  | "danger"
  | "warning"
  | "chip"
  | "tab"
  | "navigation"
  | "list-row"
  | "choice"
  | "record"
  | "text"
  | "heading"
  | "backdrop"
  | "floating"
  | "calendar-day"
  | "resize-handle";
export type ButtonSize = "icon" | "sm" | "md" | "lg" | "content";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  floatingPosition?: { x: number; y: number };
  layout?: "full" | "fill" | "search-clear" | "divided";
  appearance?: "visible" | "hidden";
  dragging?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  leadingIcon?: string;
  leadingIconFilled?: boolean;
  trailingIcon?: string;
  children?: ReactNode;
};

const sizeClasses: Record<ButtonSize, string> = {
  icon: "min-h-11 w-11 shrink-0 px-0 md:min-h-10 md:w-10",
  sm: "min-h-11 px-3 text-label-md md:min-h-8",
  md: "min-h-11 px-3 text-body-md md:min-h-10",
  lg: "min-h-12 px-5 text-body-md",
  content: "min-h-11 text-start text-body-md",
};

const styles: Record<ButtonVariant, string> = {
  primary: "border border-transparent bg-primary text-on-primary hover:brightness-110",
  secondary: "border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container",
  outlined: "border border-primary bg-transparent text-primary hover:bg-primary/10",
  ghost: "border border-transparent bg-transparent text-on-surface-variant hover:bg-surface-container",
  danger:
    "border border-error bg-[rgb(var(--color-danger-background))] text-[rgb(var(--color-danger-text))] hover:brightness-95",
  warning: "border border-on-warning-container/45 bg-warning-container text-on-warning-container hover:brightness-95",
  chip: "rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container aria-pressed:border-primary aria-pressed:bg-[rgb(var(--color-action-wash))] aria-pressed:text-primary",
  tab: "rounded-none border-b-2 border-transparent text-on-surface-variant hover:text-on-surface aria-pressed:border-primary aria-pressed:text-primary",
  navigation:
    "w-full justify-between rounded-lg px-3 text-on-surface-variant hover:bg-surface-container aria-pressed:bg-[rgb(var(--color-action-wash))] aria-pressed:text-primary",
  "list-row": "w-full justify-start rounded-none px-4 py-3 text-on-surface hover:bg-surface-container-low",
  choice:
    "w-full flex-col items-start justify-start gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 text-on-surface hover:border-primary hover:bg-surface-container-low aria-pressed:border-primary aria-pressed:bg-[rgb(var(--color-action-wash))]",
  record: "w-full rounded-xl p-2 text-start hover:bg-surface-container-low",
  text: "justify-start rounded-lg text-primary hover:underline",
  heading: "group/title-edit max-w-full justify-start px-0 text-on-surface hover:bg-surface-container-low",
  "calendar-day":
    "relative w-full flex-col bg-surface-container-low text-body-md text-on-surface-variant hover:bg-surface-container aria-pressed:bg-[rgb(var(--color-action-wash))] aria-pressed:text-primary aria-[current=date]:ring-1 aria-[current=date]:ring-primary data-[outside-month]:opacity-55",
  "resize-handle":
    "absolute inset-y-0 end-0 w-2 touch-none select-none rounded-none p-0 hover:bg-primary/30 aria-pressed:bg-primary/50 cursor-col-resize",
  backdrop: "absolute inset-0 rounded-none bg-black/40 p-0 backdrop-blur-sm",
  floating:
    "fixed bottom-[max(var(--floating-bottom),4.25rem)] end-[var(--floating-end)] z-50 md:bottom-[var(--floating-bottom)] grid size-12 place-items-center rounded-full bg-primary text-on-primary shadow-lg hover:brightness-110",
};

const layouts = {
  full: "w-full",
  fill: "min-w-0 flex-1 justify-start",
  "search-clear": "absolute inset-y-0 end-0",
  divided: "border-t border-outline-variant",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "primary",
    size = "md",
    layout,
    floatingPosition,
    appearance = "visible",
    dragging = false,
    loading = false,
    loadingLabel,
    leadingIcon,
    leadingIconFilled = false,
    trailingIcon,
    disabled,
    className = "",
    children,
    type = "button",
    style,
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;
  const unpadded = variant === "backdrop" || variant === "resize-handle";

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      tabIndex={unpadded ? -1 : undefined}
      style={
        floatingPosition
          ? ({
              ...style,
              "--floating-bottom": `clamp(8px,${floatingPosition.y}px,calc(100dvh - 3.5rem))`,
              "--floating-end": `clamp(8px,${floatingPosition.x}px,calc(100vw - 3.5rem))`,
            } as typeof style)
          : style
      }
      className={[
        "gap-2 font-body-md font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        variant === "record" ? "block" : variant === "floating" ? "grid" : "inline-flex",
        variant !== "choice" && "items-center",
        variant !== "navigation" &&
          variant !== "list-row" &&
          variant !== "heading" &&
          variant !== "text" &&
          variant !== "choice" &&
          layout !== "fill" &&
          "justify-center",
        variant !== "tab" &&
          variant !== "chip" &&
          variant !== "list-row" &&
          variant !== "choice" &&
          variant !== "record" &&
          variant !== "backdrop" &&
          variant !== "floating" &&
          variant !== "resize-handle" &&
          "rounded-lg",
        isDisabled && "cursor-not-allowed opacity-50",
        dragging && "cursor-grabbing",
        loading && "cursor-wait",
        styles[variant],
        !unpadded && sizeClasses[size],
        layout && layouts[layout],
        appearance === "hidden" && "pointer-events-none opacity-0",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="inline-flex h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : leadingIcon ? (
        <MaterialIcon name={leadingIcon} size={18} filled={leadingIconFilled} className="text-[18px]" />
      ) : null}
      {loading ? (loadingLabel ?? "Loading…") : children}
      {!loading && trailingIcon ? <MaterialIcon name={trailingIcon} size={18} className="text-[18px]" /> : null}
    </button>
  );
});

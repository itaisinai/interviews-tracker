import type { TextareaHTMLAttributes } from "react";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  compact?: boolean;
  long?: boolean;
  monospace?: boolean;
};

export function Textarea({
  className = "",
  compact = false,
  long = false,
  monospace = false,
  ...props
}: TextareaProps) {
  return (
    <textarea
      className={[
        "w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-surface-container-low",
        compact ? "min-h-11 resize-y" : long ? "min-h-40 resize-y" : "min-h-24 resize-y",
        monospace && "font-mono",
        className,
      ].join(" ")}
      {...props}
    />
  );
}

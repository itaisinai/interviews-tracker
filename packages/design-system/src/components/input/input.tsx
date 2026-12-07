import { forwardRef, type InputHTMLAttributes } from "react";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  width?: "fill" | "clock" | "number";
};

const widths = { fill: "w-full", clock: "w-24 shrink-0", number: "w-16 shrink-0" };

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className = "", width = "fill", ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={[
        "min-h-11 min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface outline-none transition-colors placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-surface-container-low aria-[invalid=true]:border-error md:min-h-10",
        widths[width],
        className,
      ].join(" ")}
      {...props}
    />
  );
});

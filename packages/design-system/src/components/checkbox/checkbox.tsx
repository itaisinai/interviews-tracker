import { forwardRef, type InputHTMLAttributes, type ReactNode, useCallback } from "react";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: ReactNode;
  description?: string;
  error?: string;
  indeterminate?: boolean;
  variant?: "inline" | "record";
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, error, indeterminate = false, variant = "inline", className = "", ...props },
  ref
) {
  const setInput = useCallback(
    (element: HTMLInputElement | null) => {
      if (element) element.indeterminate = indeterminate;
      if (typeof ref === "function") ref(element);
      else if (ref) ref.current = element;
    },
    [indeterminate, ref]
  );

  return (
    <label
      className={`min-h-11 gap-2 text-body-md has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 ${variant === "record" ? "flex cursor-pointer items-start rounded-lg p-2 hover:bg-surface-container-low" : "inline-flex items-center"} ${className}`}
    >
      <input
        ref={setInput}
        type="checkbox"
        className={`size-5 shrink-0 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${variant === "record" ? "mt-0.5" : ""}`}
        {...props}
      />
      {label || description || error ? (
        <span className="grid gap-1">
          {label}
          {description ? <span className="text-on-surface-variant">{description}</span> : null}
          {error ? <span className="text-error">{error}</span> : null}
        </span>
      ) : null}
    </label>
  );
});

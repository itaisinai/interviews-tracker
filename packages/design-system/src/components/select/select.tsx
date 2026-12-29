import { Children, isValidElement, type ReactNode, type SelectHTMLAttributes } from "react";

import { MaterialIcon } from "../material-icon/index.js";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  variant?: "field" | "toolbar";
  /** Text shown before the selected option. Toolbar variant only. */
  labelPrefix?: string;
};

function optionLabel(children: ReactNode, current: SelectProps["value"]): ReactNode {
  const options = Children.toArray(children).filter(isValidElement<{ value: string; children: ReactNode }>);
  return options.find((option) => option.props.value === current)?.props.children ?? options[0]?.props.children;
}

export function Select({ className = "", variant = "field", labelPrefix, children, ...props }: SelectProps) {
  if (variant === "toolbar") {
    const label = optionLabel(children, props.value ?? props.defaultValue);

    return (
      <div className="relative inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md font-medium text-on-surface focus-within:outline focus-within:outline-2 focus-within:outline-primary has-[:disabled]:opacity-60 md:min-h-10">
        <span aria-hidden="true" className="min-w-0 break-words">
          {labelPrefix ? <span className="text-on-surface-variant">{labelPrefix} </span> : null}
          {label}
        </span>
        <MaterialIcon name="keyboard_arrow_down" className="text-[16px]" />
        <select className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed" {...props}>
          {children}
        </select>
      </div>
    );
  }
  return (
    <select
      className={[
        "min-h-11 w-full min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-surface-container-low md:min-h-10",
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </select>
  );
}

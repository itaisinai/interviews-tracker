import { type ButtonHTMLAttributes, forwardRef } from "react";

import { Button } from "../button/index.js";

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: string;
  iconFilled?: boolean;
  label: string;
  layout?: "search-clear";
  loading?: boolean;
  variant?: "default" | "ghost";
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, iconFilled = false, label, variant = "default", ...props },
  ref
) {
  return (
    <Button
      ref={ref}
      size="icon"
      variant={variant === "ghost" ? "ghost" : "secondary"}
      aria-label={label}
      title={label}
      leadingIcon={icon}
      leadingIconFilled={iconFilled}
      {...props}
    />
  );
});

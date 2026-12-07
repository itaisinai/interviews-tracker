import type { ReactNode } from "react";

import { MaterialIcon } from "../material-icon/material-icon";

export interface IconLinkProps {
  href: string;
  icon?: string;
  children: ReactNode;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  className?: string;
  target?: string;
  rel?: string;
  title?: string;
  variant?: "text" | "icon";
}

/**
 * Link with an icon and a label that can wrap when space is limited
 * Perfect for "View X", "Open Y", "Edit Z" type links
 */
export function IconLink({
  href,
  icon = "open_in_new",
  children,
  onClick,
  className = "",
  target,
  rel,
  title,
  variant = "text",
}: IconLinkProps) {
  const iconOnly = variant === "icon";
  return (
    <a
      href={href}
      onClick={onClick}
      target={target}
      rel={rel}
      title={title}
      className={`inline-flex min-w-0 items-center text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${iconOnly ? "size-11 justify-center rounded-lg hover:bg-surface-container-low md:size-10" : "gap-1"} ${className}`}
    >
      <MaterialIcon name={icon} size={iconOnly ? 20 : 12} />
      <span
        className={
          iconOnly
            ? "sr-only"
            : "border-b border-transparent transition-colors text-sm hover:border-primary [overflow-wrap:anywhere]"
        }
      >
        {children}
      </span>
    </a>
  );
}

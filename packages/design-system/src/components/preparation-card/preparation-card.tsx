import type { ReactNode } from "react";

import { Button } from "../button/index.js";
import { MaterialIcon } from "../material-icon";

export type PreparationCardProps = {
  icon: string;
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  content?: ReactNode;
  isLoading?: boolean;
  className?: string;
};

export function PreparationCard({
  icon,
  title,
  description,
  action,
  content,
  isLoading = false,
  className = "",
}: PreparationCardProps) {
  return (
    <div
      className={`rounded-xl border border-outline-variant bg-surface-container-lowest p-6 transition-shadow hover:shadow-md ${className}`}
    >
      <div className="mb-4 flex items-start gap-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container text-primary">
          <MaterialIcon name={icon} className="text-[20px]" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-on-surface">{title}</h3>
          <p className="mt-1 text-sm text-on-surface-variant">{description}</p>
        </div>
      </div>
      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-on-surface-variant">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-outline-variant border-t-emerald-600"></div>
          Loading insights...
        </div>
      )}
      {!isLoading && content && <div className="text-sm text-on-surface">{content}</div>}
      {!isLoading && action && (
        <Button type="button" onClick={action.onClick} variant="ghost">
          {action.label}
          <MaterialIcon name="arrow_forward" className="text-[16px]" />
        </Button>
      )}
    </div>
  );
}

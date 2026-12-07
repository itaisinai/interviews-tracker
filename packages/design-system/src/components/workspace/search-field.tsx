import { forwardRef } from "react";

import { IconButton } from "../icon-button/index.js";
import { Input, type InputProps } from "../input/index.js";
import { MaterialIcon } from "../material-icon/index.js";

export const SearchField = forwardRef<HTMLInputElement, InputProps & { onClear?: () => void; clearLabel?: string }>(
  function SearchField({ onClear, clearLabel = "Clear search", ...props }, ref) {
    return (
      <div className="relative min-w-0">
        <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-on-surface-variant">
          <MaterialIcon name="search" className="text-[18px]" />
        </span>
        <Input {...props} ref={ref} className={onClear ? "ps-9 pe-11" : "ps-9"} />
        {onClear ? (
          <IconButton variant="ghost" label={clearLabel} icon="close" layout="search-clear" onClick={onClear} />
        ) : null}
      </div>
    );
  }
);

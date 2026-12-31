import { useEffect } from "react";

const unsaved = new Set<symbol>();

/** Report that the current page holds input that leaving the app would lose. */
export function useUnsavedInput(isUnsaved: boolean) {
  useEffect(() => {
    if (!isUnsaved) return;
    const id = Symbol();
    unsaved.add(id);
    return () => {
      unsaved.delete(id);
    };
  }, [isUnsaved]);
}

export const hasUnsavedInput = () => unsaved.size > 0;

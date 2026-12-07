import type { ComponentPropsWithoutRef, ElementType } from "react";

const variants = {
  plain: "",
  row: "block rounded-lg p-2 transition-colors duration-200 motion-reduce:transition-none hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
};

type TextLinkProps<T extends ElementType> = Omit<ComponentPropsWithoutRef<T>, "as" | "className" | "style"> & {
  as?: T;
  variant?: keyof typeof variants;
};

export function TextLink<T extends ElementType = "a">({ as, variant = "plain", ...props }: TextLinkProps<T>) {
  const Link: ElementType = as ?? "a";
  return <Link {...props} className={variants[variant] || undefined} />;
}

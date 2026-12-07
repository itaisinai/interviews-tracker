export type Spacing = "none" | "tight" | "compact" | "normal" | "comfortable" | "roomy" | "spacious" | "wide";

export const spaceBefore: Record<Spacing, string> = {
  none: "",
  tight: "mt-1",
  compact: "mt-2",
  normal: "mt-3",
  comfortable: "mt-4",
  roomy: "mt-5",
  spacious: "mt-6",
  wide: "mt-8",
};

export const spaceAfter: Record<Spacing, string> = {
  none: "",
  tight: "mb-1",
  compact: "mb-2",
  normal: "mb-3",
  comfortable: "mb-4",
  roomy: "mb-5",
  spacious: "mb-6",
  wide: "mb-8",
};

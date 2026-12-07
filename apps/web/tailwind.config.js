import designSystem from "../../packages/design-system/tailwind-preset.mjs";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./packages/design-system/src/**/*.{ts,tsx}", "./apps/web/src/**/*.stories.{ts,tsx}"],
  presets: [designSystem],
};

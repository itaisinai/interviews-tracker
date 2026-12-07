export function ProgressBar({
  value,
  label,
  tone = "primary",
}: {
  value: number;
  label: string;
  tone?: "primary" | "secondary" | "danger";
}) {
  const colors = {
    primary: "[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary",
    secondary: "[&::-moz-progress-bar]:bg-secondary [&::-webkit-progress-value]:bg-secondary",
    danger: "[&::-moz-progress-bar]:bg-error [&::-webkit-progress-value]:bg-error",
  };
  return (
    <progress
      max={100}
      value={Math.max(0, Math.min(100, value))}
      aria-label={label}
      className={`block h-2 w-full appearance-none overflow-hidden rounded-full bg-surface-container-high [&::-webkit-progress-bar]:bg-surface-container-high ${colors[tone]}`}
    />
  );
}

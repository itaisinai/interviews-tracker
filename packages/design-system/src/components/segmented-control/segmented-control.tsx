import { Fragment } from "react";

export type SegmentedControlProps<T extends string> = {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  /** Any combination of options, including none. */
  value: readonly T[];
  onChange: (value: T[]) => void;
};

export function SegmentedControl<T extends string>({ label, options, value, onChange }: SegmentedControlProps<T>) {
  function toggle(toggled: T) {
    onChange(value.includes(toggled) ? value.filter((item) => item !== toggled) : [...value, toggled]);
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="flex min-h-11 w-full min-w-0 items-stretch gap-0.5 rounded-lg border border-outline-variant bg-surface-container-lowest p-1 md:min-h-10 md:w-auto"
    >
      {options.map((option, index) => (
        <Fragment key={option.value}>
          {index > 0 ? <span aria-hidden="true" className="w-px self-stretch bg-outline-variant" /> : null}
          <button
            type="button"
            aria-pressed={value.includes(option.value)}
            onClick={() => toggle(option.value)}
            className="group relative isolate flex-auto rounded-md px-2 text-label-md font-semibold text-on-surface-variant transition duration-200 hover:bg-surface-container hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary active:scale-95 aria-pressed:text-on-primary motion-reduce:transition-none md:px-3"
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 -z-10 scale-50 rounded-md bg-primary opacity-0 transition duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-aria-pressed:scale-100 group-aria-pressed:opacity-100 motion-reduce:transition-none"
            />
            {option.label}
          </button>
        </Fragment>
      ))}
    </div>
  );
}

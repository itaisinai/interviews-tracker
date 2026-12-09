import { useState } from "react";

const sizes = {
  compact: "size-8 text-label-md",
  regular: "size-10 text-label-md",
  content: "w-12 self-stretch text-body-lg",
};

export function IdentityAvatar({
  initials,
  src,
  size = "regular",
}: {
  initials: string;
  src?: string | readonly string[];
  size?: keyof typeof sizes;
}) {
  const [failedSources, setFailedSources] = useState<ReadonlySet<string>>(() => new Set());
  const sources = typeof src === "string" ? [src] : src;
  const currentSrc = sources?.find((source) => source && !failedSources.has(source));

  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-[rgb(var(--color-action-wash))] font-semibold text-primary ${sizes[size]}`}
    >
      {currentSrc ? (
        <img
          key={currentSrc}
          alt=""
          src={currentSrc}
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-contain"
          onError={() => setFailedSources((failed) => new Set(failed).add(currentSrc))}
        />
      ) : (
        initials
      )}
    </span>
  );
}

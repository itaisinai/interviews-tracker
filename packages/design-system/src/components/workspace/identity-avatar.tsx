import { useState } from "react";

export function IdentityAvatar({ initials, src }: { initials: string; src?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();

  return (
    <span
      aria-hidden="true"
      className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-[rgb(var(--color-action-wash))] text-label-md font-semibold text-primary"
    >
      {src && src !== failedSrc ? (
        <img
          alt=""
          src={src}
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
          className="size-full object-contain"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        initials
      )}
    </span>
  );
}

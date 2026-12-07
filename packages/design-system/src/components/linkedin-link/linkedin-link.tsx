import { Linkedin } from "lucide-react";

export function LinkedInLink({ href, name }: { href: string; name: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`View ${name} on LinkedIn`}
      className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg bg-[rgb(var(--color-linkedin))] px-3 py-2 text-sm font-semibold text-white hover:bg-[rgb(var(--color-linkedin-hover))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <Linkedin aria-hidden="true" className="size-4 shrink-0" />
      <bdi className="min-w-0 break-words">{name}</bdi>
    </a>
  );
}

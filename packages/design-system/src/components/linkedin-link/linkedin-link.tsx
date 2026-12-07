import { Linkedin } from "lucide-react";

type LinkedInLinkProps = {
  href: string;
  name: string;
};

export function LinkedInLink({ href, name }: LinkedInLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`View ${name} on LinkedIn`}
      className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg bg-[#0a66c2] px-3 py-2 text-sm font-semibold text-white hover:bg-[#004182] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <Linkedin aria-hidden="true" className="size-4 shrink-0" />
      <bdi className="min-w-0 break-words">{name}</bdi>
    </a>
  );
}

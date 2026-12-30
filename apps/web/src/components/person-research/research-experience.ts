import type { CompanyExperience } from "@interviews-tracker/design-system";

import type { PersonResearchResult } from "../../lib/types";
import { experienceLogoSources } from "../company-logo/company-logo-src";

export type ResearchExperience = NonNullable<PersonResearchResult["research"]["experience"]>;

export function toExperienceTimeline(experience: ResearchExperience): CompanyExperience[] {
  return experience.map((entry) => ({
    companyName: entry.company,
    companyUrl: entry.companyUrl,
    companyLogo: experienceLogoSources(entry.company, entry.companyUrl),
    totalDuration: entry.totalDuration ?? "",
    positions: (entry.positions ?? []).map((position) => {
      const [startDate = "", endDate = ""] = (position.dates ?? "").split(" - ");
      return {
        title: position.title,
        startDate: startDate.trim(),
        endDate: endDate.trim() || "Present",
        duration: position.duration ?? "",
        description: position.description,
      };
    }),
  }));
}

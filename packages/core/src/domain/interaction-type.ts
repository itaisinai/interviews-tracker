const phoneCallTypes = new Set([
  "phone call",
  "phone interview",
  "phone screen",
  "screening call",
  "phone screen call",
]);
const recruitingRole = /\b(?:recruiter|recruiting|recruitment|talent acquisition|hr|human resources)\b/i;
const technicalRole =
  /\b(?:hiring manager|engineer(?:ing)?|developer|architect|cto|chief technology officer|tech(?:nical)? lead)\b/i;

export function classifyInteractionType<Type extends string>(
  type: Type,
  personRole?: string | null
): Type | "Hiring Manager Interview" {
  if (
    phoneCallTypes.has(type.trim().toLowerCase()) &&
    personRole &&
    !recruitingRole.test(personRole) &&
    technicalRole.test(personRole)
  ) {
    return "Hiring Manager Interview";
  }

  return type;
}

export function classifyInteractionDraft<Draft extends { type: string; personRole?: string | null }>(draft: Draft) {
  const { type, ...fields } = draft;
  return { ...fields, type: classifyInteractionType<Draft["type"]>(type, draft.personRole) };
}

import { z } from "zod";

import {
  aiParseResponseSchema,
  companyEnrichmentSchema,
  gmailEmailClassificationSchema,
  gmailInteractionDraftSchema,
  interactionDraftSchema,
} from "@interviews-tracker/ai";
import {
  buildEmailInteractionParserSystemPrompt,
  buildInteractionTextParserSystemPrompt,
  buildJobParserSystemPrompt,
} from "@interviews-tracker/ai";
import { interactionStatusSchema, interactionTypeSchema } from "@interviews-tracker/core";

import { createTimer } from "../../lib/logger.js";
import { promoteOverdueInteractionStatusForRead } from "../../repositories/interaction-read-normalizer.js";

import { llmModel, requestLlm } from "./llm-request.js";

export type ParsedJobDescription = typeof aiParseResponseSchema._type;
export type CompanyEnrichment = typeof companyEnrichmentSchema._type;
export type SmartMergeFeedbackResult = {
  mergedNotes: string;
  suggestedStatus: z.infer<typeof interactionStatusSchema> | null;
  suggestedOutcome: string | null;
};

export interface AiParserService {
  createStructuredOutput(input: { name: string; schema: unknown; systemPrompt: string; text: string }): Promise<string>;
  parseJobDescription(text: string): Promise<ParsedJobDescription>;
  parseCompanyEnrichment(text: string): Promise<CompanyEnrichment>;
  classifyGmailEmails(input: {
    companyName: string;
    aliases?: string[];
    roleTitle?: string | null;
    candidates: Array<{
      messageId: string;
      subject: string;
      from: string;
      snippet: string;
      date: string;
      senderDomain?: string | null;
    }>;
  }): Promise<Array<z.infer<typeof gmailEmailClassificationSchema>>>;
  parseStructuredGmailEmailToInteraction(input: {
    companyName: string;
    roleTitle?: string | null;
    email: unknown;
    derived: {
      date: string;
      endDate: string | null;
      dateSource: "calendar" | "text" | "header";
      type: string;
      stage: string | null;
      status: z.infer<typeof gmailInteractionDraftSchema>["status"];
      personName: string | null;
      personRole: string | null;
      agenda: string | null;
      notes: string | null;
      followUp: string | null;
    };
  }): Promise<z.infer<typeof gmailInteractionDraftSchema>>;
  parseMultipleEmailsToInteraction(input: {
    companyName: string;
    roleTitle?: string | null;
    emails: Array<{
      subject: string;
      from: string;
      date: string;
      body: string;
      calendar?: {
        start?: string | null;
        end?: string | null;
        summary?: string | null;
        location?: string | null;
      } | null;
    }>;
  }): Promise<z.infer<typeof interactionDraftSchema>>;
  parseInteractionText(input: {
    companyName: string;
    roleTitle?: string | null;
    opportunityContext?: string | null;
    text: string;
    nowIso: string;
  }): Promise<z.infer<typeof interactionDraftSchema>>;
  smartMergeFeedback(input: {
    companyName: string;
    roleTitle: string;
    existingNotes: string | null;
    feedbackItems: Array<{
      content: string;
      source: string;
      date: Date;
    }>;
  }): Promise<SmartMergeFeedbackResult>;
}

const parsedJobDescriptionJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "companyName",
    "product",
    "roleTitle",
    "pipelineType",
    "status",
    "company",
    "role",
    "process",
    "rawImportantNotes",
  ],
  properties: {
    companyName: { type: ["string", "null"] },
    product: { type: ["string", "null"] },
    roleTitle: { type: ["string", "null"] },
    pipelineType: { type: ["string", "null"], enum: ["POTENTIAL", "ACTIVE_PROCESS", null] },
    status: { type: ["string", "null"] },
    company: {
      type: "object",
      additionalProperties: false,
      required: [
        "employees",
        "stage",
        "domains",
        "workModel",
        "location",
        "funding",
        "customersTraction",
        "companyDescription",
        "productDescription",
      ],
      properties: {
        employees: { type: ["string", "null"] },
        stage: { type: ["string", "null"] },
        domains: { type: "array", items: { type: "string" } },
        workModel: { type: ["string", "null"] },
        location: { type: ["string", "null"] },
        funding: { type: ["string", "null"] },
        customersTraction: { type: ["string", "null"] },
        companyDescription: { type: ["string", "null"] },
        productDescription: { type: ["string", "null"] },
      },
    },
    role: {
      type: "object",
      additionalProperties: false,
      required: ["techStack", "backendFrontendSplit", "responsibilities", "requirements", "niceToHave", "compensation"],
      properties: {
        techStack: { type: "array", items: { type: "string" } },
        backendFrontendSplit: { type: ["string", "null"] },
        responsibilities: { type: "array", items: { type: "string" } },
        requirements: { type: "array", items: { type: "string" } },
        niceToHave: { type: "array", items: { type: "string" } },
        compensation: { type: ["string", "null"] },
      },
    },
    process: {
      type: "object",
      additionalProperties: false,
      required: ["knownNextInteraction", "knownContact", "suggestedNextStep"],
      properties: {
        knownNextInteraction: { type: ["string", "null"] },
        knownContact: { type: ["string", "null"] },
        suggestedNextStep: { type: ["string", "null"] },
      },
    },
    rawImportantNotes: { type: "array", items: { type: "string" } },
  },
} as const;

const companyEnrichmentJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "companyName",
    "employees",
    "stage",
    "domains",
    "workModel",
    "location",
    "funding",
    "investmentRounds",
    "companyDescription",
    "productDescription",
    "customersTraction",
    "techStack",
    "backendFrontendSplit",
    "compensationNotes",
    "officeDaysPerWeek",
    "rawImportantNotes",
  ],
  properties: {
    companyName: { type: ["string", "null"] },
    employees: { type: ["string", "null"] },
    stage: { type: ["string", "null"] },
    domains: { type: "array", items: { type: "string" } },
    workModel: { type: ["string", "null"] },
    location: { type: ["string", "null"] },
    funding: { type: ["string", "null"] },
    investmentRounds: { type: ["string", "null"] },
    companyDescription: { type: ["string", "null"] },
    productDescription: { type: ["string", "null"] },
    customersTraction: { type: ["string", "null"] },
    techStack: { type: "array", items: { type: "string" } },
    backendFrontendSplit: { type: ["string", "null"] },
    compensationNotes: { type: ["string", "null"] },
    officeDaysPerWeek: { type: ["number", "null"] },
    rawImportantNotes: { type: "array", items: { type: "string" } },
  },
} as const;

const gmailEmailClassificationBatchJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["results"],
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["messageId", "isRelevant", "confidence", "emailType", "reason"],
        properties: {
          messageId: { type: "string" },
          isRelevant: { type: "boolean" },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          emailType: {
            type: "string",
            enum: ["INTERVIEW_INVITATION", "RECRUITER_MESSAGE", "FOLLOW_UP", "REJECTION", "OFFER", "UNRELATED"],
          },
          reason: { type: "string" },
        },
      },
    },
  },
} as const;

const interactionDraftJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "date",
    "endDate",
    "type",
    "stage",
    "status",
    "personName",
    "personRole",
    "agenda",
    "meetingLink",
    "notes",
    "outcome",
    "followUp",
  ],
  properties: {
    date: { type: "string" },
    endDate: { type: ["string", "null"] },
    type: { type: "string", enum: [...interactionTypeSchema.options] },
    stage: { type: ["string", "null"] },
    status: { type: "string", enum: ["SCHEDULED", "DONE", "REJECTED", "CANCELLED", "NEEDS_FOLLOW_UP"] },
    personName: { type: ["string", "null"] },
    personRole: { type: ["string", "null"] },
    agenda: { type: ["string", "null"] },
    meetingLink: { type: ["string", "null"] },
    notes: { type: ["string", "null"] },
    outcome: { type: ["string", "null"] },
    followUp: { type: ["string", "null"] },
  },
} as const;

export class OpenAiParserService implements AiParserService {
  constructor(
    private readonly apiKey?: string,
    private readonly model = llmModel()
  ) {}

  async parseJobDescription(text: string): Promise<ParsedJobDescription> {
    console.log("=== JOB PARSER START ===");
    console.log("[PARSER INPUT] Text length:", text.length);
    console.log("[PARSER INPUT] Text preview:", text.slice(0, 300));

    const systemPrompt = [
      buildJobParserSystemPrompt(),
      "This is an ingestion engine, not a summary generator.",
      "Preserve every explicit fact that could help the user later, even if the result is verbose.",
      "Put any useful leftover details into rawImportantNotes or suggestedNextStep instead of discarding them.",
      "Return only data that matches the provided JSON schema.",
    ].join("\n\n");

    console.log("[PARSER PROMPT] System prompt length:", systemPrompt.length);
    console.log("[PARSER PROMPT] System prompt preview:", systemPrompt.slice(0, 500));

    const outputText = await this.createStructuredOutput({
      name: "parsed_job_description",
      schema: parsedJobDescriptionJsonSchema,
      systemPrompt,
      text,
    });

    console.log("[PARSER OUTPUT] Raw AI response:", outputText);

    const parsed = JSON.parse(outputText);
    console.log("[PARSER OUTPUT] Parsed JSON - companyName:", parsed.companyName);
    console.log("[PARSER OUTPUT] Parsed JSON - product:", parsed.product);
    console.log("[PARSER OUTPUT] Parsed JSON - roleTitle:", parsed.roleTitle);
    console.log("[PARSER OUTPUT] Parsed JSON - status:", parsed.status);
    console.log("[PARSER OUTPUT] Full parsed object:", JSON.stringify(parsed, null, 2));

    const validated = aiParseResponseSchema.parse(parsed);
    console.log("[PARSER OUTPUT] Validated - companyName:", validated.companyName);
    console.log("[PARSER OUTPUT] Validated - product:", validated.product);
    console.log("=== JOB PARSER END ===");

    return validated;
  }

  async parseCompanyEnrichment(text: string): Promise<CompanyEnrichment> {
    const outputText = await this.createStructuredOutput({
      name: "company_enrichment",
      schema: companyEnrichmentJsonSchema,
      systemPrompt: [
        "Extract structured company research for a job-search CRM from pasted notes, recruiter text, website snippets, or job descriptions.",
        "Focus on company size, stage, domain, work model, days from home or office, location, funding and investment rounds, product, traction, and tech stack.",
        "Use null for unknown scalar fields and [] for unknown lists.",
        "Do not invent facts. Preserve uncertainty in rawImportantNotes when needed.",
      ].join(" "),
      text,
    });

    return companyEnrichmentSchema.parse(JSON.parse(outputText));
  }

  async classifyGmailEmails(input: {
    companyName: string;
    aliases?: string[];
    roleTitle?: string | null;
    candidates: Array<{
      messageId: string;
      subject: string;
      from: string;
      snippet: string;
      date: string;
      senderDomain?: string | null;
    }>;
  }): Promise<Array<z.infer<typeof gmailEmailClassificationSchema>>> {
    const isGeneralOpportunitySearch = input.companyName.toLowerCase() === "job opportunity";

    const outputText = await this.createStructuredOutput({
      name: "gmail_email_classification_batch",
      schema: gmailEmailClassificationBatchJsonSchema,
      systemPrompt: [
        "Classify each Gmail candidate for a job-search CRM.",
        "Relevant means the email likely matters for the hiring process, even if confidence is only medium.",
        "",
        "STRICT FILTERING RULES - Mark as UNRELATED and isRelevant=false:",
        "1. Automated notifications:",
        "   - Google Calendar notifications/reminders (from calendar-notification@google.com, calendar@google.com)",
        "   - System error notifications (PrismaClientValidationError, alerts, exceptions)",
        "   - Generic system or vendor alerts without substantive hiring content",
        "Recruiting platforms may send genuine invitations, reschedules, and application confirmations from automated addresses. Classify these by the subject and snippet.",
        "",
        "2. Pure reminder emails with no content:",
        "   - Subject starting with 'Notification:', 'Reminder:', 'Alert:'",
        "   - Emails that just remind about a calendar event without additional context",
        "   - Automated meeting reminders from third-party platforms",
        "",
        "3. Meeting invitations that are NOT job-related:",
        "   - Personal meetings, team meetings with current employer",
        "   - Events that don't involve interviews or recruitment",
        "",
        "4. Completely unrelated content:",
        "   - Receipts, invoices, order confirmations",
        "   - Newsletters, marketing emails",
        "   - Social media notifications",
        "",
        isGeneralOpportunitySearch
          ? [
              "IMPORTANT: This is a general opportunity discovery search (not scoped to a specific company).",
              "Be EXTRA strict. Mark as RELEVANT only if:",
              "- Direct recruiter outreach about job opportunities (from a real person)",
              "- Job interview invitations WITH substantive content (not just automated reminders)",
              "- Offer letters or employment discussions",
              "- Actual job application follow-ups from companies",
              "",
              "KEY: If the email body/snippet contains NO meaningful content beyond 'you have a meeting',",
              "it's just a notification → mark as UNRELATED.",
            ].join("\n")
          : [
              `Target company: ${input.companyName}`,
              input.aliases?.length ? `Also known as: ${input.aliases.join(", ")}` : null,
              input.roleTitle ? `Target role: ${input.roleTitle}` : null,
              "",
              "For company-specific searches:",
              "- CRITICAL: Check if email is ABOUT applying/interviewing at the target company",
              "- vs. just MENTIONING the target company in passing, comparisons, or examples",
              "",
              "Mark as UNRELATED if:",
              "- Email is about a DIFFERENT company that just mentions target company",
              "  Example: 'Interview with CompanyX' where body says 'unlike [TargetCompany]...'",
              "- Email from different company's recruiter/domain mentioning target in comparison",
              "- Email signature, footer, or body text casually mentions target company",
              "",
              "Mark as RELEVANT only if:",
              "- Email is FROM the target company's domain (strong signal)",
              "- Email subject/body is clearly about YOUR application/interview at target company",
              "- Recruiter is discussing target company opportunity with you specifically",
              "",
              "Still filter out pure notifications/reminders even if from the target company.",
            ]
              .filter(Boolean)
              .join("\n"),
        "Return results in the same order as the input candidates array.",
      ]
        .filter(Boolean)
        .join("\n\n"),
      text: JSON.stringify(input.candidates),
    });

    const parsed = JSON.parse(outputText) as { results?: Array<z.infer<typeof gmailEmailClassificationSchema>> };
    return z.array(gmailEmailClassificationSchema).parse(parsed.results ?? []);
  }

  async parseStructuredGmailEmailToInteraction(input: {
    companyName: string;
    roleTitle?: string | null;
    email: unknown;
    derived: {
      date: string;
      endDate: string | null;
      dateSource: "calendar" | "text" | "header";
      type: string;
      stage: string | null;
      status: z.infer<typeof gmailInteractionDraftSchema>["status"];
      personName: string | null;
      personRole: string | null;
      agenda: string | null;
      notes: string | null;
      followUp: string | null;
    };
  }): Promise<z.infer<typeof gmailInteractionDraftSchema>> {
    const derivedPrompt = {
      date: input.derived.date,
      endDate: input.derived.endDate,
      dateSource: input.derived.dateSource,
      notes: input.derived.notes,
    };

    const outputText = await this.createStructuredOutput({
      name: "gmail_interaction_draft",
      schema: interactionDraftJsonSchema,
      systemPrompt: [
        buildEmailInteractionParserSystemPrompt(),
        "You are given a structured email object and derived hints from calendar/text extraction.",
        "Use the structured email and calendar contents to determine the interaction draft yourself.",
        "Use the derived date and notes only as supporting context, not as a type or stage guess.",
        "Classify confirmed phone calls using the phone-call rules, including the Hiring Manager Interview exception.",
        "If the email clearly describes a phone call and the stage is not more specific, stage can be Interview.",
        "Prefer the derived date when it comes from a calendar invite or explicit meeting time.",
        "",
        "IMPORTANT extraction requirements:",
        "- Extract personName and personRole from interviewer mentions (e.g., 'Interview with [Name]', '[Name] (Title)')",
        "- Always extract meetingLink from video conference URLs (meet.google.com, zoom.us, etc.)",
        "- For notes: preserve ALL actionable prep details (interviewer, format, requirements, language options, special instructions)",
        "- Include technical requirements (camera on, screen sharing, tools needed)",
        "- Include interview format/style (LeetCode-style, behavioral, case study)",
        "- Include phone dial-in numbers with PINs if provided",
        "- Do NOT include redundant metadata (subject, from, date) in notes",
        "",
        "Fill agenda, notes, outcome, followUp, and personRole comprehensively when explicit in the structured email.",
        "Never upgrade a generic Interview to Final Interview.",
        "If stage is only Interview, keep it as Interview.",
        `Company: ${input.companyName}`,
        input.roleTitle ? `Role: ${input.roleTitle}` : null,
        `Derived date/context: ${JSON.stringify(derivedPrompt)}`,
        `Email: ${JSON.stringify(input.email)}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      text: JSON.stringify(input.email),
    });

    const aiInteraction = interactionDraftSchema.parse(JSON.parse(outputText));
    return interactionDraftSchema.parse({
      ...aiInteraction,
      date: aiInteraction.date?.trim() ? aiInteraction.date : input.derived.date,
      endDate: aiInteraction.endDate?.trim() ? aiInteraction.endDate : input.derived.endDate,
      // Use AI-generated notes directly - derived notes are already included in the AI prompt as context
      // and the AI has been instructed to extract comprehensive details, so no need to append raw metadata
      notes: aiInteraction.notes || null,
    });
  }

  async parseMultipleEmailsToInteraction(input: {
    companyName: string;
    roleTitle?: string | null;
    emails: Array<{
      subject: string;
      from: string;
      date: string;
      body: string;
      calendar?: {
        start?: string | null;
        end?: string | null;
        summary?: string | null;
        location?: string | null;
      } | null;
    }>;
  }): Promise<z.infer<typeof interactionDraftSchema>> {
    console.log("[AI PARSE] Starting parseMultipleEmailsToInteraction");
    console.log("[AI PARSE] Company:", input.companyName, "Role:", input.roleTitle);
    console.log("[AI PARSE] Number of emails:", input.emails.length);

    input.emails.forEach((email, i) => {
      console.log(`[AI PARSE] Email ${i + 1}:`, {
        subject: email.subject,
        from: email.from,
        date: email.date,
        bodyLength: email.body.length,
        bodyPreview: `${email.body.slice(0, 150)}...`,
        hasCalendar: !!email.calendar,
        calendarStart: email.calendar?.start,
        calendarEnd: email.calendar?.end,
      });
    });

    const emailsText = JSON.stringify(input.emails, null, 2);

    const systemPrompt = [
      `Parse multiple recruitment emails into a single interaction record for ${input.companyName}${input.roleTitle ? ` - ${input.roleTitle}` : ""}.`,
      "",
      "Rules:",
      "- A request to select an interview time is an Email requiring follow-up. Booking URLs belong in followUp. Only a confirmed event supplies meeting time and meetingLink.",
      "- Use the LATEST calendar time if multiple exist",
      "- IMPORTANT: If calendar.start and calendar.end are provided, use calendar.start for 'date' and calendar.end for 'endDate'",
      "- Set endDate to null only if no calendar end time is available",
      "- Combine all unique participant names with 'and'",
      "",
      "Person extraction:",
      "- Extract personName and personRole from: email signatures, calendar organizer, or explicit mentions like 'You'll be meeting with [Name] ([Role])'",
      "- Look for patterns like: 'Interview with [Name]', '[Name] (Banking Team Lead)', 'Interviewer: [Name]'",
      "- Check LinkedIn profile links or role mentions in the body",
      "",
      "Meeting link extraction:",
      "- Always extract meetingLink from: Google Meet URLs (meet.google.com/*), Zoom links (zoom.us/* or us0*.zoom.us/*), Microsoft Teams, or other video conference URLs",
      "- Prefer explicit 'Join with Google Meet' or 'Join via Zoom' links over plain URLs in text",
      "",
      "Notes extraction (COMPREHENSIVE, not just summary):",
      "- Extract ALL actionable interview preparation details including:",
      "  * Interviewer name/role/title (if not already in personName/personRole)",
      "  * Meeting format (video, phone, in-person) and location details",
      "  * Technical requirements: camera on/off, screen sharing, specific tools/software",
      "  * What to prepare or bring (laptop, whiteboard, portfolio)",
      "  * Interview format/style (behavioral, technical, LeetCode-style, case study, etc.)",
      "  * Coding language options or preferences (e.g., 'Python preferred, JS/TS/Node available')",
      "  * Special instructions (AI recording notice, opt-out options, parking info)",
      "  * Dial-in phone numbers with PINs if provided as backup",
      "  * Dress code, office location, who to ask for, building access codes",
      "- Do NOT include redundant metadata already captured in other fields (subject, from, date)",
      "- Keep comprehensive but organized - use bullet points or short paragraphs for readability",
      "- Preserve specific details like: 'Ido Raz (Banking Team Lead)', 'LeetCode-style practical problem', 'Camera must be on'",
      "",
      "Type/Stage:",
      "- For type/stage: prefer more specific over generic",
      "",
      "Output:",
      "- Return structured JSON matching the schema",
    ].join("\n");

    console.log("[AI PARSE] System prompt:", systemPrompt);
    console.log("[AI PARSE] Input text length:", emailsText.length);

    const outputText = await this.createStructuredOutput({
      name: "parse_multiple_emails",
      schema: interactionDraftJsonSchema,
      systemPrompt,
      text: emailsText,
    });

    console.log("[AI PARSE] Raw AI output:", outputText);

    const parsed = interactionDraftSchema.parse(JSON.parse(outputText));

    console.log("[AI PARSE] Parsed result:", {
      date: parsed.date,
      endDate: parsed.endDate,
      type: parsed.type,
      stage: parsed.stage,
      status: parsed.status,
      personName: parsed.personName,
      notesLength: parsed.notes?.length,
      notesPreview: parsed.notes?.slice(0, 200),
    });

    return parsed;
  }

  async parseInteractionText(input: {
    companyName: string;
    roleTitle?: string | null;
    opportunityContext?: string | null;
    text: string;
    nowIso: string;
  }): Promise<z.infer<typeof interactionDraftSchema>> {
    const outputText = await this.createStructuredOutput({
      name: "interaction_text_draft",
      schema: interactionDraftJsonSchema,
      systemPrompt: [
        buildInteractionTextParserSystemPrompt({
          companyName: input.companyName,
          roleTitle: input.roleTitle ?? null,
          opportunityContext: input.opportunityContext ?? null,
          nowIso: input.nowIso,
        }),
        "You are given pasted text, not a structured email object.",
        "Do not change explicit facts into more advanced hiring stages.",
        "If the date is not explicit, use the fallback date and note that it should be verified.",
      ].join("\n\n"),
      text: input.text,
    });

    return promoteOverdueInteractionStatusForRead(interactionDraftSchema.parse(JSON.parse(outputText)));
  }

  async createStructuredOutput(input: { name: string; schema: unknown; systemPrompt: string; text: string }) {
    const timer = createTimer("llm", `openai ${input.name}`, { model: this.model });
    const response = await requestLlm(
      "chat/completions",
      {
        model: this.model,
        messages: [
          {
            role: "system",
            content: input.systemPrompt,
          },
          {
            role: "user",
            content: input.text,
          },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: input.name,
            strict: true,
            schema: input.schema,
          },
        },
      },
      this.apiKey
    );

    if (!response.ok) {
      timer.fail(new Error(`OpenAI parser failed: ${response.status}`), { name: input.name });
      throw new Error(`OpenAI parser failed: ${response.status} ${await response.text()}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        message?: {
          content?: string;
        };
      }>;
    };
    const outputText = payload.choices?.[0]?.message?.content;

    if (!outputText) {
      timer.fail(new Error("OpenAI parser returned no text output."), { name: input.name });
      throw new Error("OpenAI parser returned no text output.");
    }

    timer.end({ name: input.name });
    return outputText;
  }

  async smartMergeFeedback(input: {
    companyName: string;
    roleTitle: string;
    existingNotes: string | null;
    feedbackItems: Array<{
      content: string;
      source: string;
      date: Date;
    }>;
  }): Promise<SmartMergeFeedbackResult> {
    console.log("[AI SMART MERGE] Starting smart merge", {
      companyName: input.companyName,
      roleTitle: input.roleTitle,
      existingNotesLength: input.existingNotes?.length ?? 0,
      feedbackCount: input.feedbackItems.length,
    });

    const systemPrompt = `You are merging feedback into interview notes for ${input.companyName} - ${input.roleTitle}.

Your task:
1. Read the existing notes (if any)
2. Read all feedback items (from WhatsApp, manual input, etc.)
3. Smart-merge them into ONE cohesive, concise note
4. Detect if the feedback indicates the interview status changed (rejected, accepted, waiting, etc.)
5. Extract the interview outcome if mentioned

Rules for mergedNotes:
- Keep the most important interview preparation info (what to expect, who you're meeting, location, format)
- Add new insights from feedback WITHOUT duplication
- If feedback contradicts existing notes, prefer the newer feedback
- Keep it 2-5 sentences, concise and actionable
- Focus on what helps the candidate prepare

Rules for suggestedStatus:
- Return "REJECTED" if feedback indicates they decided NOT to move forward/continue (לא להמשיך, לא ממשיכים, החליטו לא)
- Return "DONE" if this was the completed interview (not about next steps)
- Return null if no status change is indicated
- Valid values: "SCHEDULED", "DONE", "REJECTED", "CANCELLED", "NEEDS_FOLLOW_UP", or null

Rules for suggestedOutcome:
- Summarize what happened and the decision in 1-2 sentences
- Include reasons if given (e.g., "They need someone with deeper backend experience")
- Return null if no clear outcome mentioned

Return JSON with all three fields.`;

    const userPrompt = `
EXISTING NOTES:
${input.existingNotes || "(none)"}

NEW FEEDBACK:
${input.feedbackItems
  .map(
    (f, i) => `
[${i + 1}] Source: ${f.source}, Date: ${f.date.toISOString()}
${f.content}
`
  )
  .join("\n")}

Merge them into one concise note:`;

    console.log("[AI SMART MERGE] System prompt length:", systemPrompt.length);
    console.log("[AI SMART MERGE] User prompt length:", userPrompt.length);

    const result = await this.createStructuredOutput({
      name: "smart_merge_feedback",
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["mergedNotes", "suggestedStatus", "suggestedOutcome"],
        properties: {
          mergedNotes: { type: "string" },
          suggestedStatus: {
            type: ["string", "null"],
            enum: ["SCHEDULED", "DONE", "REJECTED", "CANCELLED", "NEEDS_FOLLOW_UP", null],
          },
          suggestedOutcome: { type: ["string", "null"] },
        },
      },
      systemPrompt,
      text: userPrompt,
    });

    const parsed = JSON.parse(result) as {
      mergedNotes?: string;
      suggestedStatus?: z.infer<typeof interactionStatusSchema> | null;
      suggestedOutcome?: string | null;
    };

    console.log("[AI SMART MERGE] Result:", {
      mergedNotesLength: parsed.mergedNotes?.length ?? 0,
      suggestedStatus: parsed.suggestedStatus,
      suggestedOutcomeLength: parsed.suggestedOutcome?.length ?? 0,
    });

    return {
      mergedNotes: parsed.mergedNotes ?? "",
      suggestedStatus: parsed.suggestedStatus ?? null,
      suggestedOutcome: parsed.suggestedOutcome ?? null,
    };
  }
}

export function createAiParserService(): AiParserService {
  return new OpenAiParserService();
}

let aiParserServiceInstance: AiParserService | undefined;

export function getAiParserService() {
  aiParserServiceInstance ??= createAiParserService();
  return aiParserServiceInstance;
}

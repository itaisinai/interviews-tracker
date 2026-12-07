import { Calendar, CheckCircle2, Clock, MapPin, MessageSquare, Sparkles, User, Video } from "lucide-react";

import {
  ActionGroup,
  Badge,
  Button,
  Icon,
  Stack,
  Text,
  WorkspaceColumns,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import type {
  GmailEmailExtractionAnalysis,
  GmailInteractionDraft,
  GmailStructuredEmail,
  Interaction,
} from "../../lib/types";

import { ChangeRow } from "./gmail-change-row";
import type { InteractionDiffField } from "./gmail-interaction-panel-helpers";
import { GmailReviewSidebar } from "./gmail-review-sidebar";

type GmailChangesReviewProps = {
  draft: GmailInteractionDraft;
  selectedEmail: GmailStructuredEmail;
  analysis: GmailEmailExtractionAnalysis | null;
  attachTargetInteraction: Interaction | null;
  changedInteractionFields: Set<InteractionDiffField>;
  isAttachMode: boolean;
  hasParsedInteractionChanges: boolean;
  isAttaching: boolean;
  saveInteractionPending: boolean;
  onAcceptChanges: () => void;
  onEditManually: () => void;
  onCancel: () => void;
};

export function GmailChangesReview({
  draft,
  selectedEmail,
  analysis,
  attachTargetInteraction,
  changedInteractionFields,
  isAttachMode,
  hasParsedInteractionChanges,
  isAttaching,
  saveInteractionPending,
  onAcceptChanges,
  onEditManually,
  onCancel,
}: GmailChangesReviewProps) {
  const current = attachTargetInteraction;
  const changesCount = changedInteractionFields.size;
  const confidencePercent = analysis ? (analysis.hasCalendar ? 95 : analysis.dateSource === "text" ? 85 : 75) : 95;

  const title = isAttachMode ? "Review changes" : "Review interaction";

  return (
    <WorkspaceColumns
      balance="primary"
      primary={
        <WorkspacePanel
          title={title}
          actions={
            changesCount ? (
              <Badge tone="green">
                {changesCount} {changesCount === 1 ? "change" : "changes"}
              </Badge>
            ) : undefined
          }
        >
          <Stack>
            <Text tone="muted">
              {isAttachMode && !hasParsedInteractionChanges
                ? "The email matches the existing interaction. Accept to attach it."
                : "Review the suggested values before saving."}
            </Text>
            <Stack spacing="compact">
              <ChangeRow
                icon={<Icon glyph={Calendar} size={16} />}
                label="Date"
                before={current?.date}
                after={draft.date}
                changed={changedInteractionFields.has("date")}
                formatValue={(val) => {
                  const date = new Date(val);
                  return date.toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  });
                }}
              />

              <ChangeRow
                icon={<Icon glyph={Clock} size={16} />}
                label="Time"
                before={current?.date}
                after={draft.date}
                beforeEnd={current?.endDate}
                afterEnd={draft.endDate}
                changed={changedInteractionFields.has("date")}
                formatValue={(start, end) => {
                  const startDate = new Date(start);
                  const startTime = startDate.toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  });

                  if (!end) return startTime;

                  const endDate = new Date(end);
                  const endTime = endDate.toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  });

                  const totalMinutes = Math.round((endDate.getTime() - startDate.getTime()) / 60_000);
                  const hours = Math.floor(totalMinutes / 60);
                  const minutes = totalMinutes % 60;

                  let duration = "";
                  if (totalMinutes < 60) {
                    duration = `${totalMinutes}m`;
                  } else if (minutes === 0) {
                    duration = `${hours}h`;
                  } else {
                    duration = `${hours}h ${minutes}m`;
                  }

                  return `${startTime} - ${endTime} (${duration})`;
                }}
              />

              <ChangeRow
                icon={<Icon glyph={Sparkles} size={16} />}
                label="Stage"
                before={current?.stage}
                after={draft.stage}
                changed={changedInteractionFields.has("stage")}
              />

              <ChangeRow
                icon={<Icon glyph={User} size={16} />}
                label="Person"
                before={current?.personName}
                after={draft.personName}
                changed={changedInteractionFields.has("personName")}
              />

              <ChangeRow
                icon={<Icon glyph={User} size={16} />}
                label="Role"
                before={current?.personRole}
                after={draft.personRole}
                changed={changedInteractionFields.has("personRole")}
              />

              <ChangeRow
                icon={<Icon glyph={Video} size={16} />}
                label="Meeting Link"
                before={current?.meetingLink}
                after={draft.meetingLink}
                changed={changedInteractionFields.has("meetingLink")}
                formatValue={(val) => (val ? "Available" : "—")}
              />

              {selectedEmail.calendar?.location && (
                <ChangeRow
                  icon={<Icon glyph={MapPin} size={16} />}
                  label="Location"
                  before={null}
                  after={selectedEmail.calendar.location}
                  changed={true}
                />
              )}

              <ChangeRow
                icon={<Icon glyph={MessageSquare} size={16} />}
                label="Notes"
                before={current?.notes}
                after={draft.notes}
                changed={changedInteractionFields.has("notes")}
              />
            </Stack>

            <ActionGroup>
              <Button
                onClick={onAcceptChanges}
                loading={isAttaching || saveInteractionPending}
                loadingLabel="Saving..."
                variant="primary"
                layout="fill"
              >
                <Icon glyph={CheckCircle2} size={16} />
                Accept {isAttachMode && hasParsedInteractionChanges ? "changes" : "all"}
              </Button>

              <Button
                type="button"
                onClick={onEditManually}
                disabled={isAttaching || saveInteractionPending}
                variant="secondary"
              >
                Edit manually
              </Button>

              <Button type="button" onClick={onCancel} disabled={isAttaching || saveInteractionPending} variant="ghost">
                Cancel
              </Button>
            </ActionGroup>
          </Stack>
        </WorkspacePanel>
      }
      secondary={
        <GmailReviewSidebar selectedEmail={selectedEmail} analysis={analysis} confidencePercent={confidencePercent} />
      }
    />
  );
}

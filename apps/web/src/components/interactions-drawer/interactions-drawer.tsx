import { useEffect, useMemo, useState } from "react";
import { useMatch, useNavigate } from "react-router-dom";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button, Drawer, Stack } from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import { normalizeInteractionType } from "../../lib/enum-labels";
import { getInteractionTimelineBadgeMeta, promoteOverdueInteractionsForRead } from "../../lib/interaction-status";
import type { Interaction, InteractionDraft, Opportunity } from "../../lib/types";

import { interactionToDraft } from "./interaction-draft";
import { InteractionSummaryPanel } from "./interaction-summary-panel";
import { InteractionTimelinePanel } from "./interaction-timeline-panel";

type InteractionsDrawerProps = {
  selectedInteraction: Interaction | null;
  selectedOpportunity: Opportunity | null;
  currentCompanySlug?: string;
  onClose: () => void;
  fullscreen?: boolean;
  onSelectInteraction?: (interactionSlug: string) => void;
  onOperationStart?: () => void;
  onOperationEnd?: () => void;
};

export function InteractionsDrawer({
  selectedInteraction,
  selectedOpportunity,
  currentCompanySlug,
  onClose,
  fullscreen = false,
  onSelectInteraction,
  onOperationStart,
  onOperationEnd,
}: InteractionsDrawerProps) {
  const navigate = useNavigate();
  const currentOpportunitySlug = useMatch("/opportunities/:slug")?.params.slug;
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<InteractionDraft | null>(null);
  const [mountedInteraction, setMountedInteraction] = useState<Interaction | null>(selectedInteraction);
  const activeInteraction =
    selectedInteraction?.slug !== mountedInteraction?.slug
      ? (selectedInteraction ?? mountedInteraction)
      : mountedInteraction;
  // Derive opportunity from selectedOpportunity or mountedInteraction
  const opportunity = selectedOpportunity ?? activeInteraction?.jobOpportunity ?? null;

  // Use opportunity slug (prefer nested object's slug, fallback to FK for backward compatibility)
  const opportunitySlug = opportunity?.slug ?? mountedInteraction?.jobOpportunityId ?? "";

  useEffect(() => {
    if (selectedInteraction) setMountedInteraction(selectedInteraction);
  }, [selectedInteraction]);

  useEffect(() => {
    setIsEditing(false);
    setDraft(mountedInteraction ? interactionToDraft(mountedInteraction) : null);
  }, [mountedInteraction?.slug, mountedInteraction]);

  const timeline = useMemo(
    () => promoteOverdueInteractionsForRead(opportunity?.interactions ?? []),
    [opportunity?.interactions]
  );

  const selectedTimelineInteraction = useMemo(() => {
    // Always prefer mountedInteraction for latest data (gets updated on save)
    // Only use timeline for badge metadata
    return activeInteraction;
  }, [activeInteraction]);

  const headerBadge = selectedTimelineInteraction
    ? getInteractionTimelineBadgeMeta(selectedTimelineInteraction, timeline)
    : null;

  const refreshQueries = () => {
    void queryClient.invalidateQueries({
      queryKey: ["opportunity", opportunitySlug],
    });
    void queryClient.invalidateQueries({ queryKey: ["opportunities"] });
    void queryClient.invalidateQueries({ queryKey: ["interactions"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["companies"] });
    if (opportunitySlug) {
      void queryClient.invalidateQueries({
        queryKey: ["opportunity-contacts", opportunitySlug],
      });
    }
  };

  const deleteInteraction = useMutation({
    mutationFn: (interactionSlug: string) => api.deleteInteraction(interactionSlug),
    onMutate: () => onOperationStart?.(),
    onSuccess: () => {
      refreshQueries();
      onClose();
    },
    onSettled: () => onOperationEnd?.(),
  });

  const updateInteraction = useMutation({
    mutationFn: async () => {
      if (!selectedTimelineInteraction || !draft) {
        throw new Error("No interaction is ready to update.");
      }

      return api.updateInteraction(selectedTimelineInteraction.slug, draft);
    },
    onMutate: () => onOperationStart?.(),
    onSuccess: (savedInteraction) => {
      // Update the opportunity cache with saved interaction
      queryClient.setQueryData(["opportunity", opportunitySlug], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          interactions: old.interactions.map((int: any) =>
            int.slug === savedInteraction.slug ? savedInteraction : int
          ),
        };
      });

      // Update local drawer state so it shows fresh data immediately
      setMountedInteraction(savedInteraction);

      // Invalidate other queries
      refreshQueries();

      setIsEditing(false);
      setDraft(interactionToDraft(savedInteraction));
    },
    onSettled: () => onOperationEnd?.(),
  });

  if (!activeInteraction) {
    return null;
  }

  const displayInteraction = selectedTimelineInteraction ?? activeInteraction;

  function handleOpenCompany() {
    if (!opportunity) return;
    if (currentCompanySlug && currentCompanySlug === opportunity.company.slug) {
      onClose();
      return;
    }
    navigate(`/companies/${encodeURIComponent(opportunity.company.slug)}`);
  }

  function handleOpenFullscreen() {
    if (!opportunity) return;
    onClose();
    if (currentOpportunitySlug !== opportunity.slug) {
      navigate(`/opportunities/${encodeURIComponent(opportunity.slug)}`);
    }
  }

  return (
    <Drawer
      open={Boolean(selectedInteraction)}
      size={fullscreen ? "full" : "wide"}
      onClose={onClose}
      title={fullscreen ? "Focused interview" : "Interaction details"}
      description={
        <>
          <bdi>{opportunity?.company.name ?? "Interaction"}</bdi> ·{" "}
          <bdi>{opportunity?.roleTitle ?? displayInteraction.type}</bdi>
        </>
      }
      actions={
        <>
          {opportunity?.company.name ? (
            <Button variant="secondary" leadingIcon="business" onClick={handleOpenCompany}>
              Company
            </Button>
          ) : null}
          {!fullscreen && opportunity ? (
            <Button variant="secondary" leadingIcon="open_in_full" onClick={handleOpenFullscreen}>
              Fullscreen
            </Button>
          ) : null}
        </>
      }
    >
      <Stack>
        <InteractionSummaryPanel
          interaction={displayInteraction}
          headerBadge={headerBadge}
          isEditing={isEditing}
          draft={draft}
          opportunitySlug={opportunitySlug}
          onToggleEditing={(aiSuggestion?: any) => {
            // If AI suggestion provided, use it to create draft
            if (aiSuggestion) {
              console.log("[DRAWER] Creating draft from AI suggestion:", aiSuggestion.notes?.slice(0, 100));
              setDraft({
                date: aiSuggestion.date || displayInteraction.date,
                endDate: aiSuggestion.endDate ?? null,
                type: normalizeInteractionType(aiSuggestion.type || displayInteraction.type),
                stage: aiSuggestion.stage ?? null,
                status: aiSuggestion.status || displayInteraction.status,
                personName: aiSuggestion.personName ?? null,
                personRole: aiSuggestion.personRole ?? null,
                agenda: aiSuggestion.agenda ?? null,
                meetingLink: aiSuggestion.meetingLink ?? null,
                gmailMessageId: displayInteraction.gmailMessageId ?? null,
                notes: aiSuggestion.notes ?? null,
                outcome: aiSuggestion.outcome ?? null,
                followUp: aiSuggestion.followUp ?? null,
              });
            } else {
              // Normal edit - use current interaction data
              setDraft(interactionToDraft(displayInteraction));
            }
            setIsEditing(true);
          }}
          onCancelEditing={() => {
            setIsEditing(false);
            setDraft(interactionToDraft(displayInteraction));
          }}
          onDraftChange={setDraft}
          onSave={() => void updateInteraction.mutate()}
          isSaving={updateInteraction.isPending}
          onDelete={() => {
            deleteInteraction.mutate(displayInteraction.slug);
          }}
          isDeleting={deleteInteraction.isPending && deleteInteraction.variables === displayInteraction.slug}
          opportunityCompanyName={opportunity?.company?.name}
        />

        <InteractionTimelinePanel
          companyName={opportunity?.company?.name ?? "Timeline"}
          interactions={timeline}
          selectedInteractionSlug={displayInteraction.slug}
          onSelectInteraction={onSelectInteraction}
        />
      </Stack>
    </Drawer>
  );
}

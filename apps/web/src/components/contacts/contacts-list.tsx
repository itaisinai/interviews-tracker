import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useOverlaySnapshot } from "@interviews-tracker/design-system";
import {
  ActionGroup,
  Badge,
  Button,
  DisclosurePanel,
  InlineLoadingState,
  Stack,
  SupportingText,
  TableIdentity,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import { initials } from "../../lib/format";
import { detectCompanyMismatch } from "../../lib/person-utils";
import type { Person } from "../../lib/types";
import { PersonResearchFlow } from "../person-research/person-research-flow";

import { FixCompanyMismatchModal } from "./fix-company-mismatch-modal";
import { ManualJobUpdateModal } from "./manual-job-update-modal";
import { PersonInfoModal } from "./person-info-modal";
import { ReviewJobTimelineModal } from "./review-job-timeline-modal";

type ContactsListProps = {
  opportunitySlug: string;
  companyName: string;
};

export function ContactsList({ opportunitySlug, companyName }: ContactsListProps) {
  const queryClient = useQueryClient();
  const [selectedPersonSlug, setSelectedPersonSlug] = useState<string | null>(null);
  const [researchPerson, setResearchPerson] = useState<{
    name: string;
    title?: string;
    company: string;
    linkedinUrl?: string;
    email?: string;
  } | null>(null);
  const [researchPersonSlug, setResearchPersonSlug] = useState<string | undefined>(undefined); // Explicit slug for updates
  const [fixMismatchPerson, setFixMismatchPerson] = useState<Person | null>(null);
  const [manualUpdatePerson, setManualUpdatePerson] = useState<Person | null>(null);
  const [reviewTimeline, setReviewTimeline] = useState<{
    person: Person;
    currentTimeline: any;
    updatedTimeline: any;
  } | null>(null);

  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ["opportunity-contacts", opportunitySlug],
    queryFn: () => api.getOpportunityContacts(opportunitySlug),
  });

  const deletePerson = useMutation({
    mutationFn: async (personSlug: string) => {
      await api.deletePerson(personSlug);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["opportunity-contacts", opportunitySlug],
      });
      void queryClient.invalidateQueries({ queryKey: ["people"] });
    },
  });

  const parseJob = useMutation({
    mutationFn: async ({ personSlug, jobDescriptionText }: { personSlug: string; jobDescriptionText: string }) => {
      return await api.parseCurrentJob(personSlug, jobDescriptionText);
    },
  });

  const applyJobUpdate = useMutation({
    mutationFn: async ({ personSlug, updatedTimeline }: { personSlug: string; updatedTimeline: any }) => {
      return await api.applyJobUpdate(personSlug, updatedTimeline);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["opportunity-contacts", opportunitySlug],
      });
      void queryClient.invalidateQueries({ queryKey: ["people"] });
    },
  });

  // Cast contacts to Person type
  const typedContacts = contacts as Person[];

  // Derive selectedPerson from the latest contacts data
  const selectedPerson = selectedPersonSlug ? typedContacts.find((c) => c.slug === selectedPersonSlug) || null : null;

  const retainedSelectedPerson = useOverlaySnapshot(Boolean(selectedPerson), selectedPerson);
  const retainedResearchPerson = useOverlaySnapshot(Boolean(researchPerson), researchPerson);
  const retainedFixMismatchPerson = useOverlaySnapshot(Boolean(fixMismatchPerson), fixMismatchPerson);
  const retainedManualUpdatePerson = useOverlaySnapshot(Boolean(manualUpdatePerson), manualUpdatePerson);
  const retainedReviewTimeline = useOverlaySnapshot(Boolean(reviewTimeline), reviewTimeline);

  if (isLoading) return <InlineLoadingState label="Loading contacts" />;

  return (
    <>
      <DisclosurePanel title={typedContacts.length ? `Contacts (${typedContacts.length})` : "Contacts"} icon="group">
        {typedContacts.length ? (
          <Stack spacing="compact">
            {typedContacts.map((contact) => {
              const mismatch = detectCompanyMismatch(contact, companyName);
              return (
                <WorkspacePanel
                  key={contact.slug}
                  actions={
                    <Button
                      variant="danger"
                      size="icon"
                      leadingIcon="delete"
                      aria-label={`Delete contact ${contact.name}`}
                      title="Delete contact"
                      onClick={() => {
                        if (window.confirm(`Delete ${contact.name}?`)) deletePerson.mutate(contact.slug);
                      }}
                    />
                  }
                >
                  <Stack spacing="compact">
                    <Button
                      variant="record"
                      size="content"
                      onClick={() => {
                        if (mismatch) setFixMismatchPerson(contact);
                        else setSelectedPersonSlug(contact.slug);
                      }}
                    >
                      <TableIdentity
                        as="span"
                        initials={initials(contact.name)}
                        label={<bdi>{contact.name}</bdi>}
                        detail={
                          <>
                            {contact.title ? <bdi>{contact.title}</bdi> : null}
                            {contact.title && contact.email ? " · " : null}
                            {contact.email ? <bdi>{contact.email}</bdi> : null}
                          </>
                        }
                      />
                    </Button>
                    <ActionGroup>
                      {contact.research ? <Badge tone="green">Researched</Badge> : null}
                      {mismatch ? <Badge tone="warning">Company mismatch</Badge> : null}
                    </ActionGroup>
                  </Stack>
                </WorkspacePanel>
              );
            })}
          </Stack>
        ) : (
          <SupportingText>No contacts yet</SupportingText>
        )}
      </DisclosurePanel>

      {retainedSelectedPerson && (
        <PersonInfoModal
          person={retainedSelectedPerson}
          isOpen={Boolean(selectedPerson)}
          onClose={() => setSelectedPersonSlug(null)}
          onRefreshResearch={() => {
            setResearchPerson({
              name: retainedSelectedPerson.name,
              title: retainedSelectedPerson.title || undefined,
              company: companyName,
              linkedinUrl: retainedSelectedPerson.linkedinUrl || undefined,
              email: retainedSelectedPerson.email || undefined,
            });
            setResearchPersonSlug(retainedSelectedPerson.slug);
            setSelectedPersonSlug(null);
          }}
          onMarkAsWrong={() => {
            setFixMismatchPerson(retainedSelectedPerson);
            setSelectedPersonSlug(null);
          }}
          onDelete={() => {
            if (window.confirm(`Delete ${retainedSelectedPerson.name}? This will remove all their research data.`)) {
              deletePerson.mutate(retainedSelectedPerson.slug);
              setSelectedPersonSlug(null);
            }
          }}
        />
      )}

      {retainedResearchPerson && (
        <PersonResearchFlow
          person={retainedResearchPerson}
          isOpen={Boolean(researchPerson)}
          onClose={() => {
            setResearchPerson(null);
            setResearchPersonSlug(undefined);
          }}
          onSaved={() => {
            setResearchPerson(null);
            setResearchPersonSlug(undefined);
          }}
          opportunitySlug={opportunitySlug}
          opportunityCompanyName={companyName}
          personSlug={researchPersonSlug} // Use explicit slug state
        />
      )}

      {retainedFixMismatchPerson && (
        <FixCompanyMismatchModal
          isOpen={Boolean(fixMismatchPerson)}
          onClose={() => setFixMismatchPerson(null)}
          person={retainedFixMismatchPerson}
          opportunityCompanyName={companyName}
          onAutoRefresh={() => {
            // Trigger auto-refresh by re-running person research WITH existing person slug
            console.log("[AUTO REFRESH] Setting personSlug:", retainedFixMismatchPerson.slug);
            setResearchPersonSlug(retainedFixMismatchPerson.slug); // Set slug separately for clarity
            setResearchPerson({
              name: retainedFixMismatchPerson.name,
              title: retainedFixMismatchPerson.title || undefined,
              company: companyName,
              linkedinUrl: retainedFixMismatchPerson.linkedinUrl || undefined,
              email: retainedFixMismatchPerson.email || undefined,
            });
            setFixMismatchPerson(null);
          }}
          onManualUpdate={() => {
            setManualUpdatePerson(retainedFixMismatchPerson);
            setFixMismatchPerson(null);
          }}
        />
      )}

      {retainedManualUpdatePerson && (
        <ManualJobUpdateModal
          isOpen={Boolean(manualUpdatePerson)}
          onClose={() => {
            parseJob.reset();
            setManualUpdatePerson(null);
          }}
          person={retainedManualUpdatePerson}
          opportunityCompanyName={companyName}
          onSubmit={(jobDescription) => {
            parseJob.mutate(
              { personSlug: retainedManualUpdatePerson.slug, jobDescriptionText: jobDescription },
              {
                onSuccess: (data) => {
                  setReviewTimeline({
                    person: retainedManualUpdatePerson,
                    currentTimeline: data.currentTimeline,
                    updatedTimeline: data.updatedTimeline,
                  });
                  setManualUpdatePerson(null);
                },
                onError: (error) => alert(error.message || "Failed to parse job description. Please try again."),
              }
            );
          }}
          isLoading={parseJob.isPending}
        />
      )}

      {retainedReviewTimeline && (
        <ReviewJobTimelineModal
          isOpen={Boolean(reviewTimeline)}
          onClose={() => {
            applyJobUpdate.reset();
            setReviewTimeline(null);
          }}
          personName={retainedReviewTimeline.person.name}
          currentTimeline={retainedReviewTimeline.currentTimeline}
          updatedTimeline={retainedReviewTimeline.updatedTimeline}
          onApply={() => {
            applyJobUpdate.mutate(
              {
                personSlug: retainedReviewTimeline.person.slug,
                updatedTimeline: retainedReviewTimeline.updatedTimeline,
              },
              {
                onSuccess: () => setReviewTimeline(null),
                onError: (error) => alert(error.message || "Failed to apply changes. Please try again."),
              }
            );
          }}
          isApplying={applyJobUpdate.isPending}
        />
      )}
    </>
  );
}

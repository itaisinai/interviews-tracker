import { useState } from "react";

import { useAuth0 } from "@auth0/auth0-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button, FlexItem, FormGrid, Inline, MaterialIcon, Surface, Text } from "@interviews-tracker/design-system";

import { api } from "../../lib/api";
import type { Person } from "../../lib/types";
import { PersonInfoModal } from "../contacts/person-info-modal";
import { PersonResearchFlow } from "../person-research/person-research-flow";

type ParticipantsCardProps = {
  personNames: string[]; // Can contain names or emails
  personRecords: Array<Person | undefined>;
  opportunitySlug?: string;
  opportunityCompanyName?: string;
  columns?: 1 | 2; // 1 for single column (drawer), 2 for two columns (opportunity page)
};

export function ParticipantsCard({
  personNames,
  personRecords,
  opportunitySlug,
  opportunityCompanyName,
  columns = 2,
}: ParticipantsCardProps) {
  const { user } = useAuth0();
  const queryClient = useQueryClient();
  const [researchModalOpen, setResearchModalOpen] = useState(false);
  const [personDetailModalOpen, setPersonDetailModalOpen] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [selectedPersonName, setSelectedPersonName] = useState<string>("");
  const [selectedLinkedinUrl, setSelectedLinkedinUrl] = useState<string | null>(null);

  const markAsWrong = useMutation({
    mutationFn: async (personSlug: string) => {
      if (!opportunitySlug) throw new Error("No opportunity slug");
      return api.markPersonAsWrong(personSlug, opportunitySlug, selectedPersonName, undefined);
    },
    onSuccess: () => {
      // Refresh contacts list
      if (opportunitySlug) {
        void queryClient.invalidateQueries({
          queryKey: ["opportunity-contacts", opportunitySlug],
        });
      }
      setPersonDetailModalOpen(false);
    },
    onError: (error) => {
      console.error("Failed to mark person as wrong:", error);
      alert("Failed to mark person as wrong. Please try again.");
    },
  });

  // Filter out current user from participants list
  const participantsToShow = personNames
    .map((name, index) => ({ name, person: personRecords[index], index }))
    .filter(({ name, person }) => {
      // Check if this is the current user
      const nameIsEmail = name.includes("@");
      const namesMatch = user?.name && name.toLowerCase() === user.name.toLowerCase();
      const isCurrentUser =
        user?.email &&
        ((person?.email && person.email.toLowerCase() === user.email.toLowerCase()) ||
          (nameIsEmail && name.toLowerCase() === user.email.toLowerCase()) ||
          namesMatch);
      return !isCurrentUser; // Exclude current user
    });

  if (participantsToShow.length === 0) {
    return null;
  }

  return (
    <>
      <Surface>
        <Inline after="normal" justify="between">
          <Inline>
            <MaterialIcon name="group" size={18} tone="muted" />
            <Text as="h3" size="detail" weight="strong">
              Participants
            </Text>
          </Inline>
        </Inline>

        {/* Participants List */}
        <FormGrid collapseAt={columns === 1 ? "never" : "medium"}>
          {participantsToShow.map(({ name, person, index }) => {
            // Capitalize each word in the name
            const displayName = name
              .split(" ")
              .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
              .join(" ");

            return (
              <Surface key={name} tone="muted" padding="compact" title={person?.title || undefined}>
                <Inline justify="between">
                  <Inline>
                    <MaterialIcon name="person" size={18} tone="quiet" />
                    <FlexItem>
                      <Text as="div" size="detail" weight="medium" lines={1}>
                        {displayName}
                      </Text>
                      {person?.title && (
                        <Text size="caption" tone="muted" lines={1}>
                          {person.title.replace(/\s*\(Current\)\s*$/i, "")}
                        </Text>
                      )}
                    </FlexItem>
                  </Inline>

                  <Button
                    type="button"
                    onClick={() => {
                      if (person?.research) {
                        setSelectedPerson(person);
                        setPersonDetailModalOpen(true);
                      } else {
                        setSelectedPersonName(name);
                        setSelectedLinkedinUrl(null); // Clear stale LinkedIn URL for new searches
                        setResearchModalOpen(true);
                      }
                    }}
                    variant="ghost"
                    size="icon"
                    title={person?.research ? "View details" : "Research person"}
                  >
                    <MaterialIcon name={person?.research ? "badge" : "search"} size={18} />
                  </Button>
                </Inline>
              </Surface>
            );
          })}
        </FormGrid>
      </Surface>

      {/* Research Modal */}
      <PersonResearchFlow
        person={{
          name: selectedPersonName,
          title: null,
          linkedinUrl: selectedLinkedinUrl,
        }}
        opportunitySlug={opportunitySlug}
        opportunityCompanyName={opportunityCompanyName}
        isOpen={researchModalOpen}
        onClose={() => setResearchModalOpen(false)}
        onSaved={() => setResearchModalOpen(false)}
      />

      {/* Person Info Modal */}
      {selectedPerson && (
        <PersonInfoModal
          person={selectedPerson}
          isOpen={personDetailModalOpen}
          onClose={() => {
            setPersonDetailModalOpen(false);
          }}
          onRefreshResearch={() => {
            setPersonDetailModalOpen(false);
            setSelectedPersonName(selectedPerson.name);
            setSelectedLinkedinUrl(selectedPerson.linkedinUrl || null);
            setResearchModalOpen(true);
          }}
          onMarkAsWrong={() => {
            if (
              selectedPerson &&
              window.confirm(
                `Mark ${selectedPerson.name} as the wrong person? This will help future searches exclude this candidate.`
              )
            ) {
              markAsWrong.mutate(selectedPerson.slug);
              setPersonDetailModalOpen(false);
            }
          }}
          onDelete={() => {
            if (
              selectedPerson &&
              window.confirm(`Delete ${selectedPerson.name}? This will remove all their research data.`)
            ) {
              // You would implement delete here if needed
              setPersonDetailModalOpen(false);
            }
          }}
          showActions={{
            refreshResearch: true,
            markAsWrong: !!opportunitySlug,
            delete: false, // Don't show delete in interaction drawer
          }}
        />
      )}
    </>
  );
}

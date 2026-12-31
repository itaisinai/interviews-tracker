import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { type LinkedinDraft, linkedinJobIdentity } from "@interviews-tracker/core";
import {
  Button,
  FormField,
  FormGrid,
  Input,
  Stack,
  Text,
  Textarea,
  TextLink,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { api } from "../../../lib/api";

const fields = {
  companyName: "Company",
  roleTitle: "Job title",
  roleFamily: "Role family",
  seniority: "Seniority",
  location: "Location",
  workplaceType: "Work arrangement",
  employmentType: "Employment type",
  compensation: "Compensation",
} satisfies Partial<Record<keyof LinkedinDraft, string>>;

export function useLinkedinImport() {
  const location = useLocation();
  const initial = location.state as { linkedinUrl?: string; description?: string } | null;
  const [url, setUrl] = useState(initial?.linkedinUrl ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [draft, setDraft] = useState<LinkedinDraft | null>(null);
  const [technologyText, setTechnologyText] = useState("");
  const [editingDescription, setEditingDescription] = useState(Boolean(initial?.description));
  const navigate = useNavigate();
  const cache = useQueryClient();
  const identity = linkedinJobIdentity(url);
  const preview = useMutation({
    mutationFn: (retryLink: boolean = false) =>
      api.previewLinkedinJob(url, !retryLink && editingDescription ? description : undefined),
    onSuccess: (result) => {
      if (result.kind === "draft") {
        setDraft(result.draft);
        setTechnologyText(result.draft.technologies.join(", "));
      }
    },
  });
  const startedFromSearch = useRef(false);
  const { mutate: startPreview } = preview;
  useEffect(() => {
    if (initial?.linkedinUrl && identity && !startedFromSearch.current) {
      startedFromSearch.current = true;
      startPreview(false);
    }
  }, [initial?.linkedinUrl, identity?.sourceUrl, startPreview]);

  const save = useMutation({
    mutationFn: () => {
      if (!draft) throw new Error("Review the job before saving.");
      return api.saveLinkedinJob(url, {
        ...draft,
        technologies: technologyText
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      });
    },
    onSuccess: ({ slug }) => {
      void cache.invalidateQueries({ queryKey: ["opportunities"] });
      void cache.invalidateQueries({ queryKey: ["opportunities-list"] });
      navigate(`/opportunities/${slug}`);
    },
  });
  const busy = preview.isPending || save.isPending;
  const existing = preview.data?.kind === "existing" ? preview.data.slug : null;
  return {
    hasInput: Boolean(url.trim() || description.trim() || draft),
    saving: save.isPending,
    source: (
      <form
        id="linkedin-source"
        onSubmit={(event) => {
          event.preventDefault();
          if (identity && !busy && !draft && !existing) preview.mutate(false);
        }}
      >
        <Stack>
          <FormField label="LinkedIn job link">
            <Input
              type="url"
              autoComplete="off"
              required
              value={url}
              disabled={busy}
              onChange={(event) => {
                setUrl(event.target.value);
                setTechnologyText("");
                setDraft(null);
                setDescription("");
                setEditingDescription(false);
                preview.reset();
                save.reset();
              }}
            />
          </FormField>
          {url.trim() && !identity && (
            <Text role="alert" tone="error">
              Paste a LinkedIn link to a specific job.
            </Text>
          )}
          {editingDescription && (
            <FormField label="Job description" hint="Paste the job title, company and description from the posting.">
              <Textarea
                rows={7}
                required
                minLength={20}
                maxLength={60000}
                disabled={busy}
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setDraft(null);
                  preview.reset();
                  save.reset();
                }}
              />
            </FormField>
          )}
          {preview.data?.kind === "needs-description" && (
            <Stack spacing="compact">
              <p role="status">This posting could not be read from its link.</p>
            </Stack>
          )}
          {existing && (
            <TextLink as={Link} to={`/opportunities/${existing}`}>
              <Text as="span" tone="primary" weight="strong">
                Open existing opportunity
              </Text>
            </TextLink>
          )}
          {preview.error && (
            <Text role="alert" tone="error">
              {preview.error.message}
            </Text>
          )}
        </Stack>
      </form>
    ),
    review: draft ? (
      <form
        id="linkedin-review"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) save.mutate();
        }}
      >
        <WorkspacePanel>
          <Stack>
            <Text as="h2" size="title" weight="strong">
              Review job fields
            </Text>
            {preview.data?.kind === "draft" && preview.data.evidence && (
              <Text size="detail" tone="muted">
                Classification based on “{preview.data.evidence}”
              </Text>
            )}
            <fieldset disabled={busy}>
              <Stack>
                <FormGrid collapseAt="compact">
                  {Object.entries(fields).map(([key, label]) => (
                    <FormField key={key} label={label}>
                      <Input
                        required={key === "companyName" || key === "roleTitle"}
                        value={draft[key as keyof typeof fields]}
                        onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                      />
                    </FormField>
                  ))}
                </FormGrid>
                <FormField label="Technologies (comma-separated)">
                  <Input value={technologyText} onChange={(event) => setTechnologyText(event.target.value)} />
                </FormField>
                <FormField label="Notes">
                  <Textarea
                    rows={5}
                    value={draft.notes}
                    onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                  />
                </FormField>
              </Stack>
            </fieldset>
            {save.error && (
              <Text role="alert" tone="error">
                {save.error.message}
              </Text>
            )}
          </Stack>
        </WorkspacePanel>
      </form>
    ) : (
      <WorkspacePanel>
        <Text as="h3" size="title" weight="strong">
          Review &amp; Parse
        </Text>
        <Text size="detail" tone="muted" before="tight" aria-live="polite">
          {preview.isPending
            ? "Reading the job posting…"
            : editingDescription
              ? "Paste the posting in Job description, then select Extract job fields."
              : "Extract the job fields to review them here."}
        </Text>
      </WorkspacePanel>
    ),
    action: draft ? (
      <Button
        variant="primary"
        type="submit"
        form="linkedin-review"
        loading={save.isPending}
        loadingLabel="Saving…"
        disabled={busy || !draft.companyName.trim() || !draft.roleTitle.trim()}
      >
        Save Opportunity
      </Button>
    ) : !draft && !existing ? (
      <Button
        type="submit"
        form="linkedin-source"
        variant="primary"
        loading={preview.isPending}
        loadingLabel="Reading job…"
        disabled={!identity || busy || (editingDescription && description.trim().length < 20)}
      >
        {preview.data?.kind === "needs-description" ? "Retry link" : "Extract job fields"}
      </Button>
    ) : null,
  };
}

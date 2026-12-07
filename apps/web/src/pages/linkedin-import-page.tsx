import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { type LinkedinDraft, linkedinJobIdentity } from "@interviews-tracker/core";
import { Button } from "@interviews-tracker/design-system";

import { PageIntro } from "../components/app-layout";
import { api } from "../lib/api";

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

export function LinkedinImportPage() {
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
    mutationFn: () => api.previewLinkedinJob(url, editingDescription ? description : undefined),
    onSuccess: (result) => {
      if (result.kind === "needs-description") setEditingDescription(true);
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
      startPreview();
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
  return (
    <>
      <h1 className="mb-4 text-title-lg font-bold md:hidden">Import from LinkedIn</h1>
      <PageIntro
        title="Import from LinkedIn"
        description="Review the job details before adding it to your opportunities."
      />
      <div className="max-w-3xl space-y-5">
        <form
          className="panel space-y-4 p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (identity && !busy && !draft && !existing) preview.mutate();
          }}
        >
          <label className="block font-medium">
            LinkedIn job link
            <input
              className="input mt-2 w-full"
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
          </label>
          {url.trim() && !identity && (
            <p role="alert" className="text-error">
              Paste a LinkedIn link to a specific job.
            </p>
          )}
          {editingDescription && (
            <label className="block font-medium">
              Job description
              <span className="block text-body-sm font-normal text-on-surface-variant">
                Paste the job title, company and description from the posting.
              </span>
              <textarea
                className="input mt-2 w-full"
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
            </label>
          )}
          {preview.data?.kind === "needs-description" && (
            <p role="status">The job description could not be retrieved from this link.</p>
          )}
          {existing && (
            <Link className="font-medium text-primary" to={`/opportunities/${existing}`}>
              Open existing opportunity
            </Link>
          )}
          {preview.error && (
            <p role="alert" className="text-error">
              {preview.error.message}
            </p>
          )}
          {!draft && (preview.error || preview.data?.kind === "needs-description") && (
            <Button
              variant="secondary"
              onClick={() =>
                setDraft({
                  companyName: "",
                  roleTitle: "",
                  roleFamily: "",
                  seniority: "",
                  location: "",
                  workplaceType: "",
                  employmentType: "",
                  technologies: [],
                  compensation: "",
                  notes: description,
                })
              }
            >
              Enter fields manually
            </Button>
          )}
          {!draft && !existing && (
            <Button
              type="submit"
              className="btn btn-primary"
              loading={preview.isPending}
              loadingLabel="Reading job…"
              disabled={!identity || busy || (editingDescription && description.trim().length < 20)}
            >
              Extract job fields
            </Button>
          )}
        </form>
        {draft && (
          <form
            className="panel space-y-5 p-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy) save.mutate();
            }}
          >
            <h2 className="font-title-lg text-title-lg font-bold">Review job fields</h2>
            {preview.data?.kind === "draft" && preview.data.evidence && (
              <p className="text-body-sm text-on-surface-variant">Classification based on “{preview.data.evidence}”</p>
            )}
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              {Object.entries(fields).map(([key, label]) => (
                <label key={key} className="block">
                  {label}
                  <input
                    className="input mt-1 w-full"
                    required={key === "companyName" || key === "roleTitle"}
                    value={draft[key as keyof typeof fields]}
                    onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                  />
                </label>
              ))}
              <label className="block sm:col-span-2">
                Technologies (comma-separated)
                <input
                  className="input mt-1 w-full"
                  value={technologyText}
                  onChange={(event) => setTechnologyText(event.target.value)}
                />
              </label>
              <label className="block sm:col-span-2">
                Notes
                <textarea
                  className="input mt-1 w-full"
                  rows={5}
                  value={draft.notes}
                  onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                />
              </label>
            </fieldset>
            {save.error && (
              <p role="alert" className="text-error">
                {save.error.message}
              </p>
            )}
            <Button
              className="btn btn-primary"
              type="submit"
              loading={save.isPending}
              loadingLabel="Saving…"
              disabled={busy || !draft.companyName.trim() || !draft.roleTitle.trim()}
            >
              Create opportunity
            </Button>
          </form>
        )}
        <Link className="text-body-sm text-primary" to="/opportunities/new">
          Back to new opportunity
        </Link>
      </div>
    </>
  );
}

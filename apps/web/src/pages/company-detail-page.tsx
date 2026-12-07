import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageErrorState, PageLoadingState, TextLink } from "@interviews-tracker/design-system";

import { useBreadcrumbs } from "../components/app-layout";
import { CompanyDetailView } from "../components/company-detail";
import { api } from "../lib/api";

export function CompanyDetailPage() {
  const { companySlugOrId = "" } = useParams();
  const decodedSlugOrId = decodeURIComponent(companySlugOrId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setBreadcrumbs } = useBreadcrumbs();

  const { data, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["company", decodedSlugOrId],
    queryFn: () => api.company(decodedSlugOrId),
    enabled: Boolean(decodedSlugOrId),
  });

  const deleteCompany = useMutation({
    mutationFn: () => api.deleteCompany(decodedSlugOrId),
    onSuccess: () => navigate("/companies"),
  });

  const updateCompanyName = useMutation({
    mutationFn: (name: string) => api.updateCompany(decodedSlugOrId, { name }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["company", decodedSlugOrId], updated);
      void queryClient.invalidateQueries({ queryKey: ["companies-list"] });
      void queryClient.invalidateQueries({ queryKey: ["opportunities-list"] });
      if (updated.slug && updated.slug !== decodedSlugOrId) {
        navigate(`/companies/${encodeURIComponent(updated.slug)}`, { replace: true });
      }
    },
  });

  const deleteInteraction = useMutation({
    mutationFn: (interactionSlug: string) => api.deleteInteraction(interactionSlug),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["company", decodedSlugOrId] });
      void queryClient.invalidateQueries({ queryKey: ["companies-list"] });
      void queryClient.invalidateQueries({ queryKey: ["opportunities-list"] });
      void queryClient.invalidateQueries({ queryKey: ["interactions"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  useEffect(() => {
    if (data) {
      setBreadcrumbs([
        {
          label: "Companies",
          element: (
            <TextLink as={Link} to="/companies">
              Companies
            </TextLink>
          ),
        },
        { label: data.name },
      ]);
    }
    return () => setBreadcrumbs([]);
  }, [data, setBreadcrumbs]);

  if (isError) {
    return (
      <PageErrorState
        title="Company"
        description={error instanceof Error ? error.message : "Unable to load company details."}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data) {
    return <PageLoadingState title="Company" description="Loading company details, opportunities, and interactions." />;
  }

  return (
    <CompanyDetailView
      company={data}
      isRefreshing={isFetching}
      isSavingName={updateCompanyName.isPending}
      saveNameError={updateCompanyName.error?.message}
      onSaveName={(name) => updateCompanyName.mutate(name)}
      isDeletingCompany={deleteCompany.isPending}
      deleteError={deleteCompany.error?.message}
      onDeleteCompany={() => deleteCompany.mutate()}
      onDeleteInteraction={(interactionSlug) => deleteInteraction.mutate(interactionSlug)}
      isDeletingInteraction={(interactionSlug) =>
        deleteInteraction.isPending && deleteInteraction.variables === interactionSlug
      }
      onResearchSaved={(_research, newSlug) => {
        if (newSlug && newSlug !== decodedSlugOrId) {
          // Slug changed, navigate to new URL
          navigate(`/companies/${encodeURIComponent(newSlug)}`, { replace: true });
        } else {
          // Slug unchanged, just refresh data
          void queryClient.invalidateQueries({ queryKey: ["company", decodedSlugOrId] });
          void queryClient.invalidateQueries({ queryKey: ["companies-list"] });
        }
      }}
    />
  );
}

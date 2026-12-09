import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";

import {
  ActionGroup,
  Button,
  DataTable,
  DetailList,
  IconButton,
  InlineLoadingState,
  Modal,
  PageErrorState,
  PageIntro,
  SearchField,
  Stack,
  StatusPanel,
  SupportingText,
  TableIdentity,
  TextLink,
} from "@interviews-tracker/design-system";

import { CompanyLogoAttribution } from "../components/company-logo/company-logo-attribution";
import { companyLogoSources } from "../components/company-logo/company-logo-src";
import { api } from "../lib/api";
import { formatDateTime, initials } from "../lib/format";

type Company = Awaited<ReturnType<typeof api.companiesList>>[number];

export function CompaniesPage() {
  const searchInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [company, setCompany] = useState<Company | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const queryClient = useQueryClient();
  const companies = useQuery({ queryKey: ["companies-list"], queryFn: api.companiesList, staleTime: 5 * 60 * 1000 });
  const removeCompany = useMutation({
    mutationFn: api.deleteCompany,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["companies-list"] });
      void queryClient.invalidateQueries({ queryKey: ["opportunities-list"] });
    },
  });

  function close() {
    setCompany(null);
    setConfirmDelete(false);
    removeCompany.reset();
  }

  const rows = (companies.data ?? []).filter((item) =>
    item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  );
  const columns = useMemo<ColumnDef<Company>[]>(
    () => [
      {
        id: "identity",
        header: "Company",
        cell: ({ row: { original: item } }) => (
          <TableIdentity
            initials={initials(item.name)}
            avatarSrc={companyLogoSources(item.name, item.websiteUrl, item.domains)}
            label={
              <TextLink as={Link} to={`/companies/${item.slug}`}>
                <bdi>{item.name}</bdi>
              </TextLink>
            }
            detail={<bdi>{item.domains.join(", ")}</bdi>}
          />
        ),
      },
      { id: "roles", header: "Roles", cell: ({ row }) => row.original.rolesCount },
      { id: "interactions", header: "Interactions", cell: ({ row }) => row.original.interactionsCount },
      {
        id: "next",
        header: "Next interaction",
        cell: ({ row }) => {
          const next = row.original.nextInteraction;
          return next ? (
            <>
              <div>{next.type}</div>
              <SupportingText>
                <bdi>{formatDateTime(next.date)}</bdi>
              </SupportingText>
            </>
          ) : (
            <SupportingText>Unscheduled</SupportingText>
          );
        },
      },
      {
        id: "actions",
        header: "Details",
        cell: ({ row }) => (
          <IconButton
            icon="more_horiz"
            label={`Details for ${row.original.name}`}
            variant="ghost"
            onClick={() => setCompany(row.original)}
          />
        ),
      },
    ],
    []
  );

  return (
    <>
      <PageIntro title="Companies" description="Companies across your opportunities and interactions." />
      <Stack>
        <SearchField
          ref={searchInput}
          aria-label="Search companies"
          placeholder="Search company"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {companies.isFetching ? (
          <InlineLoadingState label={companies.isLoading ? "Loading companies" : "Refreshing companies"} />
        ) : null}
        {companies.isError ? (
          <PageErrorState
            title="Companies unavailable"
            description={companies.error.message}
            onRetry={() => void companies.refetch()}
          />
        ) : null}
        {rows.length ? (
          <>
            <DataTable
              variant="records"
              data={rows}
              getRowId={(row) => row.slug}
              columns={columns}
              enableColumnResizing={false}
              mobileLabels={{ roles: "Roles", interactions: "Interactions", next: "Next interaction" }}
            />
            {rows.some((row) => companyLogoSources(row.name, row.websiteUrl, row.domains).length > 0) ? (
              <CompanyLogoAttribution />
            ) : null}
          </>
        ) : !companies.isLoading && !companies.isError ? (
          <StatusPanel
            title="No companies found"
            action={
              search ? (
                <Button variant="secondary" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        ) : null}
      </Stack>
      <Modal
        isOpen={company !== null}
        title={confirmDelete ? "Delete company?" : "Company details"}
        size="sm"
        onClose={close}
        fallbackFocus={() => searchInput.current}
        footer={
          company ? (
            <ActionGroup>
              <Button variant="secondary" onClick={confirmDelete ? () => setConfirmDelete(false) : close}>
                {confirmDelete ? "Cancel" : "Close"}
              </Button>
              <Button
                variant="danger"
                loading={removeCompany.isPending}
                onClick={() => {
                  if (confirmDelete) removeCompany.mutate(company.name, { onSuccess: close });
                  else setConfirmDelete(true);
                }}
              >
                {removeCompany.isError ? "Retry deletion" : "Delete company"}
              </Button>
            </ActionGroup>
          ) : undefined
        }
      >
        {company ? (
          <Stack>
            <TableIdentity
              initials={initials(company.name)}
              label={<bdi>{company.name}</bdi>}
              detail={company.domains.join(", ")}
            />
            {confirmDelete ? (
              <p>
                {removeCompany.isError
                  ? removeCompany.error.message
                  : "This removes the company and its opportunities and interactions."}
              </p>
            ) : (
              <DetailList
                items={[
                  { label: "Stage", value: company.stage },
                  { label: "Size", value: company.employees },
                ]}
              />
            )}
          </Stack>
        ) : null}
      </Modal>
    </>
  );
}

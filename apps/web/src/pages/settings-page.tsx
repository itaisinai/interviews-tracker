import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  ActionGroup,
  Badge,
  Button,
  FieldAction,
  Inline,
  InlineLoadingState,
  Input,
  MaterialIcon,
  PageErrorState,
  PageLoadingState,
  PanelGrid,
  Stack,
  StatusPanel,
  Surface,
  Text,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { PageIntro } from "../components/app-layout";
import { api } from "../lib/api";
import { formatTimestamp } from "../lib/format";
import type { GmailStatus, Option } from "../lib/types";

const lists = [
  ["Domains", "domain", "domains", "category"],
  ["Company sizes", "company-size", "companySizes", "groups"],
  ["Company stages", "company-stage", "companyStages", "rocket_launch"],
  ["Work models", "work-model", "workModels", "home_work"],
  ["Interaction types", "interaction-type", "interactionTypes", "forum"],
  ["Interview stages", "interview-stage", "interviewStages", "timeline"],
] as const;

export function SettingsPage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["options"],
    queryFn: api.options,
  });
  const gmailStatusQuery = useQuery({ queryKey: ["gmail-status"], queryFn: api.gmailStatus });
  const gmailConnected = gmailStatusQuery.data?.connected ?? false;

  if (isLoading) {
    return <PageLoadingState title="Settings" description="Loading domains, sizes, stages, and work models." />;
  }

  if (isError) {
    return (
      <PageErrorState
        title="Settings"
        description={error instanceof Error ? error.message : "Unable to load settings."}
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <>
      <PageIntro
        title="Settings"
        description="Manage data options used by forms, filters, and parsed AI output."
        actions={isFetching ? <InlineLoadingState label="Refreshing" /> : undefined}
      />
      <Stack>
        <GmailIntegrationCard
          status={gmailStatusQuery.data}
          isLoading={gmailStatusQuery.isLoading}
          isFetching={gmailStatusQuery.isFetching}
        />
        {gmailConnected && <IgnoredEmailsCard />}
        <PanelGrid>
          {lists.map(([title, kind, key, icon]) => (
            <OptionList
              key={kind}
              title={title}
              kind={kind}
              icon={icon}
              items={(data?.[key] ?? []) as Option[]}
              canDelete={data?.canDeleteOptions === true}
            />
          ))}
        </PanelGrid>
      </Stack>
    </>
  );
}

function OptionList({
  title,
  kind,
  icon,
  items,
  canDelete,
}: {
  title: string;
  kind: string;
  icon: string;
  items: Option[];
  canDelete: boolean;
}) {
  const [label, setLabel] = useState("");
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => (kind === "domain" ? api.addDomain(label) : api.addOption(kind, label)),
    onSuccess: () => {
      setLabel("");
      void queryClient.invalidateQueries({ queryKey: ["options"] });
    },
  });
  const deleteOption = useMutation({
    mutationFn: (id: string) => api.deleteOption(kind, id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["options"] }),
  });
  return (
    <WorkspacePanel title={title} actions={<MaterialIcon name={icon} />}>
      <Stack>
        <FieldAction
          field={
            <Input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              aria-label={`New ${title.toLowerCase()} option`}
              placeholder="Add option"
            />
          }
          action={
            <Button
              loading={mutation.isPending}
              loadingLabel="Adding…"
              disabled={!label.trim()}
              onClick={() => mutation.mutate()}
              leadingIcon="add"
            >
              Add
            </Button>
          }
        />
        <ActionGroup>
          {items.map((item) => (
            <Badge key={item.id}>
              <Inline as="span">
                {" "}
                {item.label}
                {canDelete ? (
                  <Button
                    variant="danger"
                    size="sm"
                    aria-label={`Delete option ${item.label}`}
                    leadingIcon="close"
                    loading={deleteOption.isPending && deleteOption.variables === item.id}
                    onClick={() => {
                      if (window.confirm(`Delete option "${item.label}"? Existing records will be detached from it.`))
                        deleteOption.mutate(item.id);
                    }}
                  />
                ) : null}
              </Inline>
            </Badge>
          ))}
        </ActionGroup>
      </Stack>
    </WorkspacePanel>
  );
}

function formatGmailStatusTime(value?: string | null) {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleString([], { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" });
}

function GmailIntegrationCard({
  status,
  isLoading,
  isFetching,
}: {
  status?: GmailStatus;
  isLoading: boolean;
  isFetching: boolean;
}) {
  const queryClient = useQueryClient();
  const connect = useMutation({
    mutationFn: () => api.gmailConnect({ returnTo: "/settings" }),
    onSuccess: (response) => window.location.assign(response.authUrl),
  });
  const disconnect = useMutation({
    mutationFn: api.gmailDisconnect,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["gmail-status"] }),
  });
  const connected = status?.connected ?? false;
  const needsReconnect = status?.needsReconnect ?? false;
  const configured = status?.configured ?? false;

  return (
    <WorkspacePanel>
      <Inline wrap alignment="start" justify="between" spacing="roomy">
        <Inline alignment="start" spacing="normal">
          <Badge tone={needsReconnect ? "red" : connected ? "active" : "neutral"}>
            <MaterialIcon name="mail" />
          </Badge>
          <div>
            <Text size="label" tone="muted">
              Integrations · Gmail
            </Text>
            <Text as="h3" size="title" weight="strong">
              {needsReconnect ? "🔴 Connection expired" : connected ? "🟢 Connected" : "Gmail not connected"}
            </Text>
            {connected ? (
              <Text tone="muted" before="tight">
                Last sync: {formatGmailStatusTime(status?.updatedAt)}
              </Text>
            ) : needsReconnect ? (
              <Text tone="muted" before="tight">
                Google authorization has expired.
              </Text>
            ) : (
              <Text tone="muted" before="tight">
                Connect Gmail to import recruiter and interview emails.
              </Text>
            )}
            {status?.googleEmail ? (
              <Text size="detail" tone="muted" before="tight">
                Google account: {status.googleEmail}
              </Text>
            ) : null}
            {status?.lastError ? (
              <Text tone="error" before="compact">
                {status.lastError}
              </Text>
            ) : null}
            {!configured && !isLoading ? (
              <Text tone="error" before="compact">
                Gmail OAuth is not configured on this environment.
              </Text>
            ) : null}
          </div>
        </Inline>
        <Inline wrap spacing="normal">
          {isLoading || isFetching ? <InlineLoadingState label="Refreshing" /> : null}
          {configured ? (
            <>
              <Button
                variant="primary"
                loading={connect.isPending}
                loadingLabel="Opening..."
                leadingIcon="link"
                onClick={() => connect.mutate()}
              >
                {needsReconnect ? "Reconnect Gmail" : connected ? "Reconnect" : "Connect Gmail"}
              </Button>
              {connected ? (
                <Button
                  variant="secondary"
                  loading={disconnect.isPending}
                  loadingLabel="Disconnecting..."
                  leadingIcon="link_off"
                  onClick={() => {
                    if (window.confirm("Disconnect Gmail? You can reconnect later from Settings.")) disconnect.mutate();
                  }}
                >
                  Disconnect
                </Button>
              ) : null}
            </>
          ) : null}
        </Inline>
      </Inline>
    </WorkspacePanel>
  );
}

function IgnoredEmailsCard() {
  const queryClient = useQueryClient();
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["gmail-ignored-messages"],
    queryFn: api.gmailListIgnoredMessages,
  });

  const unignoreMutation = useMutation({
    mutationFn: (messageId: string) => api.gmailUnignoreGlobal(messageId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["gmail-ignored-messages"] }),
  });

  const ignoredEmails = data?.ignoredMessages ?? [];

  return (
    <WorkspacePanel>
      <Stack spacing="comfortable">
        <Inline wrap justify="between" spacing="normal">
          <Inline spacing="normal">
            <Badge>
              <MaterialIcon name="block" />
            </Badge>
            <div>
              <Text as="h3" size="title" weight="strong">
                Ignored Emails
              </Text>
              <Text tone="muted" before="tight">
                Permanently ignored emails won't appear in any Gmail import flow
              </Text>
            </div>
          </Inline>
          {isFetching && <InlineLoadingState label="Refreshing" />}
        </Inline>

        {isLoading ? (
          <InlineLoadingState label="Loading ignored emails" />
        ) : ignoredEmails.length === 0 ? (
          <StatusPanel
            title="No ignored emails"
            description="You can ignore emails from any opportunity's Gmail import flow."
          />
        ) : (
          <Stack spacing="compact">
            {ignoredEmails.map((email) => (
              <Surface key={email.id} tone="muted">
                <Inline wrap justify="between" spacing="roomy">
                  <div>
                    <Text weight="strong" tone="muted" lines={1}>
                      <s>{email.subject}</s>
                    </Text>
                    <Text size="detail" tone="muted" before="tight">
                      {formatTimestamp(email.date)}
                      {email.opportunityId && " · Added from opportunity"}
                    </Text>
                  </div>
                  <Button
                    variant="secondary"
                    loading={unignoreMutation.isPending && unignoreMutation.variables === email.id}
                    loadingLabel="Unignoring..."
                    leadingIcon="undo"
                    onClick={() => {
                      if (window.confirm(`Unignore "${email.subject}"? It will appear in future Gmail searches.`)) {
                        unignoreMutation.mutate(email.id);
                      }
                    }}
                  >
                    Unignore
                  </Button>
                </Inline>
              </Surface>
            ))}
          </Stack>
        )}
      </Stack>
    </WorkspacePanel>
  );
}

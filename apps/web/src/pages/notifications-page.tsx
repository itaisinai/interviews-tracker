import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  ActionGroup,
  Button,
  PageIntro,
  RecordList,
  Stack,
  StatusPanel,
  SupportingText,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import { useNotifications } from "../components/notifications/notifications-context";
import { NotificationRow } from "../components/notifications/notifications-ui";
import type { AppNotification } from "../lib/notifications";
import { notificationTarget } from "../lib/notifications";

const filters = ["All", "Unread", "Interactions", "Opportunities", "System"] as const;

type NotificationFilter = (typeof filters)[number];

export function filterNotifications(notifications: readonly AppNotification[], filter: NotificationFilter) {
  switch (filter) {
    case "Unread":
      return notifications.filter((notification) => notification.status === "unread");
    case "Interactions":
      return notifications.filter((notification) => notification.type === "unlinked_interactions");
    case "Opportunities":
    case "System":
      return [];
    default:
      return [...notifications];
  }
}

export function NotificationsPage() {
  const { active, markAllAsRead, markAsRead, refetchNotifications } = useNotifications();
  const [selectedFilter, setSelectedFilter] = useState<NotificationFilter>("All");
  const navigate = useNavigate();
  const visibleNotifications = useMemo(() => filterNotifications(active, selectedFilter), [active, selectedFilter]);
  useEffect(() => refetchNotifications(), [refetchNotifications]);

  return (
    <>
      <PageIntro
        title="Notifications"
        description="Stay on top of what needs your attention."
        actions={
          <Button leadingIcon="check_circle" variant="secondary" onClick={markAllAsRead}>
            Mark all as read
          </Button>
        }
      />
      <Stack>
        <ActionGroup>
          {filters.map((filter) => (
            <Button
              key={filter}
              variant="chip"
              aria-pressed={filter === selectedFilter}
              onClick={() => setSelectedFilter(filter)}
            >
              {filter}
            </Button>
          ))}
        </ActionGroup>
        {visibleNotifications.length ? (
          <WorkspacePanel>
            <RecordList>
              {visibleNotifications.map((notification) => (
                <NotificationRow
                  key={notification.key}
                  notification={notification}
                  onClick={() => {
                    markAsRead(notification.key);
                    navigate(notificationTarget(notification));
                  }}
                />
              ))}
            </RecordList>
          </WorkspacePanel>
        ) : (
          <StatusPanel title="No more notifications" />
        )}
        {visibleNotifications.length > 0 ? <SupportingText>No more notifications</SupportingText> : null}
      </Stack>
    </>
  );
}

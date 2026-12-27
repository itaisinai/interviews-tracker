import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import { useQuery } from "@tanstack/react-query";

import { api } from "../../lib/api";
import { useCurrentUser } from "../../lib/current-user";
import {
  activeNotifications,
  type AppNotification,
  buildUnlinkedInteractionNotifications,
  fromPersistentNotification,
  syncNotifications,
} from "../../lib/notifications";
import { NOTIFICATIONS_STORAGE_KEY, readUserData, writeUserData } from "../../lib/user-storage";

import { NotificationsContext, type NotificationsContextValue } from "./notifications-context";

function readStoredNotifications(user: string) {
  const stored = readUserData(NOTIFICATIONS_STORAGE_KEY, user);
  return Array.isArray(stored) ? (stored as AppNotification[]) : [];
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const [notifications, setNotifications] = useState<AppNotification[]>(() => readStoredNotifications(user));
  const writeStoredNotifications = useCallback(
    (next: AppNotification[]) => writeUserData(NOTIFICATIONS_STORAGE_KEY, user, next),
    [user]
  );
  const interactionsQuery = useQuery({
    queryKey: ["interactions", "notifications"],
    queryFn: api.interactions,
    staleTime: 30_000,
  });
  const unreadQuery = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: api.notificationUnreadCount,
    refetchInterval: 25_000,
    refetchOnWindowFocus: true,
  });
  const persistentQuery = useQuery({
    queryKey: ["notifications", "list"],
    queryFn: api.notifications,
    enabled: false,
    staleTime: 20_000,
  });

  useEffect(() => {
    if (!interactionsQuery.data) return;
    setNotifications((current) => {
      const next = syncNotifications(current, buildUnlinkedInteractionNotifications(interactionsQuery.data));
      writeStoredNotifications(next);
      return next;
    });
  }, [interactionsQuery.data, writeStoredNotifications]);

  useEffect(() => {
    if (!persistentQuery.data) return;
    setNotifications((current) => {
      const local = current.filter((item) => !item.key.startsWith("persistent:"));
      const next = syncNotifications(local, [
        ...buildUnlinkedInteractionNotifications(interactionsQuery.data ?? []),
        ...persistentQuery.data.map(fromPersistentNotification),
      ]);
      writeStoredNotifications(next);
      return next;
    });
  }, [interactionsQuery.data, persistentQuery.data, writeStoredNotifications]);

  useEffect(() => {
    const loadedPersistentUnread = notifications.filter(
      (notification) => notification.key.startsWith("persistent:") && notification.status === "unread"
    ).length;
    if (unreadQuery.data && unreadQuery.data.count > loadedPersistentUnread) {
      void persistentQuery.refetch();
    }
  }, [notifications, persistentQuery, unreadQuery.data]);

  useEffect(() => {
    const refetchLoadedList = () => {
      if (persistentQuery.dataUpdatedAt > 0) void persistentQuery.refetch();
    };
    window.addEventListener("focus", refetchLoadedList);
    return () => window.removeEventListener("focus", refetchLoadedList);
  }, [persistentQuery]);

  const value = useMemo<NotificationsContextValue>(() => {
    const active = activeNotifications(notifications);
    return {
      notifications,
      active,
      unreadCount:
        notifications.filter(
          (notification) => !notification.key.startsWith("persistent:") && notification.status === "unread"
        ).length +
        Math.max(
          notifications.filter(
            (notification) => notification.key.startsWith("persistent:") && notification.status === "unread"
          ).length,
          unreadQuery.data?.count ?? 0
        ),
      refetchNotifications: () => {
        void Promise.all([persistentQuery.refetch(), unreadQuery.refetch()]);
      },
      markAllAsRead: () => {
        void api.markAllNotificationsRead().then(() => unreadQuery.refetch());
        setNotifications((current) => {
          const next = current.map((item) =>
            item.status === "unread" ? { ...item, status: "read" as const, updatedAt: new Date().toISOString() } : item
          );
          writeStoredNotifications(next);
          return next;
        });
      },
      markAsRead: (key) => {
        if (key.startsWith("persistent:")) {
          void api.markNotificationRead(key.slice("persistent:".length)).then(() => unreadQuery.refetch());
        }
        setNotifications((current) => {
          const next = current.map((item) =>
            item.key === key && item.status === "unread"
              ? { ...item, status: "read" as const, updatedAt: new Date().toISOString() }
              : item
          );
          writeStoredNotifications(next);
          return next;
        });
      },
    };
  }, [notifications, persistentQuery, unreadQuery, writeStoredNotifications]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

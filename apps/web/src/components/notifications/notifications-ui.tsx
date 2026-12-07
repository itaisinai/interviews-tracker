import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  AnchoredControl,
  AnchoredPanel,
  Button,
  CountBadge,
  MaterialIcon,
  RecordIcon,
  RecordList,
  RecordMeta,
  RecordText,
  StatusDot,
  SupportingText,
  TextLink,
  WorkspacePanel,
} from "@interviews-tracker/design-system";

import type { AppNotification } from "../../lib/notifications";
import { notificationTarget } from "../../lib/notifications";

import { useNotifications } from "./notifications-context";

export function formatRelativeTime(value: string, now = new Date()) {
  const diff = Math.max(0, now.getTime() - Date.parse(value));
  const minutes = Math.max(1, Math.floor(diff / 60_000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function NotificationWarningIcon() {
  return (
    <RecordIcon tone="warning">
      <MaterialIcon name="priority_high" size={18} />
    </RecordIcon>
  );
}

export function NotificationsDropdown({ open = true, onClose }: { open?: boolean; onClose: () => void }) {
  const { active, markAsRead } = useNotifications();
  const navigate = useNavigate();
  const latest = active.slice(0, 4);
  const goAll = () => {
    onClose();
    navigate("/notifications");
  };
  return (
    <AnchoredPanel open={open} label="Notifications dropdown" placement="header" onEscape={onClose}>
      <WorkspacePanel
        title="Notifications"
        actions={
          <Button variant="text" onClick={goAll}>
            View all
          </Button>
        }
      >
        <RecordList>
          {latest.length ? (
            latest.map((item) => (
              <Button
                type="button"
                key={item.key}
                variant="list-row"
                size="content"
                onClick={() => {
                  markAsRead(item.key);
                  onClose();
                  navigate(notificationTarget(item));
                }}
              >
                <NotificationWarningIcon />
                <RecordText title={item.title} description={item.message} />
                <RecordMeta>{formatRelativeTime(item.updatedAt)}</RecordMeta>
              </Button>
            ))
          ) : (
            <SupportingText>No more notifications</SupportingText>
          )}
        </RecordList>
        <Button variant="list-row" onClick={goAll}>
          Go to notifications page
        </Button>
      </WorkspacePanel>
    </AnchoredPanel>
  );
}

export function NotificationRow({ notification, onClick }: { notification: AppNotification; onClick: () => void }) {
  return (
    <Button type="button" variant="list-row" size="content" onClick={onClick}>
      <NotificationWarningIcon />
      <RecordText title={notification.title} description={notification.message} />
      <RecordMeta hideOnCompact>{formatRelativeTime(notification.updatedAt)}</RecordMeta>
      <StatusDot active={notification.status === "unread"} label="Unread" />
      <MaterialIcon name="chevron_right" tone="muted" />
    </Button>
  );
}

export function NotificationsBell() {
  const { refetchNotifications, unreadCount } = useNotifications();
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <AnchoredControl ref={wrapper}>
      <Button
        ref={trigger}
        type="button"
        aria-label="Open notifications"
        aria-expanded={open}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) close();
        }}
        variant="ghost"
        size="icon"
        onClick={() =>
          setOpen((value) => {
            if (!value) refetchNotifications();
            return !value;
          })
        }
      >
        <MaterialIcon name="notifications" />
        {unreadCount > 0 ? <CountBadge count={unreadCount} label={`${unreadCount} unread notifications`} /> : null}
      </Button>
      <NotificationsDropdown open={open} onClose={close} />
    </AnchoredControl>
  );
}

export function NotificationPageLink() {
  return (
    <TextLink as={Link} to="/notifications">
      Notifications
    </TextLink>
  );
}

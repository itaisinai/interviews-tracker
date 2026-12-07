import type { ReactNode } from "react";

import {
  Badge,
  Calendar,
  type CalendarEvent,
  type CalendarProps,
  Inline,
  Surface,
  Text,
} from "@interviews-tracker/design-system";

import { useCalendarNavigation } from "./use-calendar-navigation";

export type AppCalendarProps<Event extends CalendarEvent = CalendarEvent> = Omit<
  CalendarProps<Event>,
  "month" | "onPreviousMonth" | "onNextMonth" | "onToday"
> & {
  initialMonth?: Date;
  onEventClick?: (event: Event) => void;
};

type AppCalendarEvent = CalendarEvent & {
  isFuture?: boolean;
};

export function AppCalendar<Event extends CalendarEvent = CalendarEvent>({
  initialMonth,
  renderEvent,
  onEventClick,
  ...calendarProps
}: AppCalendarProps<Event>) {
  const navigation = useCalendarNavigation(initialMonth);

  return (
    <Calendar
      {...calendarProps}
      renderEvent={renderEvent ?? ((event) => renderAppCalendarEvent(event as AppCalendarEvent))}
      onEventClick={onEventClick}
      month={navigation.month}
      onPreviousMonth={navigation.onPreviousMonth}
      onNextMonth={navigation.onNextMonth}
      onToday={navigation.onToday}
    />
  );
}

function renderAppCalendarEvent(event: AppCalendarEvent): ReactNode {
  return (
    <Surface tone={event.isFuture ? "selected" : "muted"} padding="compact">
      <Inline wrap after="tight">
        <Badge tone={event.isFuture ? "active" : "neutral"}>{event.isFuture ? "Upcoming" : "Meeting"}</Badge>
        {event.time ? (
          <Text as="span" size="caption" tone="muted">
            {event.time}
          </Text>
        ) : null}
      </Inline>
      <Text size="detail" tone={event.isFuture ? "primary" : "muted"}>
        {event.title}
      </Text>
    </Surface>
  );
}

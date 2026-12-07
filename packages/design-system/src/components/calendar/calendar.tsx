import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ReactNode } from "react";

import { Button } from "../button/index.js";
import { MaterialIcon } from "../material-icon/index.js";
import { useOverlaySnapshot, usePopoverMotion } from "../overlay/overlay-motion.js";
import { ActionGroup } from "../workspace/workspace-layout.js";

import { type CalendarDay, type CalendarEvent, type CalendarEventTone, createMonthCalendar } from "./calendar-utils.js";

export type CalendarProps<Event extends CalendarEvent = CalendarEvent> = {
  events: readonly Event[];
  month: Date;
  eyebrow?: string;
  title?: string;
  emptyLabel?: string;
  singleEventLabel?: string;
  multipleEventsLabel?: string;
  eventCountLabel?: (count: number) => string;
  renderEvent?: (event: Event) => ReactNode;
  onEventClick?: (event: Event) => void;
  onPreviousMonth?: () => void;
  onNextMonth?: () => void;
  onToday?: () => void;
  className?: string;
};

const dayFormatter = new Intl.DateTimeFormat(undefined, { day: "numeric" });
const tooltipDateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "short",
  day: "numeric",
});
const accessibleDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "long",
  day: "numeric",
});
const weekdayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const dotClassNames: Record<CalendarEventTone, string> = {
  empty: "bg-outline-variant",
  single: "bg-primary shadow-[0_0_0_3px_rgba(0,121,83,0.14)]",
  multiple: "bg-warning shadow-[0_0_0_3px_rgba(251,191,36,0.18)]",
};

export function Calendar<Event extends CalendarEvent = CalendarEvent>({
  events,
  month,
  eyebrow = "Calendar",
  title,
  emptyLabel = "Empty",
  singleEventLabel = "1 meeting",
  multipleEventsLabel = "Multiple",
  eventCountLabel = (count) => `${count} ${count === 1 ? "meeting" : "meetings"}`,
  renderEvent,
  onEventClick,
  onPreviousMonth,
  onNextMonth,
  onToday,
  className = "",
}: CalendarProps<Event>) {
  const calendar = createMonthCalendar({ events, month });
  const [focusedDay, setFocusedDay] = useState<string | null>(null);
  const agendaId = useId();
  const [preview, setPreview] = useState<{ key: string; center: number; edge: number; above: boolean } | null>(null);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewDay = calendar.days.find((day) => day.key === preview?.key);
  const showingPreview = Boolean(preview && previewDay);
  const previewMotion = usePopoverMotion(showingPreview);
  const previewContent = useOverlaySnapshot(showingPreview, { position: preview, day: previewDay });
  const selectedDay =
    calendar.days.find((day) => day.key === focusedDay) ??
    calendar.days.find((day) => day.isToday && day.isCurrentMonth) ??
    calendar.days.find((day) => day.isCurrentMonth);

  function cancelDismissal() {
    if (dismissTimer.current !== null) clearTimeout(dismissTimer.current);
    dismissTimer.current = null;
  }

  function scheduleDismissal() {
    cancelDismissal();
    // Give the pointer time to cross the gap to the interactive preview.
    dismissTimer.current = setTimeout(() => setPreview(null), 150);
  }

  function showPreview(key: string, target: HTMLButtonElement) {
    const tile = target.getBoundingClientRect();
    const roomBelow = window.innerHeight - tile.bottom;
    const above = tile.top >= 160 || tile.top > roomBelow;
    cancelDismissal();
    setPreview({ key, center: tile.left + tile.width / 2, edge: above ? tile.top : tile.bottom, above });
  }

  useEffect(() => {
    if (!preview) return;
    const dismiss = () => setPreview(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss);
      if (dismissTimer.current !== null) clearTimeout(dismissTimer.current);
    };
  }, [preview]);

  return (
    <section
      className={[
        "min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-3 sm:p-5",
        className,
      ].join(" ")}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-label-md text-label-md uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
          <h3 className="mt-1 font-title-md text-title-md font-bold text-on-background">
            {title ?? calendar.monthLabel}
          </h3>
        </div>
        <ActionGroup>
          {onPreviousMonth ? (
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={onPreviousMonth}
              aria-label="Previous month"
              title="Previous month"
            >
              <MaterialIcon name="chevron_left" />
            </Button>
          ) : null}
          {onToday ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setFocusedDay(null);
                onToday();
              }}
              aria-label="Today"
              title="Today"
            >
              <MaterialIcon name="today" className="text-[18px]" />
              Today
            </Button>
          ) : null}
          {onNextMonth ? (
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={onNextMonth}
              aria-label="Next month"
              title="Next month"
            >
              <MaterialIcon name="chevron_right" />
            </Button>
          ) : null}
          <div className="rounded-full bg-surface-container-low px-3 py-1 font-label-md text-label-md text-on-surface-variant">
            {eventCountLabel(calendar.totalEvents)}
          </div>
        </ActionGroup>
      </div>

      <div className="mb-3 flex flex-wrap gap-3 text-label-sm font-medium text-on-surface-variant">
        <CalendarLegendDot className="bg-outline-variant" label={emptyLabel} />
        <CalendarLegendDot className="bg-primary" label={singleEventLabel} />
        <CalendarLegendDot className="bg-warning" label={multipleEventsLabel} />
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center">
        {weekdayLabels.map((day) => (
          <div key={day} className="py-1 font-label-sm text-label-sm text-on-surface-variant">
            {day}
          </div>
        ))}
        {Array.from({ length: calendar.leadingBlankDays }, (_, index) => (
          <div key={`blank-${index}`} aria-hidden="true" />
        ))}
        {calendar.days.map((day) => (
          <Button
            key={day.key}
            variant="calendar-day"
            size="content"
            data-outside-month={!day.isCurrentMonth || undefined}
            aria-pressed={selectedDay?.key === day.key}
            aria-current={day.isToday ? "date" : undefined}
            aria-label={getAccessibleLabel(day.date, day.events)}
            aria-controls={agendaId}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") showPreview(day.key, event.currentTarget);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") scheduleDismissal();
            }}
            onClick={() => {
              cancelDismissal();
              setPreview(null);
              setFocusedDay(day.key);
            }}
          >
            <span>{dayFormatter.format(day.date)}</span>
            <span className={`size-1.5 rounded-full ${dotClassNames[day.tone]}`} aria-hidden="true" />
          </Button>
        ))}
      </div>
      {selectedDay ? (
        <section className="mt-4 border-t border-outline-variant pt-3" aria-label="Calendar day agenda" id={agendaId}>
          <DayAgenda day={selectedDay} renderEvent={renderEvent} onEventClick={onEventClick} />
        </section>
      ) : null}
      {previewMotion.present && previewContent.position && previewContent.day
        ? createPortal(
            <div
              className={`pointer-events-none fixed z-50 w-[min(16rem,calc(100vw-1rem))] ${previewContent.position.above ? "-translate-y-full" : ""}`}
              style={{
                left: `clamp(0.5rem, calc(${previewContent.position.center}px - 8rem), max(0.5rem, calc(100vw - 16.5rem)))`,
                top: previewContent.position.edge + (previewContent.position.above ? -4 : 4),
              }}
            >
              <section
                ref={previewMotion.element}
                data-overlay-motion="popover"
                data-overlay-state={previewMotion.state}
                aria-label="Calendar day preview"
                className={`overflow-auto rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-on-surface shadow-xl ${showingPreview && onEventClick && previewContent.day.events.length ? "pointer-events-auto" : ""}`}
                style={{
                  maxHeight: previewContent.position.above
                    ? previewContent.position.edge - 12
                    : window.innerHeight - previewContent.position.edge - 12,
                }}
                onPointerEnter={cancelDismissal}
                onPointerLeave={scheduleDismissal}
                onFocus={cancelDismissal}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) scheduleDismissal();
                }}
              >
                <DayAgenda
                  day={previewContent.day}
                  renderEvent={renderEvent}
                  onEventClick={
                    onEventClick
                      ? (event) => {
                          cancelDismissal();
                          setPreview(null);
                          onEventClick(event);
                        }
                      : undefined
                  }
                />
              </section>
            </div>,
            document.body
          )
        : null}
    </section>
  );
}

function DayAgenda<Event extends CalendarEvent>({
  day,
  renderEvent,
  onEventClick,
}: {
  day: CalendarDay<Event>;
  renderEvent?: (event: Event) => ReactNode;
  onEventClick?: (event: Event) => void;
}) {
  return (
    <>
      <h4 className="text-body-md font-semibold">{tooltipDateFormatter.format(day.date)}</h4>
      {day.events.length ? (
        <ul className="divide-y divide-outline-variant">
          {day.events.map((event) => {
            const content = renderEvent ? renderEvent(event) : <DefaultCalendarEvent event={event} />;
            return (
              <li key={event.id}>
                {onEventClick ? (
                  <Button variant="list-row" size="content" onClick={() => onEventClick(event)}>
                    {content}
                  </Button>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-body-md text-on-surface-variant">No meetings scheduled.</p>
      )}
    </>
  );
}

function CalendarLegendDot({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-full ${className}`} />
      {label}
    </span>
  );
}

function DefaultCalendarEvent({ event }: { event: CalendarEvent }) {
  return (
    <div className="flex gap-2 text-body-sm text-on-surface-variant">
      {event.time ? <span className="font-label-sm text-label-sm text-primary">{event.time}</span> : null}
      <span className="min-w-0 flex-1">{event.title}</span>
    </div>
  );
}

function getAccessibleLabel(date: Date, events: readonly CalendarEvent[]) {
  if (events.length === 0) {
    return `${accessibleDateFormatter.format(date)}: no meetings`;
  }

  return `${accessibleDateFormatter.format(date)}: ${events
    .map((event) => [event.time, event.title].filter(Boolean).join(" "))
    .join(", ")}`;
}

'use client';
import '@/styles/calendar.css';
import { updateEvent }        from '@/app/(app)/events/actions';
import { DayNamePopover }     from '@/components/calendars/day-name-popover';
import { DaySheet }           from '@/components/calendars/day-sheet';
import { TravelModeIcon }     from '@/components/events/travel-strip';
import { useEvents }          from '@/context/events-context';
import { useMediaQuery }      from '@/hooks/use-media-query';
import { useToast }           from '@/hooks/use-toast';
import { track }            from '@/lib/analytics/events';
import {
  shouldShowNameMarker,
  toDateKey
}                             from '@/lib/day-names';
import {
  DEFAULT_EVENT_COLOR,
  getEventEdge,
  getEventTint
}                             from '@/lib/event-colors';
import { getCalendarCellLabel } from '@/lib/travel';
import {
  type DateRange,
  getTripDayKind,
  getTripSpan
}                               from '@/lib/trip-span';
import { getDateFromMinutes } from '@/utils/calendar-utils';
import {
  CalendarEvent,
  earliestTime,
  latestTime
}                             from '@/utils/data';
import {
  DateSelectArg,
  DayCellContentArg,
  DayHeaderContentArg,
  EventChangeArg,
  EventClickArg,
  EventContentArg
}                             from '@fullcalendar/core/index.js';
import dayGridPlugin          from '@fullcalendar/daygrid';
import interactionPlugin      from '@fullcalendar/interaction';
import listPlugin             from '@fullcalendar/list';
import multiMonthPlugin       from '@fullcalendar/multimonth';
import deLocale               from '@fullcalendar/core/locales/de';
import esLocale               from '@fullcalendar/core/locales/es';
import ptLocale               from '@fullcalendar/core/locales/pt';
import FullCalendar           from '@fullcalendar/react';
import timeGridPlugin         from '@fullcalendar/timegrid';
import { format, subDays }    from 'date-fns';
import { Pencil }             from 'lucide-react';
import {
  useLocale,
  useTranslations
}                             from 'next-intl';
import {
  useRef,
  useState
}                             from 'react';
import CalendarNav            from './calendar-nav';
import { EventForm }          from './event-form';
import { Card }               from './ui/card';

const TRIP_DAY_CLASSES = { 'trip': 'kino-trip-day', 'off-trip': 'kino-off-trip' } as const;

// Defined once: a new array on every render makes FullCalendar re-initialise and loop through datesSet
const CALENDAR_LOCALES = [esLocale, ptLocale, deLocale];

type EventItemProps = {
  info: EventContentArg;
};

type DayHeaderProps = {
  info: DayHeaderContentArg;
};

type DayRenderProps = {
  info: DayCellContentArg;
};

const Calendar = () => {
  const {
    events, calendarId, initialDate, tripEndDate, readOnly, addEvent, deleteEvent, setEventAddOpen, setEventEditOpen, dayNames,
  } = useEvents();
  const { toast } = useToast();

  const calendarRef = useRef<FullCalendar | null>(null);
  const [viewedDate, setViewedDate] = useState(initialDate ?? new Date());
  // The days the grid shows, including the next and previous months' days around the month
  const [visibleRange, setVisibleRange] = useState<DateRange | null>(null);
  const [selectedStart, setSelectedStart] = useState(new Date());
  const [selectedEnd, setSelectedEnd] = useState(new Date());
  const [selectedOldEvent, setSelectedOldEvent] = useState<
    CalendarEvent | undefined
  >();
  const [selectedEvent, setSelectedEvent] = useState<
    CalendarEvent | undefined
  >();
  const [isDrag, setIsDrag] = useState(false);
  const [sheetDay, setSheetDay] = useState<Date | null>(null);
  // Phones: days and their events are too small to tap precisely, so a tap opens the whole day instead
  const isSmallScreen = useMediaQuery('(max-width: 767px)');
  const tDayNames = useTranslations('dayNames');
  const locale = useLocale();
  const tToast = useTranslations('toasts');
  const tDaySheet = useTranslations('daySheet');
  // Trip = start date → later of end date and last event (same range as the trip ticket); unnamed days in it invite a name
  const tripSpan = initialDate
    ? getTripSpan(
      toDateKey(initialDate),
      events.map((e) => toDateKey(new Date(e.end ?? e.start))),
      toDateKey(new Date()),
      tripEndDate,
    )
    : null;

  const openEditDialog = (event: CalendarEvent) => {
    // Open the dialog in read-only mode too — inputs will be disabled via context
    setIsDrag(false);
    setSelectedOldEvent(event);
    setSelectedEvent(event);
    setEventEditOpen(true);
  };

  const openAddDialog = (day: Date) => {
    setSelectedStart(day);
    setSelectedEnd(day);
    setEventAddOpen(true);
  };

  const handleEventClick = (info: EventClickArg) => {
    if (isSmallScreen) {
      setSheetDay(info.event.start);
      return;
    }

    const event: CalendarEvent = {
      id: info.event.id,
      title: info.event.title,
      description: info.event.extendedProps.description,
      backgroundColor: info.event.backgroundColor,
      start: info.event.start!,
      end: info.event.end ?? new Date(info.event.start!.getTime() + 60 * 60 * 1000),
      links: info.event.extendedProps.links,
      expenses: info.event.extendedProps.expenses,
      travelMode: info.event.extendedProps.travelMode,
      travel: info.event.extendedProps.travel,
      bookingReference: info.event.extendedProps.bookingReference,
      location: info.event.extendedProps.location,
    };

    openEditDialog(event);
  };

  const handleEventChange = async (info: EventChangeArg) => {
    if (readOnly) { info.revert(); return; }
    const storedEvent = events.find((e) => e.id === info.event.id);
    const newStart = info.event.start!;
    const newEnd = info.event.end ?? storedEvent?.end ?? new Date(newStart.getTime() + 60 * 60 * 1000);

    const newEvent: CalendarEvent = {
      id: info.event.id,
      title: info.event.title,
      description: info.event.extendedProps.description,
      backgroundColor: info.event.backgroundColor,
      start: newStart,
      end: newEnd,
      links: storedEvent?.links,
      expenses: storedEvent?.expenses,
      travelMode: storedEvent?.travelMode,
      travel: storedEvent?.travel,
      bookingReference: storedEvent?.bookingReference,
      location: storedEvent?.location,
    };

    if (calendarId !== undefined) {
      try {
        await updateEvent(Number(info.event.id), {
          title: info.event.title,
          description: info.event.extendedProps.description,
          date: format(newStart, 'yyyy-MM-dd'),
          start_time: format(newStart, 'HH:mm:ss'),
          end_date: format(newEnd, 'yyyy-MM-dd'),
          end_time: format(newEnd, 'HH:mm:ss'),
          color: info.event.backgroundColor,
        });
        track('event_moved');
      } catch (e) {
        console.error(e);
        info.revert();
        toast({ variant: 'destructive', title: tToast('eventSaveFailed') });
        return;
      }
    }

    deleteEvent(info.event.id);
    addEvent(newEvent);
  };

  const EventItem = ({ info }: EventItemProps) => {
    const { event } = info;
    const [left, right] = info.timeText.split(' - ');
    const color = info.backgroundColor || DEFAULT_EVENT_COLOR;

    if (info.view.type == 'dayGridMonth') {
      const { travelMode, travel } = event.extendedProps as Pick<CalendarEvent, 'travelMode' | 'travel'>;
      const label = getCalendarCellLabel(event.title, travelMode, travel);
      return (
        <div
          style={{ backgroundColor: getEventTint(color, 22), borderLeftColor: color }}
          className='flex w-full flex-col overflow-hidden rounded-sm border-l-[3px] px-1.5 py-0.5 text-[0.5rem] sm:text-[0.6rem] md:text-xs'
        >
          <p className='flex w-11/12 items-center gap-1 font-semibold text-foreground'>
            {travelMode && <TravelModeIcon travelMode={travelMode} className='h-[1.1em] w-[1.1em] shrink-0' />}
            <span className='line-clamp-1'>{label}</span>
            {/* The route replaces the title on screen; screen readers still get the event's name */}
            {label !== event.title && <span className='sr-only'>{event.title}</span>}
          </p>
          <p className='font-mono text-muted-foreground tabular-nums line-clamp-1'>
            {right ? `${left}–${right}` : left}
          </p>
        </div>
      );
    }

    return (
      <div
        style={{ backgroundColor: getEventTint(color, 22), borderColor: getEventEdge(color, 35) }}
        className='flex h-full w-full flex-col overflow-hidden rounded-sm border text-[0.5rem] sm:text-[0.6rem] md:text-xs'
      >
        <p
          style={{ borderBottomColor: getEventEdge(color) }}
          className='border-b border-dashed px-1.5 py-0.5 font-mono text-muted-foreground tabular-nums line-clamp-1'
        >
          {right ? `${left}–${right}` : left}
        </p>
        <p className='px-1.5 py-0.5 font-semibold text-foreground line-clamp-2'>
          {event.title}
        </p>
      </div>
    );
  };

  const DayHeader = ({ info }: DayHeaderProps) => {
    const [weekday] = info.text.split(' ');

    return (
      <div className='flex items-center h-full overflow-hidden'>
        {info.view.type == 'timeGridDay' ? (
          <div className='flex flex-col rounded-sm'>
            <p>
              {info.date.toLocaleDateString(locale, {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </p>
          </div>
        ) : info.view.type == 'timeGridWeek' ? (
          <div className='flex flex-col space-y-0.5 rounded-sm items-center w-full text-xs sm:text-sm md:text-md'>
            <p className='flex font-semibold'>{weekday}</p>
            {info.isToday ? (
              <div className='flex bg-primary h-6 w-6 rounded-full items-center justify-center text-xs sm:text-sm md:text-md'>
                <p className='font-display font-semibold text-primary-foreground'>
                  {info.date.getDate()}
                </p>
              </div>
            ) : (
              <div className='h-6 w-6 rounded-full items-center justify-center'>
                <p className='font-display font-semibold'>{info.date.getDate()}</p>
              </div>
            )}
          </div>
        ) : (
          <div className='flex flex-col rounded-sm'>
            <p>{weekday}</p>
          </div>
        )}
      </div>
    );
  };

  const DayRender = ({ info }: DayRenderProps) => {
    const isFirstOfMonth = info.date.getDate() === 1 && info.view.type === 'dayGridMonth';

    const getMonthLabel = (date: Date) => {
      return date.toLocaleDateString(locale, { month: 'short' }).toUpperCase();
    };

    const isMonthView = info.view.type === 'dayGridMonth';
    const dateKey = toDateKey(info.date);
    // Days of the next or previous month shown in the grid count too: a trip often crosses a month boundary
    const name = isMonthView ? dayNames[dateKey] : undefined;
    const showMarker = isMonthView && !readOnly && !!tripSpan
      && shouldShowNameMarker(dateKey, dayNames, tripSpan);
    // Keep the calendar's own click/select handlers from firing under the name controls
    const stopCalendar = (e: React.SyntheticEvent) => e.stopPropagation();

    return (
      <div className='flex w-full min-w-0 flex-col md:flex-row md:items-center md:gap-1.5'>
        <div className='flex w-full items-center justify-between md:w-auto'>
          {isMonthView && info.isToday ? (
            <div className='flex h-7 w-7 shrink-0 rounded-full bg-primary items-center justify-center text-sm text-primary-foreground'>
              {info.dayNumberText}
            </div>
          ) : (
            <div className='flex h-7 w-7 shrink-0 rounded-full items-center justify-center text-sm'>
              {info.dayNumberText}
            </div>
          )}
          {showMarker && isSmallScreen && (
            // Phones: only a hint; tapping the day opens the day sheet where the name is typed
            <span aria-hidden='true' className='mr-1 flex h-4 w-4 items-center justify-center rounded border border-dashed border-muted-foreground/50 text-muted-foreground'>
              <Pencil className='h-2.5 w-2.5' />
            </span>
          )}
          {showMarker && !isSmallScreen && (
            // Larger screens: a pencil that only appears while the day is hovered, so the grid stays calm
            <DayNamePopover dateKey={dateKey}>
              <button
                type='button'
                aria-label={tDayNames('nameThisDay')}
                title={tDayNames('nameThisDay')}
                onMouseDown={stopCalendar}
                onPointerDown={stopCalendar}
                onClick={stopCalendar}
                className='pointer-events-auto flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-teal/10 hover:text-teal focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:opacity-100 [.fc-daygrid-day:hover_&]:opacity-100'
              >
                <Pencil className='h-3 w-3' />
              </button>
            </DayNamePopover>
          )}
        </div>

        {name && (isSmallScreen || readOnly) && (
          <span className='truncate px-1 text-center font-sans text-[0.6rem] font-semibold text-teal md:mx-auto md:text-xs'>{name}</span>
        )}
        {name && !isSmallScreen && !readOnly && (
          <DayNamePopover dateKey={dateKey}>
            <button
              type='button'
              onMouseDown={stopCalendar}
              onPointerDown={stopCalendar}
              onClick={stopCalendar}
              className='pointer-events-auto mx-auto min-w-0 truncate rounded-sm font-sans text-xs font-semibold text-teal hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
            >
              {name}
            </button>
          </DayNamePopover>
        )}

        {/* Mirrors the date's width on the right so names centre on the whole cell, not the space after the date */}
        {name && <span aria-hidden='true' className='hidden w-7 shrink-0 md:block' />}

        {isMonthView && !isSmallScreen && !readOnly && (
          // Larger screens: calendar.css reveals this on hover so people learn a click adds an event on that day
          <span
            aria-hidden='true'
            className='day-add-hint pointer-events-none absolute inset-x-1.5 bottom-1.5 flex h-6 items-center rounded-md border border-dashed border-muted-foreground/40 px-2 font-sans text-xs font-medium text-muted-foreground opacity-0 transition-opacity motion-reduce:transition-none'
          >
            {tDaySheet('addHint')}
          </span>
        )}

        {isFirstOfMonth && (
          <div className='month-ribbon'>
            <span>{getMonthLabel(info.date)}</span>
          </div>
        )}
      </div>
    );
  };

  const handleDateSelect = (info: DateSelectArg) => {
    setSelectedStart(info.start);
    setSelectedEnd(info.end);
  };

  const earliestHour = getDateFromMinutes(earliestTime)
    .getHours()
    .toString()
    .padStart(2, '0');
  const earliestMin = getDateFromMinutes(earliestTime)
    .getMinutes()
    .toString()
    .padStart(2, '0');
  const latestHour = getDateFromMinutes(latestTime)
    .getHours()
    .toString()
    .padStart(2, '0');
  const latestMin = getDateFromMinutes(latestTime)
    .getMinutes()
    .toString()
    .padStart(2, '0');

  const calendarEarliestTime = `${earliestHour}:${earliestMin}`;
  const calendarLatestTime = `${latestHour}:${latestMin}`;

  return (
    <div className=' space-y-5'>
      <CalendarNav
        calendarRef={calendarRef}
        viewedDate={viewedDate}
        readOnly={readOnly}
      />

      {/* Phones: 12px from the screen edge instead of the page's 20px, to give the grid more room */}
      <div className='relative -mx-2 md:mx-0'>
        <Card className='p-1.5 md:p-3'>
          <FullCalendar
            ref={calendarRef}
            timeZone='local'
            plugins={[
              dayGridPlugin,
              timeGridPlugin,
              multiMonthPlugin,
              interactionPlugin,
              listPlugin,
            ]}
            initialView='dayGridMonth'
            initialDate={initialDate}
            headerToolbar={false}
            slotMinTime={calendarEarliestTime}
            slotMaxTime={calendarLatestTime}
            allDaySlot={false}
            // Weekday headers and event times follow the app's language (English is FullCalendar's default)
            locales={CALENDAR_LOCALES}
            locale={locale}
            firstDay={1}
            height={'32vh'}
            displayEventEnd={true}
            windowResizeDelay={0}
            events={events}
            slotLabelFormat={{
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            }}
            eventTimeFormat={{
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            }}
            eventBorderColor={'transparent'}
            contentHeight={'auto'}
            expandRows={true}
            dayCellContent={(dayInfo) => <DayRender info={dayInfo} />}
            eventContent={(eventInfo) => <EventItem info={eventInfo} />}
            dayHeaderContent={(headerInfo) => <DayHeader info={headerInfo} />}
            eventClick={(eventInfo) => handleEventClick(eventInfo)}
            eventChange={(eventInfo) => handleEventChange(eventInfo)}
            select={(info) => { if (!readOnly) handleDateSelect(info); }}
            datesSet={(dates) => {
              setViewedDate(dates.view.currentStart);
              setVisibleRange({ start: toDateKey(dates.start), end: toDateKey(subDays(dates.end, 1)) });
            }}
            dayCellClassNames={(dayInfo) => {
              if (dayInfo.view.type !== 'dayGridMonth' || !visibleRange) {
                return [];
              }
              const kind = getTripDayKind(toDateKey(dayInfo.date), tripSpan, visibleRange);
              return kind ? [TRIP_DAY_CLASSES[kind]] : [];
            }}
            dateClick={(info) => {
              if (isSmallScreen) {
                setSheetDay(info.date);
                return;
              }
              if (!readOnly) setEventAddOpen(true);
            }}
            dayMaxEvents={isSmallScreen ? 3 : false}
            moreLinkClick={(info) => {
              setSheetDay(info.date);
              // FullCalendar still opens its popover; calendar.css hides it on phones
              return 'popover';
            }}
            nowIndicator
            editable={!readOnly}
            selectable={!readOnly}
          />
        </Card>
      </div>
      <DaySheet
        day={sheetDay}
        events={events}
        readOnly={readOnly}
        onClose={() => setSheetDay(null)}
        onAddEvent={(day) => { setSheetDay(null); openAddDialog(day); }}
        onOpenEvent={(event) => { setSheetDay(null); openEditDialog(event); }}
      />
      <EventForm mode='add'  start={selectedStart} end={selectedEnd} />
      <EventForm mode='edit' event={selectedEvent} oldEvent={selectedOldEvent} isDrag={isDrag} />
    </div>
  );
}

export default Calendar;

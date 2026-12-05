export type TripSpan = {
  start: string;
  end: string;
  totalDays: number;
  currentDay: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const toUtcDay = (isoDate: string): number => Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);

const getDaysBetween = (from: string, to: string): number => Math.round((toUtcDay(to) - toUtcDay(from)) / DAY_MS);

// The trip runs from the start date to the later of its end date and its last event
export const getTripSpan = (
  startDate: string,
  eventDates: string[],
  today: string,
  endDate?: string | null,
): TripSpan => {
  const start = startDate.slice(0, 10);
  const end = [...eventDates, ...(endDate ? [endDate] : [])]
    .map((d) => d.slice(0, 10))
    .reduce((latest, d) => (d > latest ? d : latest), start);
  const totalDays = getDaysBetween(start, end) + 1;
  const offset = getDaysBetween(start, today);
  const currentDay = offset >= 0 && offset < totalDays ? offset + 1 : null;

  return { start, end, totalDays, currentDay };
};

export type DateRange = { start: string; end: string };

export type TripDayKind = 'trip' | 'off-trip';

// In the month grid the trip's days stand out and every other day steps back, whatever month it belongs to.
// When the grid shows none of the trip, nothing is dimmed, so browsing another month doesn't look disabled.
export const getTripDayKind = (
  dateKey: string,
  trip: DateRange | null,
  visibleRange: DateRange,
): TripDayKind | null => {
  if (!trip) {
    return null;
  }
  if (dateKey >= trip.start && dateKey <= trip.end) {
    return 'trip';
  }
  const isTripVisible = trip.start <= visibleRange.end && trip.end >= visibleRange.start;
  return isTripVisible ? 'off-trip' : null;
};

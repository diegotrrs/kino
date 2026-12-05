import { describe, expect, it } from 'vitest';
import { getTripDayKind, getTripSpan } from './trip-span';

describe('getTripSpan', () => {
  it('should end on the latest event date when events run past the start date', () => {
    const span = getTripSpan('2027-05-12', ['2027-05-14', '2027-05-18', '2027-05-13'], '2027-01-01');

    expect(span.end).toBe('2027-05-18');
    expect(span.totalDays).toBe(7);
  });

  it('should be a single day when the calendar has no events', () => {
    const span = getTripSpan('2027-05-12', [], '2027-01-01');

    expect(span.end).toBe('2027-05-12');
    expect(span.totalDays).toBe(1);
  });

  it('should ignore events dated before the start date when finding the end', () => {
    expect(getTripSpan('2027-05-12', ['2027-05-01'], '2027-01-01').end).toBe('2027-05-12');
  });

  it('should report the current day number when today falls inside the trip', () => {
    expect(getTripSpan('2027-05-12', ['2027-05-18'], '2027-05-14').currentDay).toBe(3);
  });

  it('should report no current day when today is before or after the trip', () => {
    expect(getTripSpan('2027-05-12', ['2027-05-18'], '2027-05-11').currentDay).toBeNull();
    expect(getTripSpan('2027-05-12', ['2027-05-18'], '2027-05-19').currentDay).toBeNull();
  });

  it('should end on the end date when the calendar has one and no events', () => {
    const span = getTripSpan('2027-05-12', [], '2027-01-01', '2027-05-18');

    expect(span.end).toBe('2027-05-18');
    expect(span.totalDays).toBe(7);
  });

  it('should stretch past the end date when an event falls after it', () => {
    expect(getTripSpan('2027-05-12', ['2027-05-20'], '2027-01-01', '2027-05-18').end).toBe('2027-05-20');
  });

  it('should keep the end date when every event falls before it', () => {
    expect(getTripSpan('2027-05-12', ['2027-05-13'], '2027-01-01', '2027-05-18').end).toBe('2027-05-18');
  });

  it('should end on the last event when the end date is empty', () => {
    expect(getTripSpan('2027-05-12', ['2027-05-14'], '2027-01-01', null).end).toBe('2027-05-14');
  });

  it('should accept full timestamps and compare by date only', () => {
    expect(getTripSpan('2027-05-12T00:00:00', ['2027-05-13T23:30:00'], '2027-05-13T08:00:00').currentDay).toBe(2);
  });
});

describe('getTripDayKind', () => {
  const TRIP = { start: '2026-11-26', end: '2026-11-29' };
  const NOVEMBER_GRID = { start: '2026-10-26', end: '2026-12-06' };

  it('should mark a day inside the trip as a trip day', () => {
    expect(getTripDayKind('2026-11-27', TRIP, NOVEMBER_GRID)).toBe('trip');
  });

  it('should count the first and last day of the trip as trip days', () => {
    expect(getTripDayKind('2026-11-26', TRIP, NOVEMBER_GRID)).toBe('trip');
    expect(getTripDayKind('2026-11-29', TRIP, NOVEMBER_GRID)).toBe('trip');
  });

  it('should mark other days as off-trip whatever month they belong to', () => {
    expect(getTripDayKind('2026-11-20', TRIP, NOVEMBER_GRID)).toBe('off-trip');
    expect(getTripDayKind('2026-12-02', TRIP, NOVEMBER_GRID)).toBe('off-trip');
    expect(getTripDayKind('2026-10-30', TRIP, NOVEMBER_GRID)).toBe('off-trip');
  });

  it('should not dim anything when the grid shows none of the trip', () => {
    expect(getTripDayKind('2027-03-10', TRIP, { start: '2027-02-22', end: '2027-04-04' })).toBeNull();
  });

  it('should dim the rest of the grid when only part of the trip is shown', () => {
    const decemberGrid = { start: '2026-11-30', end: '2027-01-10' };
    expect(getTripDayKind('2026-12-10', { start: '2026-11-28', end: '2026-12-01' }, decemberGrid)).toBe('off-trip');
  });

  it('should mark nothing when there is no trip', () => {
    expect(getTripDayKind('2026-11-27', null, NOVEMBER_GRID)).toBeNull();
  });
});

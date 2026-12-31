import type { EventItem, EventOccurrence, TaskRecurrence } from '@/types/models';
import { DATA_COLOR_DEFAULT } from '@/theme/tokens';
import {
  DAY_MS,
  addDays,
  addDaysToKey,
  addMonths,
  addYears,
  dateKeyEndMs,
  dateKeyStartMs,
  fromDateKey,
  toDateKey,
} from './date';

/** Computes the next due date for a recurring task. */
export function nextTaskDueDate(dueDate: string, recurrence: TaskRecurrence): string | null {
  if (recurrence === 'none') return null;
  const base = fromDateKey(dueDate);
  if (recurrence === 'daily') return addDaysToKey(dueDate, 1);
  if (recurrence === 'weekdays') {
    let next = addDays(base, 1);
    while (next.getDay() === 0 || next.getDay() === 6) next = addDays(next, 1);
    return toDateKey(next);
  }
  if (recurrence === 'weekly') return addDaysToKey(dueDate, 7);
  return toDateKey(addMonths(base, 1, base.getDate()));
}

function occurrenceStart(event: EventItem, index: number, anchorDay: number, anchorMonth: number): Date {
  const base = new Date(event.startAt);
  switch (event.recurrence) {
    case 'daily':
      return addDays(base, index);
    case 'weekly':
      return addDays(base, index * 7);
    case 'monthly':
      return addMonths(base, index, anchorDay);
    case 'yearly':
      return addYears(base, index, anchorDay, anchorMonth);
    default:
      return base;
  }
}

function approximateStartIndex(event: EventItem, rangeStartMs: number): number {
  const base = new Date(event.startAt);
  const diff = rangeStartMs - event.startAt;
  if (diff <= 0) return 0;
  if (event.recurrence === 'daily') return Math.max(0, Math.floor(diff / DAY_MS) - 2);
  if (event.recurrence === 'weekly') return Math.max(0, Math.floor(diff / (7 * DAY_MS)) - 1);
  const range = new Date(rangeStartMs);
  if (event.recurrence === 'monthly') {
    const months = (range.getFullYear() - base.getFullYear()) * 12 + (range.getMonth() - base.getMonth());
    return Math.max(0, months - 1);
  }
  if (event.recurrence === 'yearly') {
    return Math.max(0, range.getFullYear() - base.getFullYear() - 1);
  }
  return 0;
}

/** Expands a single event (including recurring series) into occurrences overlapping [rangeStartMs, rangeEndMs]. */
export function eventOccurrencesInRange(event: EventItem, rangeStartMs: number, rangeEndMs: number): EventOccurrence[] {
  const duration = Math.max(0, event.endAt - event.startAt);
  const recurrenceLimit = event.recurrenceEnd ? dateKeyEndMs(event.recurrenceEnd) : Number.POSITIVE_INFINITY;
  const endLimit = Math.min(rangeEndMs, recurrenceLimit);
  if (rangeStartMs > endLimit) return [];

  if (event.recurrence === 'none') {
    if (event.startAt <= rangeEndMs && event.endAt >= rangeStartMs) {
      return [{ event, occurrenceStart: event.startAt, occurrenceEnd: event.endAt, isRecurring: false }];
    }
    return [];
  }

  const base = new Date(event.startAt);
  const anchorDay = base.getDate();
  const anchorMonth = base.getMonth();
  const startIndex = approximateStartIndex(event, rangeStartMs);
  const results: EventOccurrence[] = [];
  const maxIterations = 1500;

  for (let i = startIndex; i < startIndex + maxIterations; i += 1) {
    const start = occurrenceStart(event, i, anchorDay, anchorMonth);
    const startMs = start.getTime();
    if (startMs > endLimit) break;
    const endMs = startMs + duration;
    if (endMs >= rangeStartMs && startMs <= endLimit && startMs <= rangeEndMs) {
      results.push({ event, occurrenceStart: startMs, occurrenceEnd: endMs, isRecurring: true });
    }
  }
  return results;
}

export function expandOccurrences(events: EventItem[], rangeStartMs: number, rangeEndMs: number): EventOccurrence[] {
  const result: EventOccurrence[] = [];
  for (const event of events) {
    result.push(...eventOccurrencesInRange(event, rangeStartMs, rangeEndMs));
  }
  return result.sort((a, b) => {
    if (a.occurrenceStart !== b.occurrenceStart) return a.occurrenceStart - b.occurrenceStart;
    return a.event.title.localeCompare(b.event.title);
  });
}

/** First occurrence start at or after fromMs (used for reminders). */
export function nextOccurrenceStart(event: EventItem, fromMs: number): number | null {
  const horizon = fromMs + 370 * DAY_MS;
  const occurrences = eventOccurrencesInRange(event, fromMs, horizon);
  const next = occurrences.find((occurrence) => occurrence.occurrenceStart >= fromMs);
  return next ? next.occurrenceStart : null;
}

/** Upcoming occurrences from now, bounded by a horizon in days. */
export function upcomingOccurrences(events: EventItem[], fromMs: number, horizonDays = 45, limit = 20): EventOccurrence[] {
  const end = fromMs + horizonDays * DAY_MS;
  return expandOccurrences(events, fromMs, end)
    .filter((occurrence) => occurrence.occurrenceEnd >= fromMs)
    .slice(0, limit);
}

export function nextUpcomingOccurrence(
  events: EventItem[],
  fromMs: number,
  horizonDays = 370,
): EventOccurrence | null {
  const end = fromMs + horizonDays * DAY_MS;
  const occurrences = expandOccurrences(events, fromMs, end);
  return occurrences.find((occurrence) => occurrence.occurrenceStart >= fromMs) ?? null;
}

export interface EventConflict {
  eventId: number;
  title: string;
  occurrenceStart: number;
  occurrenceEnd: number;
}

export interface ConflictCandidate {
  id?: number;
  title: string;
  startAt: number;
  endAt: number;
  allDay: boolean;
  recurrence: EventItem['recurrence'];
  recurrenceEnd: string | null;
}

/**
 * Finds overlapping occurrences for a candidate event against existing events.
 * For recurring candidates the check window is the candidate start through 60 days (or recurrence end).
 */
export function findEventConflicts(candidate: ConflictCandidate, existing: EventItem[]): EventConflict[] {
  const rangeStart = dateKeyStartMs(toDateKey(candidate.startAt));
  const candidateEndLimit = candidate.recurrenceEnd ? dateKeyEndMs(candidate.recurrenceEnd) : candidate.startAt + 60 * DAY_MS;
  const rangeEnd = candidate.recurrence === 'none' ? Math.max(candidate.endAt, rangeStart) + DAY_MS : Math.min(candidateEndLimit, candidate.startAt + 60 * DAY_MS);

  const pseudo: EventItem = {
    id: candidate.id ?? -1,
    title: candidate.title,
    notes: '',
    category: 'other',
    color: DATA_COLOR_DEFAULT,
    location: '',
    allDay: candidate.allDay,
    startAt: candidate.startAt,
    endAt: candidate.endAt,
    recurrence: candidate.recurrence,
    recurrenceEnd: candidate.recurrenceEnd,
    reminderMinutes: null,
    createdAt: 0,
    updatedAt: 0,
  };

  const candidateOccurrences = eventOccurrencesInRange(pseudo, rangeStart, rangeEnd);
  const existingOccurrences = expandOccurrences(
    existing.filter((event) => event.id !== candidate.id),
    rangeStart,
    rangeEnd,
  );

  const conflicts: EventConflict[] = [];
  const seen = new Set<string>();
  for (const mine of candidateOccurrences) {
    for (const other of existingOccurrences) {
      const overlaps = mine.occurrenceStart < other.occurrenceEnd && mine.occurrenceEnd > other.occurrenceStart;
      if (!overlaps) continue;
      const key = `${other.event.id}-${other.occurrenceStart}`;
      if (seen.has(key)) continue;
      seen.add(key);
      conflicts.push({
        eventId: other.event.id,
        title: other.event.title,
        occurrenceStart: other.occurrenceStart,
        occurrenceEnd: other.occurrenceEnd,
      });
    }
  }
  return conflicts.sort((a, b) => a.occurrenceStart - b.occurrenceStart).slice(0, 6);
}

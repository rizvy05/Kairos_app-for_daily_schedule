import { getDb } from '@/database/db';
import type { EventCategory, EventInput, EventItem, EventRecurrence } from '@/types/models';
import { emitDataChanged } from '@/stores/dataBus';
import { isValidDateKey, toDateKey } from '@/utils/date';
import { cleanText, requireText, safeColor, toBool } from '@/utils/validation';
import { DATA_COLOR_DEFAULT } from '@/theme/tokens';

interface EventRow {
  id: number;
  title: string;
  notes: string;
  category: string;
  color: string;
  location: string;
  all_day: number;
  start_at: number;
  end_at: number;
  recurrence: string;
  recurrence_end: string | null;
  reminder_minutes: number | null;
  created_at: number;
  updated_at: number;
}

const CATEGORY_VALUES: EventCategory[] = ['work', 'study', 'personal', 'health', 'social', 'other'];
const RECURRENCE_VALUES: EventRecurrence[] = ['none', 'daily', 'weekly', 'monthly', 'yearly'];

function mapEvent(row: EventRow): EventItem {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    category: (CATEGORY_VALUES.includes(row.category as EventCategory) ? row.category : 'other') as EventCategory,
    color: row.color,
    location: row.location,
    allDay: toBool(row.all_day),
    startAt: row.start_at,
    endAt: row.end_at,
    recurrence: (RECURRENCE_VALUES.includes(row.recurrence as EventRecurrence) ? row.recurrence : 'none') as EventRecurrence,
    recurrenceEnd: row.recurrence_end,
    reminderMinutes: row.reminder_minutes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeInput(input: EventInput): EventInput {
  const title = requireText(input.title, 'Event title', 140);
  if (!Number.isFinite(input.startAt) || !Number.isFinite(input.endAt)) {
    throw new Error('Choose a valid start and end date.');
  }
  if (input.endAt <= input.startAt) {
    throw new Error('The end time must be after the start time.');
  }
  const category: EventCategory = CATEGORY_VALUES.includes(input.category) ? input.category : 'other';
  const recurrence: EventRecurrence = RECURRENCE_VALUES.includes(input.recurrence) ? input.recurrence : 'none';
  let recurrenceEnd: string | null = null;
  if (recurrence !== 'none' && input.recurrenceEnd) {
    if (!isValidDateKey(input.recurrenceEnd)) throw new Error('The repeat-until date is invalid.');
    if (input.recurrenceEnd < toDateKey(input.startAt)) {
      throw new Error('The repeat-until date cannot be before the event date.');
    }
    recurrenceEnd = input.recurrenceEnd;
  }
  const reminderMinutes =
    typeof input.reminderMinutes === 'number' && Number.isFinite(input.reminderMinutes) && input.reminderMinutes >= 0
      ? Math.round(input.reminderMinutes)
      : null;
  return {
    title,
    notes: cleanText(input.notes, 4000),
    category,
    color: safeColor(input.color, DATA_COLOR_DEFAULT),
    location: cleanText(input.location, 160),
    allDay: !!input.allDay,
    startAt: Math.round(input.startAt),
    endAt: Math.round(input.endAt),
    recurrence,
    recurrenceEnd: recurrence === 'none' ? null : recurrenceEnd,
    reminderMinutes,
  };
}

export async function listEvents(): Promise<EventItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<EventRow>('SELECT * FROM events ORDER BY start_at ASC');
  return rows.map(mapEvent);
}

export async function getEvent(id: number): Promise<EventItem | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<EventRow>('SELECT * FROM events WHERE id = ?', id);
  return row ? mapEvent(row) : null;
}

export async function createEvent(input: EventInput): Promise<number> {
  const data = normalizeInput(input);
  const db = await getDb();
  const now = Date.now();
  const result = await db.runAsync(
    `INSERT INTO events (title, notes, category, color, location, all_day, start_at, end_at, recurrence, recurrence_end,
                         reminder_minutes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    data.title,
    data.notes,
    data.category,
    data.color,
    data.location,
    data.allDay ? 1 : 0,
    data.startAt,
    data.endAt,
    data.recurrence,
    data.recurrenceEnd,
    data.reminderMinutes,
    now,
    now,
  );
  emitDataChanged();
  return result.lastInsertRowId;
}

export async function updateEvent(id: number, input: EventInput): Promise<void> {
  const data = normalizeInput(input);
  const db = await getDb();
  const result = await db.runAsync(
    `UPDATE events
     SET title = ?, notes = ?, category = ?, color = ?, location = ?, all_day = ?, start_at = ?, end_at = ?,
         recurrence = ?, recurrence_end = ?, reminder_minutes = ?, updated_at = ?
     WHERE id = ?`,
    data.title,
    data.notes,
    data.category,
    data.color,
    data.location,
    data.allDay ? 1 : 0,
    data.startAt,
    data.endAt,
    data.recurrence,
    data.recurrenceEnd,
    data.reminderMinutes,
    Date.now(),
    id,
  );
  if (result.changes === 0) throw new Error('Event not found.');
  emitDataChanged();
}

export async function deleteEvent(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM events WHERE id = ?', id);
  emitDataChanged();
}

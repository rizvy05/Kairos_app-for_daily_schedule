import { getDb } from '@/database/db';
import type { Habit, HabitFrequency, HabitInput, HabitType } from '@/types/models';
import { emitDataChanged } from '@/stores/dataBus';
import { isValidDateKey, toDateKey } from '@/utils/date';
import { cleanText, isValidTimeString, requireText, safeColor, toBool } from '@/utils/validation';
import { DATA_COLOR_DEFAULT } from '@/theme/tokens';

interface HabitRow {
  id: number;
  name: string;
  icon: string;
  color: string;
  type: string;
  frequency: string;
  target_days: string;
  reminder_enabled: number;
  reminder_time: string | null;
  notes: string;
  archived: number;
  created_at: number;
  updated_at: number;
}

function parseDays(raw: string): number[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [0, 1, 2, 3, 4, 5, 6];
    const days = Array.from(new Set(parsed.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6 && Number.isInteger(d))));
    return days.sort((a, b) => a - b);
  } catch {
    return [0, 1, 2, 3, 4, 5, 6];
  }
}

function mapHabit(row: HabitRow): Habit {
  const frequency: HabitFrequency = row.frequency === 'weekly' ? 'weekly' : 'daily';
  const targetDays = frequency === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : parseDays(row.target_days);
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    type: row.type === 'break' ? 'break' : 'build',
    frequency,
    targetDays,
    reminderEnabled: toBool(row.reminder_enabled),
    reminderTime: row.reminder_time,
    notes: row.notes,
    archived: toBool(row.archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeInput(input: HabitInput): HabitInput & { targetDays: number[] } {
  const name = requireText(input.name, 'Habit name', 80);
  const type: HabitType = input.type === 'break' ? 'break' : 'build';
  const frequency: HabitFrequency = input.frequency === 'weekly' ? 'weekly' : 'daily';
  let targetDays = [0, 1, 2, 3, 4, 5, 6];
  if (frequency === 'weekly') {
    targetDays = Array.from(
      new Set((input.targetDays ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)),
    ).sort((a, b) => a - b);
    if (targetDays.length === 0) throw new Error('Choose at least one weekday.');
  }
  const reminderEnabled = !!input.reminderEnabled;
  const reminderTime = reminderEnabled && isValidTimeString(input.reminderTime) ? input.reminderTime : null;
  if (reminderEnabled && !reminderTime) throw new Error('Choose a reminder time.');
  return {
    name,
    icon: cleanText(input.icon, 60) || 'leaf-outline',
    color: safeColor(input.color, DATA_COLOR_DEFAULT),
    type,
    frequency,
    targetDays,
    reminderEnabled: reminderEnabled && reminderTime !== null,
    reminderTime: reminderEnabled ? reminderTime : null,
    notes: cleanText(input.notes, 1000),
  };
}

export async function listHabits(includeArchived = false): Promise<Habit[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<HabitRow>(
    `SELECT * FROM habits ${includeArchived ? '' : 'WHERE archived = 0'} ORDER BY created_at ASC, id ASC`,
  );
  return rows.map(mapHabit);
}

export async function getHabit(id: number): Promise<Habit | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<HabitRow>('SELECT * FROM habits WHERE id = ?', id);
  return row ? mapHabit(row) : null;
}

export async function createHabit(input: HabitInput): Promise<number> {
  const data = normalizeInput(input);
  const db = await getDb();
  const now = Date.now();
  const result = await db.runAsync(
    `INSERT INTO habits (name, icon, color, type, frequency, target_days, reminder_enabled, reminder_time, notes, archived,
                         created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    data.name,
    data.icon,
    data.color,
    data.type,
    data.frequency,
    JSON.stringify(data.targetDays),
    data.reminderEnabled ? 1 : 0,
    data.reminderTime,
    data.notes,
    now,
    now,
  );
  emitDataChanged();
  return result.lastInsertRowId;
}

export async function updateHabit(id: number, input: HabitInput): Promise<void> {
  const data = normalizeInput(input);
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: number }>('SELECT id FROM habits WHERE id = ?', id);
  if (!existing) throw new Error('Habit not found.');
  await db.runAsync(
    `UPDATE habits
     SET name = ?, icon = ?, color = ?, type = ?, frequency = ?, target_days = ?, reminder_enabled = ?, reminder_time = ?,
         notes = ?, updated_at = ?
     WHERE id = ?`,
    data.name,
    data.icon,
    data.color,
    data.type,
    data.frequency,
    JSON.stringify(data.targetDays),
    data.reminderEnabled ? 1 : 0,
    data.reminderTime,
    data.notes,
    Date.now(),
    id,
  );
  emitDataChanged();
}

export async function setHabitArchived(id: number, archived: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE habits SET archived = ?, updated_at = ? WHERE id = ?', archived ? 1 : 0, Date.now(), id);
  emitDataChanged();
}

export async function deleteHabit(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM habits WHERE id = ?', id);
  emitDataChanged();
}

/** Returns completed date keys grouped by habit id. */
export async function listCompletions(): Promise<Map<number, Set<string>>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ habit_id: number; date: string }>(
    'SELECT habit_id, date FROM habit_completions WHERE completed = 1',
  );
  const map = new Map<number, Set<string>>();
  for (const row of rows) {
    const set = map.get(row.habit_id) ?? new Set<string>();
    set.add(row.date);
    map.set(row.habit_id, set);
  }
  return map;
}

export async function setHabitCompletion(habitId: number, dateKey: string, completed: boolean): Promise<void> {
  if (!isValidDateKey(dateKey)) throw new Error('Invalid completion date.');
  if (dateKey > toDateKey(new Date())) throw new Error('You cannot mark future days.');
  const db = await getDb();
  if (completed) {
    await db.runAsync(
      `INSERT INTO habit_completions (habit_id, date, completed, completed_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(habit_id, date) DO UPDATE SET completed = 1, completed_at = excluded.completed_at`,
      habitId,
      dateKey,
      Date.now(),
    );
  } else {
    await db.runAsync('DELETE FROM habit_completions WHERE habit_id = ? AND date = ?', habitId, dateKey);
  }
  emitDataChanged();
}

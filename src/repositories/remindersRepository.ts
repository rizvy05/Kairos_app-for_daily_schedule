import { getDb, withTransaction } from '@/database/db';
import type { CustomReminderInput, Reminder, ReminderRepeat, ReminderSource } from '@/types/models';
import { emitDataChanged } from '@/stores/dataBus';
import { splitTimestamp } from '@/utils/date';
import { cleanText, requireText, toBool } from '@/utils/validation';

interface ReminderRow {
  id: number;
  title: string;
  body: string;
  trigger_at: number;
  repeat_rule: string;
  repeat_days: string | null;
  time_of_day: string | null;
  source_type: string;
  source_id: number | null;
  notification_id: string | null;
  enabled: number;
  created_at: number;
  updated_at: number;
}

const REPEAT_VALUES: ReminderRepeat[] = ['none', 'daily', 'weekly'];
const SOURCE_VALUES: ReminderSource[] = ['task', 'event', 'habit', 'goal', 'custom'];

function parseRepeatDays(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6))).sort(
      (a, b) => a - b,
    );
  } catch {
    return [];
  }
}

function mapReminder(row: ReminderRow): Reminder {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    triggerAt: row.trigger_at,
    repeatRule: (REPEAT_VALUES.includes(row.repeat_rule as ReminderRepeat) ? row.repeat_rule : 'none') as ReminderRepeat,
    repeatDays: parseRepeatDays(row.repeat_days),
    timeOfDay: row.time_of_day,
    sourceType: (SOURCE_VALUES.includes(row.source_type as ReminderSource) ? row.source_type : 'custom') as ReminderSource,
    sourceId: row.source_id,
    notificationId: row.notification_id,
    enabled: toBool(row.enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeCustom(input: CustomReminderInput): CustomReminderInput {
  const title = requireText(input.title, 'Reminder title', 120);
  if (!Number.isFinite(input.triggerAt)) throw new Error('Choose a valid reminder time.');
  const repeatRule: ReminderRepeat = REPEAT_VALUES.includes(input.repeatRule) ? input.repeatRule : 'none';
  let repeatDays: number[] = [];
  if (repeatRule === 'weekly') {
    repeatDays = Array.from(new Set(input.repeatDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort(
      (a, b) => a - b,
    );
    if (repeatDays.length === 0) throw new Error('Choose at least one weekday for a weekly reminder.');
  }
  return {
    title,
    body: cleanText(input.body, 500),
    triggerAt: Math.round(input.triggerAt),
    repeatRule,
    repeatDays,
  };
}

export async function listCustomReminders(): Promise<Reminder[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ReminderRow>(
    "SELECT * FROM reminders WHERE source_type = 'custom' ORDER BY trigger_at ASC, id ASC",
  );
  return rows.map(mapReminder);
}

export async function listSyncedReminders(): Promise<Reminder[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ReminderRow>(
    "SELECT * FROM reminders WHERE source_type != 'custom' ORDER BY trigger_at ASC, id ASC",
  );
  return rows.map(mapReminder);
}

export async function getCustomReminder(id: number): Promise<Reminder | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<ReminderRow>(
    "SELECT * FROM reminders WHERE id = ? AND source_type = 'custom'",
    id,
  );
  return row ? mapReminder(row) : null;
}

export async function createCustomReminder(input: CustomReminderInput, enabled = true): Promise<number> {
  const data = normalizeCustom(input);
  const db = await getDb();
  const now = Date.now();
  const timeOfDay = splitTimestamp(data.triggerAt).time;
  const result = await db.runAsync(
    `INSERT INTO reminders (title, body, trigger_at, repeat_rule, repeat_days, time_of_day, source_type, source_id,
                            notification_id, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'custom', NULL, NULL, ?, ?, ?)`,
    data.title,
    data.body,
    data.triggerAt,
    data.repeatRule,
    data.repeatRule === 'weekly' ? JSON.stringify(data.repeatDays) : null,
    timeOfDay,
    enabled ? 1 : 0,
    now,
    now,
  );
  emitDataChanged();
  return result.lastInsertRowId;
}

export async function updateCustomReminder(id: number, input: CustomReminderInput): Promise<void> {
  const data = normalizeCustom(input);
  const db = await getDb();
  const timeOfDay = splitTimestamp(data.triggerAt).time;
  const result = await db.runAsync(
    `UPDATE reminders
     SET title = ?, body = ?, trigger_at = ?, repeat_rule = ?, repeat_days = ?, time_of_day = ?, updated_at = ?
     WHERE id = ? AND source_type = 'custom'`,
    data.title,
    data.body,
    data.triggerAt,
    data.repeatRule,
    data.repeatRule === 'weekly' ? JSON.stringify(data.repeatDays) : null,
    timeOfDay,
    Date.now(),
    id,
  );
  if (result.changes === 0) throw new Error('Reminder not found.');
  emitDataChanged();
}

export async function setCustomReminderEnabled(id: number, enabled: boolean): Promise<void> {
  const db = await getDb();
  const result = await db.runAsync(
    "UPDATE reminders SET enabled = ?, updated_at = ? WHERE id = ? AND source_type = 'custom'",
    enabled ? 1 : 0,
    Date.now(),
    id,
  );
  if (result.changes === 0) throw new Error('Reminder not found.');
  emitDataChanged();
}

export async function deleteCustomReminder(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM reminders WHERE id = ? AND source_type = 'custom'", id);
  emitDataChanged();
}

// ---------- sync internals (never emit data changes, to avoid refresh loops) ----------

export interface SyncedReminderRow {
  title: string;
  body: string;
  triggerAt: number;
  sourceType: Exclude<ReminderSource, 'custom'>;
  sourceId: number | null;
  notificationId: string | null;
}

export async function replaceSyncedReminders(rows: SyncedReminderRow[]): Promise<void> {
  const now = Date.now();
  await withTransaction(async () => {
    const db = await getDb();
    await db.runAsync("DELETE FROM reminders WHERE source_type != 'custom'");
    for (const row of rows) {
      await db.runAsync(
        `INSERT INTO reminders (title, body, trigger_at, repeat_rule, repeat_days, time_of_day, source_type, source_id,
                                notification_id, enabled, created_at, updated_at)
         VALUES (?, ?, ?, 'none', NULL, ?, ?, ?, ?, 1, ?, ?)`,
        row.title,
        row.body,
        Math.round(row.triggerAt),
        splitTimestamp(row.triggerAt).time,
        row.sourceType,
        row.sourceId,
        row.notificationId,
        now,
        now,
      );
    }
  });
}

export async function setCustomReminderNotificationIds(id: number, ids: string[]): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE reminders SET notification_id = ? WHERE id = ?',
    ids.length > 0 ? ids.join(',') : null,
    id,
  );
}

export async function listAllNotificationIds(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ notification_id: string | null }>(
    'SELECT notification_id FROM reminders WHERE notification_id IS NOT NULL',
  );
  const ids: string[] = [];
  for (const row of rows) {
    if (!row.notification_id) continue;
    for (const id of row.notification_id.split(',')) {
      const trimmed = id.trim();
      if (trimmed) ids.push(trimmed);
    }
  }
  return ids;
}

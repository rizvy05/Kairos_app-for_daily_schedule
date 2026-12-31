import { getDb, resetDatabase, withTransaction } from '@/database/db';

export interface TableSpec {
  table: string;
  columns: string[];
}

/** Every user-data table in foreign-key-safe insertion order, with its explicit column list. */
export const BACKUP_TABLES: TableSpec[] = [
  {
    table: 'projects',
    columns: ['id', 'name', 'description', 'color', 'icon', 'start_date', 'deadline', 'status', 'created_at', 'updated_at'],
  },
  {
    table: 'tasks',
    columns: [
      'id', 'title', 'notes', 'priority', 'due_date', 'due_time', 'category', 'project_id', 'reminder_minutes',
      'recurrence', 'recurrence_generated', 'completed', 'completed_at', 'created_at', 'updated_at',
    ],
  },
  { table: 'subtasks', columns: ['id', 'task_id', 'title', 'completed', 'position', 'created_at'] },
  {
    table: 'events',
    columns: [
      'id', 'title', 'notes', 'category', 'color', 'location', 'all_day', 'start_at', 'end_at', 'recurrence',
      'recurrence_end', 'reminder_minutes', 'created_at', 'updated_at',
    ],
  },
  {
    table: 'reminders',
    columns: [
      'id', 'title', 'body', 'trigger_at', 'repeat_rule', 'repeat_days', 'time_of_day', 'source_type', 'source_id',
      'notification_id', 'enabled', 'created_at', 'updated_at',
    ],
  },
  {
    table: 'habits',
    columns: [
      'id', 'name', 'icon', 'color', 'type', 'frequency', 'target_days', 'reminder_enabled', 'reminder_time', 'notes',
      'archived', 'created_at', 'updated_at',
    ],
  },
  { table: 'habit_completions', columns: ['id', 'habit_id', 'date', 'completed', 'completed_at'] },
  {
    table: 'goals',
    columns: [
      'id', 'title', 'description', 'category', 'target_value', 'current_value', 'unit', 'start_date', 'deadline',
      'reminder_enabled', 'created_at', 'updated_at',
    ],
  },
  { table: 'goal_milestones', columns: ['id', 'goal_id', 'title', 'completed', 'position', 'created_at'] },
  {
    table: 'focus_sessions',
    columns: [
      'id', 'client_id', 'session_type', 'planned_seconds', 'actual_seconds', 'started_at', 'ended_at', 'task_id',
      'project_id', 'label', 'created_at',
    ],
  },
  { table: 'focus_shield_bags', columns: ['id', 'name', 'created_at', 'updated_at'] },
  { table: 'focus_shield_bag_apps', columns: ['id', 'bag_id', 'package_name', 'app_name', 'icon_uri', 'position'] },
  {
    table: 'focus_shield_sessions',
    columns: [
      'id', 'client_id', 'bag_id', 'bag_name', 'planned_seconds', 'actual_seconds', 'started_at', 'ended_at', 'status',
      'breaks_used', 'break_seconds', 'created_at',
    ],
  },
  { table: 'break_usage', columns: ['date', 'breaks_used', 'updated_at'] },
  { table: 'dashboard_preferences', columns: ['widget_id', 'position', 'visible', 'updated_at'] },
];

export type BackupTableData = Record<string, Record<string, unknown>[]>;

interface CountRow {
  table_name: string;
}

export async function dumpTables(): Promise<BackupTableData> {
  const db = await getDb();
  const data: BackupTableData = {};
  for (const spec of BACKUP_TABLES) {
    const rows = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${spec.table}`);
    data[spec.table] = rows.map((row) => ({ ...row }));
  }
  return data;
}

function toBindValue(value: unknown): string | number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return null;
}

/** Replaces the whole database with validated backup data in a single transaction. */
export async function restoreTables(data: BackupTableData): Promise<void> {
  await resetDatabase();
  await withTransaction(async () => {
    const db = await getDb();
    for (const spec of BACKUP_TABLES) {
      const rows = data[spec.table];
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
        const record = row as Record<string, unknown>;
        const columns = spec.columns.filter((column) => column in record);
        if (columns.length === 0) continue;
        const placeholders = columns.map(() => '?').join(', ');
        const values = columns.map((column) => toBindValue(record[column]));
        await db.runAsync(
          `INSERT OR REPLACE INTO ${spec.table} (${columns.join(', ')}) VALUES (${placeholders})`,
          ...values,
        );
      }
    }
  });
}

export async function getTableCounts(): Promise<Record<string, number>> {
  const db = await getDb();
  const counts: Record<string, number> = {};
  for (const spec of BACKUP_TABLES) {
    const row = await db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) AS count FROM ${spec.table}`);
    counts[spec.table] = row?.count ?? 0;
  }
  return counts;
}

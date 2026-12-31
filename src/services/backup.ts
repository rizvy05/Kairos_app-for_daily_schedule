import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { resetDatabase } from '@/database/db';
import { LATEST_SCHEMA_VERSION } from '@/database/migrations';
import { BACKUP_TABLES, dumpTables, restoreTables, type BackupTableData } from '@/repositories/backupRepository';
import { emitDataChanged } from '@/stores/dataBus';
import { emitSettingsReload } from '@/stores/settingsEvents';
import { BACKUP_SETTING_KEYS, STORAGE_KEYS, removeKeys } from './storage';
import { syncRemindersNow } from './reminderSync';

export const BACKUP_FORMAT = 'kairos-backup';
export const BACKUP_VERSION = 1;

export interface BackupPayload {
  app: 'KAIROS';
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  exportedAt: number;
  settings: Record<string, string>;
  tables: BackupTableData;
}

/** Required primitive columns per table; used to reject damaged files before touching the database. */
const REQUIRED_COLUMNS: Record<string, string[]> = {
  projects: ['id', 'name', 'color', 'status', 'created_at', 'updated_at'],
  tasks: ['id', 'title', 'priority', 'recurrence', 'completed', 'created_at', 'updated_at'],
  subtasks: ['id', 'task_id', 'title', 'completed', 'position', 'created_at'],
  events: ['id', 'title', 'color', 'all_day', 'start_at', 'end_at', 'recurrence', 'created_at', 'updated_at'],
  reminders: ['id', 'title', 'trigger_at', 'repeat_rule', 'source_type', 'enabled', 'created_at', 'updated_at'],
  habits: ['id', 'name', 'icon', 'color', 'type', 'frequency', 'target_days', 'reminder_enabled', 'archived', 'created_at', 'updated_at'],
  habit_completions: ['id', 'habit_id', 'date', 'completed'],
  goals: ['id', 'title', 'category', 'target_value', 'current_value', 'unit', 'created_at', 'updated_at'],
  goal_milestones: ['id', 'goal_id', 'title', 'completed', 'position', 'created_at'],
  focus_sessions: ['id', 'client_id', 'session_type', 'planned_seconds', 'actual_seconds', 'started_at', 'ended_at', 'created_at'],
  focus_shield_bags: ['id', 'name', 'created_at', 'updated_at'],
  focus_shield_bag_apps: ['id', 'bag_id', 'package_name', 'app_name', 'position'],
  focus_shield_sessions: ['id', 'client_id', 'bag_name', 'planned_seconds', 'actual_seconds', 'started_at', 'status', 'created_at'],
  break_usage: ['date', 'breaks_used', 'updated_at'],
  dashboard_preferences: ['widget_id', 'position', 'visible', 'updated_at'],
};

const ALLOWED_KEYS = new Set<string>(BACKUP_SETTING_KEYS);

export interface ExportResult {
  uri: string;
  fileName: string;
  counts: Record<string, number>;
}

function backupFileName(): string {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `kairos-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(
    now.getMinutes(),
  )}${pad(now.getSeconds())}.json`;
}

/** Builds a complete JSON backup and writes it to the app cache directory. */
export async function createBackupFile(): Promise<ExportResult> {
  const [tables, pairs] = await Promise.all([
    dumpTables(),
    AsyncStorage.multiGet(BACKUP_SETTING_KEYS),
  ]);
  const settings: Record<string, string> = {};
  for (const [key, value] of pairs) {
    if (value !== null && value !== undefined) settings[key] = value;
  }
  const payload: BackupPayload = {
    app: 'KAIROS',
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: LATEST_SCHEMA_VERSION,
    exportedAt: Date.now(),
    settings,
    tables,
  };
  const fileName = backupFileName();
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create({ overwrite: true });
  await file.write(JSON.stringify(payload));
  const counts: Record<string, number> = {};
  for (const spec of BACKUP_TABLES) counts[spec.table] = tables[spec.table]?.length ?? 0;
  return { uri: file.uri, fileName, counts };
}

/** Shares the backup file through the system share sheet. Returns false when sharing is unavailable. */
export async function shareBackupFile(uri: string): Promise<boolean> {
  const available = await Sharing.isAvailableAsync();
  if (!available) return false;
  await Sharing.shareAsync(uri, {
    mimeType: 'application/json',
    dialogTitle: 'Export KAIROS backup',
    UTI: 'public.json',
  });
  return true;
}

function isPrimitive(value: unknown): boolean {
  return value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/** Validates a parsed JSON value as a KAIROS backup. Throws a clear error when invalid. */
export function validateBackup(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('This file is not a KAIROS backup.');
  }
  const data = raw as Record<string, unknown>;
  if (data.format !== BACKUP_FORMAT) {
    throw new Error('This file is not a KAIROS backup.');
  }
  if (typeof data.version !== 'number' || data.version < 1 || data.version > BACKUP_VERSION) {
    throw new Error('This backup was created by an unsupported version of KAIROS.');
  }
  if (!data.tables || typeof data.tables !== 'object' || Array.isArray(data.tables)) {
    throw new Error('The backup file is missing its data tables.');
  }
  const rawTables = data.tables as Record<string, unknown>;
  const tables: BackupTableData = {};

  for (const spec of BACKUP_TABLES) {
    const rows = rawTables[spec.table];
    if (rows === undefined) {
      tables[spec.table] = [];
      continue;
    }
    if (!Array.isArray(rows)) throw new Error(`The backup table "${spec.table}" is damaged.`);
    const required = REQUIRED_COLUMNS[spec.table] ?? [];
    const allowed = new Set(spec.columns);
    const cleanRows: Record<string, unknown>[] = [];
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error(`The backup table "${spec.table}" contains an invalid row.`);
      }
      const record = row as Record<string, unknown>;
      for (const column of required) {
        if (!(column in record) || !isPrimitive(record[column])) {
          throw new Error(`The backup table "${spec.table}" is missing required data.`);
        }
      }
      const clean: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(record)) {
        if (allowed.has(key) && isPrimitive(value)) clean[key] = value;
      }
      cleanRows.push(clean);
    }
    tables[spec.table] = cleanRows;
  }

  const settings: Record<string, string> = {};
  if (data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) {
    for (const [key, value] of Object.entries(data.settings as Record<string, unknown>)) {
      if (ALLOWED_KEYS.has(key) && typeof value === 'string') {
        try {
          JSON.parse(value);
          settings[key] = value;
        } catch {
          // Skip settings whose JSON is corrupt rather than failing the restore.
        }
      }
    }
  }

  return {
    app: 'KAIROS',
    format: BACKUP_FORMAT,
    version: data.version,
    schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : LATEST_SCHEMA_VERSION,
    exportedAt: typeof data.exportedAt === 'number' ? data.exportedAt : Date.now(),
    settings,
    tables,
  };
}

/** Lets the user pick a backup file and returns its validated payload, or null when cancelled. */
export async function pickBackupFile(): Promise<{ payload: BackupPayload; fileName: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets || result.assets.length === 0) return null;
  const asset = result.assets[0];
  let text: string;
  try {
    const file = new File(asset.uri);
    text = await file.text();
  } catch {
    throw new Error('KAIROS could not read that file. Choose a JSON backup exported from KAIROS.');
  }
  if (text.length > 25 * 1024 * 1024) {
    throw new Error('That backup file is too large to restore.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON and cannot be restored.');
  }
  return { payload: validateBackup(parsed), fileName: asset.name || 'backup.json' };
}

const DEFAULT_BAGS_SQL = `
  INSERT OR IGNORE INTO focus_shield_bags (id, name, created_at, updated_at) VALUES
    (1, 'Bag 1', CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
    (2, 'Bag 2', CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
    (3, 'Bag 3', CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000);
  INSERT OR IGNORE INTO dashboard_preferences (widget_id, position, visible, updated_at) VALUES
    ('overview', 0, 1, 0), ('todayTasks', 1, 1, 0), ('upcomingEvents', 2, 1, 0), ('habits', 3, 1, 0),
    ('focus', 4, 1, 0), ('summary', 5, 1, 0), ('quickActions', 6, 1, 0);
`;

/** Replaces all app data and settings with a validated backup, then refreshes providers and reminders. */
export async function restoreBackup(payload: BackupPayload): Promise<void> {
  await restoreTables(payload.tables);
  // Re-seed required rows in case the backup omitted them.
  const { getDb } = await import('@/database/db');
  const db = await getDb();
  await db.execAsync(DEFAULT_BAGS_SQL);

  // Replace only the settings included in backups; live timer state and UI selections reset.
  await AsyncStorage.multiRemove([...BACKUP_SETTING_KEYS, STORAGE_KEYS.focusTimer, STORAGE_KEYS.shieldSelectedBag]);
  const entries = Object.entries(payload.settings);
  if (entries.length > 0) await AsyncStorage.multiSet(entries);

  emitSettingsReload();
  emitDataChanged();
  await syncRemindersNow();
}

/** Clears every database row and all persisted settings, returning KAIROS to a fresh-install state. */
export async function resetAllAppData(): Promise<void> {
  await resetDatabase();
  const keys = await AsyncStorage.getAllKeys();
  const kairosKeys = keys.filter((key) => key.startsWith('kairos.'));
  if (kairosKeys.length > 0) await AsyncStorage.multiRemove(kairosKeys);
  emitSettingsReload();
  emitDataChanged();
  await syncRemindersNow();
}

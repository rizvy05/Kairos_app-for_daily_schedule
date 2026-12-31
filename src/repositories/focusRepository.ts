import { getDb } from '@/database/db';
import type { FocusSession, FocusSessionInput, FocusSessionType } from '@/types/models';
import { emitDataChanged } from '@/stores/dataBus';

interface FocusRow {
  id: number;
  client_id: string;
  session_type: string;
  planned_seconds: number;
  actual_seconds: number;
  started_at: number;
  ended_at: number;
  task_id: number | null;
  project_id: number | null;
  label: string | null;
  created_at: number;
  task_title: string | null;
  project_name: string | null;
}

const SESSION_TYPES: FocusSessionType[] = ['pomodoro', 'short_break', 'long_break', 'custom', 'stopwatch'];

function mapSession(row: FocusRow): FocusSession {
  return {
    id: row.id,
    clientId: row.client_id,
    sessionType: (SESSION_TYPES.includes(row.session_type as FocusSessionType) ? row.session_type : 'custom') as FocusSessionType,
    plannedSeconds: row.planned_seconds,
    actualSeconds: row.actual_seconds,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    taskId: row.task_id,
    projectId: row.project_id,
    label: row.label,
    createdAt: row.created_at,
    taskTitle: row.task_title,
    projectName: row.project_name,
  };
}

/** Focus session types that count as focused work (breaks are recorded but excluded from focus totals). */
export const FOCUS_TYPES: FocusSessionType[] = ['pomodoro', 'custom', 'stopwatch'];

export async function listFocusSessions(limit = 200): Promise<FocusSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<FocusRow>(
    `SELECT f.id, f.client_id, f.session_type, f.planned_seconds, f.actual_seconds, f.started_at, f.ended_at, f.task_id,
            f.project_id, f.label, f.created_at,
            t.title AS task_title, p.name AS project_name
     FROM focus_sessions f
     LEFT JOIN tasks t ON t.id = f.task_id
     LEFT JOIN projects p ON p.id = f.project_id
     ORDER BY f.ended_at DESC, f.id DESC
     LIMIT ?`,
    limit,
  );
  return rows.map(mapSession);
}

export async function createFocusSession(input: FocusSessionInput): Promise<boolean> {
  const db = await getDb();
  const actualSeconds = Math.max(0, Math.round(input.actualSeconds));
  if (actualSeconds < 1) return false;
  const result = await db.runAsync(
    `INSERT OR IGNORE INTO focus_sessions
       (client_id, session_type, planned_seconds, actual_seconds, started_at, ended_at, task_id, project_id, label, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.clientId,
    input.sessionType,
    Math.max(0, Math.round(input.plannedSeconds)),
    actualSeconds,
    Math.round(input.startedAt),
    Math.round(input.endedAt),
    input.taskId,
    input.projectId,
    input.label,
    Date.now(),
  );
  if (result.changes > 0) emitDataChanged();
  return result.changes > 0;
}

export async function deleteFocusSession(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM focus_sessions WHERE id = ?', id);
  emitDataChanged();
}

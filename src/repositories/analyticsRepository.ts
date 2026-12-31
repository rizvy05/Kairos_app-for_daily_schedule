import { getDb } from '@/database/db';
import { addDaysToKey, fromDateKey, toDateKey } from '@/utils/date';
import { isHabitScheduledOn } from '@/utils/habits';
import { DATA_COLOR_NEUTRAL, DATA_COLOR_SHIELD } from '@/theme/tokens';

export interface DayActivity {
  dateKey: string;
  /** Focus timer sessions (pomodoro, custom, stopwatch). */
  focusSeconds: number;
  /** Completed Focus Shield sessions. */
  shieldSeconds: number;
  tasksCompleted: number;
  habitsCompleted: number;
  habitsScheduled: number;
}

export interface ProjectSlice {
  name: string;
  color: string;
  seconds: number;
}

function emptyDay(dateKey: string): DayActivity {
  return { dateKey, focusSeconds: 0, shieldSeconds: 0, tasksCompleted: 0, habitsCompleted: 0, habitsScheduled: 0 };
}

/**
 * Aggregates real activity per local calendar day. Dates are derived in SQLite with `localtime`
 * so they match the device timezone used by the rest of the app.
 */
export async function getDailyActivity(startMs: number, endMs: number): Promise<Record<string, DayActivity>> {
  const db = await getDb();
  const startKey = toDateKey(startMs);
  const endKey = toDateKey(endMs);
  const result: Record<string, DayActivity> = {};
  const ensure = (key: string): DayActivity => {
    if (!result[key]) result[key] = emptyDay(key);
    return result[key];
  };

  const [focusRows, shieldRows, taskRows, habitRows, completionRows] = await Promise.all([
    db.getAllAsync<{ day: string; secs: number }>(
      `SELECT date(ended_at / 1000, 'unixepoch', 'localtime') AS day, COALESCE(SUM(actual_seconds), 0) AS secs
       FROM focus_sessions
       WHERE session_type IN ('pomodoro', 'custom', 'stopwatch') AND ended_at >= ? AND ended_at <= ?
       GROUP BY day`,
      startMs,
      endMs,
    ),
    db.getAllAsync<{ day: string; secs: number }>(
      `SELECT date(ended_at / 1000, 'unixepoch', 'localtime') AS day, COALESCE(SUM(actual_seconds), 0) AS secs
       FROM focus_shield_sessions
       WHERE status = 'completed' AND ended_at IS NOT NULL AND ended_at >= ? AND ended_at <= ?
       GROUP BY day`,
      startMs,
      endMs,
    ),
    db.getAllAsync<{ day: string; cnt: number }>(
      `SELECT date(completed_at / 1000, 'unixepoch', 'localtime') AS day, COUNT(*) AS cnt
       FROM tasks
       WHERE completed = 1 AND completed_at IS NOT NULL AND completed_at >= ? AND completed_at <= ?
       GROUP BY day`,
      startMs,
      endMs,
    ),
    db.getAllAsync<{ id: number; frequency: string; target_days: string; created_at: number }>(
      'SELECT id, frequency, target_days, created_at FROM habits',
    ),
    db.getAllAsync<{ habit_id: number; date: string }>(
      'SELECT habit_id, date FROM habit_completions WHERE completed = 1 AND date >= ? AND date <= ?',
      startKey,
      endKey,
    ),
  ]);

  for (const row of focusRows) {
    if (row.day) ensure(row.day).focusSeconds += Number(row.secs) || 0;
  }
  for (const row of shieldRows) {
    if (row.day) ensure(row.day).shieldSeconds += Number(row.secs) || 0;
  }
  for (const row of taskRows) {
    if (row.day) ensure(row.day).tasksCompleted += Number(row.cnt) || 0;
  }

  const completed = new Set<string>();
  for (const row of completionRows) completed.add(`${row.habit_id}|${row.date}`);

  for (const habit of habitRows) {
    let targetDays: number[] = [0, 1, 2, 3, 4, 5, 6];
    try {
      const parsed: unknown = JSON.parse(habit.target_days);
      if (Array.isArray(parsed)) targetDays = parsed.filter((d): d is number => typeof d === 'number');
    } catch {
      targetDays = [0, 1, 2, 3, 4, 5, 6];
    }
    const habitLike = {
      frequency: habit.frequency === 'weekly' ? ('weekly' as const) : ('daily' as const),
      targetDays,
    };
    const createdKey = toDateKey(habit.created_at);
    let day = startKey > createdKey ? startKey : createdKey;
    let guard = 0;
    while (day <= endKey && guard < 4000) {
      if (isHabitScheduledOn(habitLike, day)) {
        const entry = ensure(day);
        entry.habitsScheduled += 1;
        if (completed.has(`${habit.id}|${day}`)) entry.habitsCompleted += 1;
      }
      day = addDaysToKey(day, 1);
      guard += 1;
    }
  }

  return result;
}

export async function getTodaySnapshot(
  dayStartMs: number,
  dayEndMs: number,
  todayKey: string,
): Promise<DayActivity> {
  const activity = await getDailyActivity(dayStartMs, dayEndMs);
  // getDailyActivity also records scheduled habits, so today exists whenever any habit is due.
  return activity[todayKey] ?? emptyDay(todayKey);
}

/** Focus time grouped by project for the donut chart, including Focus Shield as its own slice. */
export async function getProjectDistribution(startMs: number, endMs: number): Promise<ProjectSlice[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ name: string | null; color: string | null; seconds: number }>(
    `SELECT COALESCE(p.name, 'No project') AS name,
            COALESCE(p.color, ?) AS color,
            COALESCE(SUM(f.actual_seconds), 0) AS seconds
     FROM focus_sessions f
     LEFT JOIN projects p ON p.id = COALESCE(
       f.project_id,
       (SELECT t.project_id FROM tasks t WHERE t.id = f.task_id)
     )
     WHERE f.session_type IN ('pomodoro', 'custom', 'stopwatch') AND f.ended_at >= ? AND f.ended_at <= ?
     GROUP BY COALESCE(p.name, 'No project'), COALESCE(p.color, ?)
     HAVING seconds > 0
     ORDER BY seconds DESC`,
    DATA_COLOR_NEUTRAL,
    startMs,
    endMs,
    DATA_COLOR_NEUTRAL,
  );
  const slices: ProjectSlice[] = rows.map((row) => ({
    name: row.name ?? 'No project',
    color: row.color ?? DATA_COLOR_NEUTRAL,
    seconds: Number(row.seconds) || 0,
  }));

  const shield = await db.getFirstAsync<{ seconds: number | null }>(
    `SELECT COALESCE(SUM(actual_seconds), 0) AS seconds
     FROM focus_shield_sessions
     WHERE status = 'completed' AND ended_at IS NOT NULL AND ended_at >= ? AND ended_at <= ?`,
    startMs,
    endMs,
  );
  const shieldSeconds = Number(shield?.seconds ?? 0);
  if (shieldSeconds > 0) {
    slices.push({ name: 'Focus Shield', color: DATA_COLOR_SHIELD, seconds: shieldSeconds });
  }
  return slices.sort((a, b) => b.seconds - a.seconds);
}

export function dateKeyToMs(key: string): number {
  return fromDateKey(key).getTime();
}

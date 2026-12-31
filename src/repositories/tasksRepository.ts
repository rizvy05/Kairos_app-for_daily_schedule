import { getDb, withTransaction } from '@/database/db';
import type { Priority, Subtask, Task, TaskInput, TaskRecurrence } from '@/types/models';
import { emitDataChanged } from '@/stores/dataBus';
import { isValidDateKey } from '@/utils/date';
import { nextTaskDueDate } from '@/utils/recurrence';
import { cleanText, isValidTimeString, requireText, toBool } from '@/utils/validation';

interface TaskRow {
  id: number;
  title: string;
  notes: string;
  priority: string;
  due_date: string | null;
  due_time: string | null;
  category: string;
  project_id: number | null;
  reminder_minutes: number | null;
  recurrence: string;
  recurrence_generated: number;
  completed: number;
  completed_at: number | null;
  created_at: number;
  updated_at: number;
  project_name: string | null;
  project_color: string | null;
}

interface SubtaskRow {
  id: number;
  task_id: number;
  title: string;
  completed: number;
  position: number;
  created_at: number;
}

const TASK_SELECT = `
  SELECT t.id, t.title, t.notes, t.priority, t.due_date, t.due_time, t.category, t.project_id, t.reminder_minutes,
         t.recurrence, t.recurrence_generated, t.completed, t.completed_at, t.created_at, t.updated_at,
         p.name AS project_name, p.color AS project_color
  FROM tasks t
  LEFT JOIN projects p ON p.id = t.project_id
`;

const PRIORITY_VALUES: Priority[] = ['low', 'medium', 'high', 'urgent'];
const RECURRENCE_VALUES: TaskRecurrence[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly'];

interface NormalizedTask {
  title: string;
  notes: string;
  priority: Priority;
  dueDate: string | null;
  dueTime: string | null;
  category: string;
  projectId: number | null;
  reminderMinutes: number | null;
  recurrence: TaskRecurrence;
  subtasks: { title: string; completed: boolean }[];
}

function mapSubtask(row: SubtaskRow): Subtask {
  return {
    id: row.id,
    taskId: row.task_id,
    title: row.title,
    completed: toBool(row.completed),
    position: row.position,
    createdAt: row.created_at,
  };
}

function mapTask(row: TaskRow, subtasks: Subtask[]): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    priority: (PRIORITY_VALUES.includes(row.priority as Priority) ? row.priority : 'medium') as Priority,
    dueDate: row.due_date,
    dueTime: row.due_time,
    category: row.category || 'General',
    projectId: row.project_id,
    reminderMinutes: row.reminder_minutes,
    recurrence: (RECURRENCE_VALUES.includes(row.recurrence as TaskRecurrence) ? row.recurrence : 'none') as TaskRecurrence,
    recurrenceGenerated: toBool(row.recurrence_generated),
    completed: toBool(row.completed),
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    subtasks,
    projectName: row.project_name ?? null,
    projectColor: row.project_color ?? null,
  };
}

function normalizeTaskInput(input: TaskInput): NormalizedTask {
  const title = requireText(input.title, 'Task title', 160);
  const priority: Priority = PRIORITY_VALUES.includes(input.priority) ? input.priority : 'medium';
  const recurrence: TaskRecurrence = RECURRENCE_VALUES.includes(input.recurrence) ? input.recurrence : 'none';
  const dueDate = input.dueDate && isValidDateKey(input.dueDate) ? input.dueDate : null;
  const dueTime = dueDate && isValidTimeString(input.dueTime) ? input.dueTime : null;
  const reminderMinutes =
    dueDate && typeof input.reminderMinutes === 'number' && Number.isFinite(input.reminderMinutes) && input.reminderMinutes >= 0
      ? Math.round(input.reminderMinutes)
      : null;
  const subtasks = input.subtasks
    .map((item) => ({ title: cleanText(item.title, 160), completed: item.completed }))
    .filter((item) => item.title.length > 0)
    .slice(0, 50);
  return {
    title,
    notes: cleanText(input.notes, 4000),
    priority,
    dueDate,
    dueTime,
    category: cleanText(input.category, 40) || 'General',
    projectId: typeof input.projectId === 'number' ? input.projectId : null,
    reminderMinutes,
    recurrence,
    subtasks,
  };
}

async function resolveProjectId(db: Awaited<ReturnType<typeof getDb>>, projectId: number | null): Promise<number | null> {
  if (projectId === null) return null;
  const row = await db.getFirstAsync<{ id: number }>('SELECT id FROM projects WHERE id = ?', projectId);
  return row ? row.id : null;
}

async function loadSubtasksByTask(): Promise<Map<number, Subtask[]>> {
  const db = await getDb();
  const rows = await db.getAllAsync<SubtaskRow>('SELECT * FROM subtasks ORDER BY task_id ASC, position ASC, id ASC');
  const grouped = new Map<number, Subtask[]>();
  for (const row of rows) {
    const list = grouped.get(row.task_id) ?? [];
    list.push(mapSubtask(row));
    grouped.set(row.task_id, list);
  }
  return grouped;
}

export async function listTasks(): Promise<Task[]> {
  const db = await getDb();
  const [rows, subtasks] = await Promise.all([
    db.getAllAsync<TaskRow>(`${TASK_SELECT} ORDER BY t.completed ASC, t.created_at DESC`),
    loadSubtasksByTask(),
  ]);
  return rows.map((row) => mapTask(row, subtasks.get(row.id) ?? []));
}

export async function getTask(id: number): Promise<Task | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<TaskRow>(`${TASK_SELECT} WHERE t.id = ?`, id);
  if (!row) return null;
  const subtaskRows = await db.getAllAsync<SubtaskRow>(
    'SELECT * FROM subtasks WHERE task_id = ? ORDER BY position ASC, id ASC',
    id,
  );
  return mapTask(row, subtaskRows.map(mapSubtask));
}

async function insertSubtasks(taskId: number, subtasks: { title: string; completed: boolean }[], now: number): Promise<void> {
  const db = await getDb();
  for (let index = 0; index < subtasks.length; index += 1) {
    const subtask = subtasks[index];
    await db.runAsync(
      'INSERT INTO subtasks (task_id, title, completed, position, created_at) VALUES (?, ?, ?, ?, ?)',
      taskId,
      subtask.title,
      subtask.completed ? 1 : 0,
      index,
      now,
    );
  }
}

export async function createTask(input: TaskInput): Promise<number> {
  const data = normalizeTaskInput(input);
  const now = Date.now();
  return withTransaction(async () => {
    const db = await getDb();
    const projectId = await resolveProjectId(db, data.projectId);
    const result = await db.runAsync(
      `INSERT INTO tasks (title, notes, priority, due_date, due_time, category, project_id, reminder_minutes, recurrence,
                          recurrence_generated, completed, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?, ?)`,
      data.title,
      data.notes,
      data.priority,
      data.dueDate,
      data.dueTime,
      data.category,
      projectId,
      data.reminderMinutes,
      data.recurrence,
      now,
      now,
    );
    await insertSubtasks(result.lastInsertRowId, data.subtasks, now);
    return result.lastInsertRowId;
  }).then((id) => {
    emitDataChanged();
    return id;
  });
}

export async function updateTask(id: number, input: TaskInput): Promise<void> {
  const data = normalizeTaskInput(input);
  const now = Date.now();
  await withTransaction(async () => {
    const db = await getDb();
    const existing = await db.getFirstAsync<{ id: number }>('SELECT id FROM tasks WHERE id = ?', id);
    if (!existing) throw new Error('Task not found.');
    const projectId = await resolveProjectId(db, data.projectId);
    await db.runAsync(
      `UPDATE tasks
       SET title = ?, notes = ?, priority = ?, due_date = ?, due_time = ?, category = ?, project_id = ?,
           reminder_minutes = ?, recurrence = ?, updated_at = ?
       WHERE id = ?`,
      data.title,
      data.notes,
      data.priority,
      data.dueDate,
      data.dueTime,
      data.category,
      projectId,
      data.reminderMinutes,
      data.recurrence,
      now,
      id,
    );
    await db.runAsync('DELETE FROM subtasks WHERE task_id = ?', id);
    await insertSubtasks(id, data.subtasks, now);
  });
  emitDataChanged();
}

export interface CompletionResult {
  generatedTaskId: number | null;
}

/**
 * Marks a task completed/uncompleted. Completing a recurring task creates the next occurrence once
 * (tracked by recurrence_generated) and resets its subtasks.
 */
export async function setTaskCompleted(id: number, completed: boolean): Promise<CompletionResult> {
  const result = await withTransaction(async () => {
    const db = await getDb();
    const row = await db.getFirstAsync<TaskRow>(`${TASK_SELECT} WHERE t.id = ?`, id);
    if (!row) throw new Error('Task not found.');
    const task = mapTask(row, []);
    if (task.completed === completed) return { generatedTaskId: null };

    const now = Date.now();
    let generatedTaskId: number | null = null;

    if (!completed) {
      await db.runAsync('UPDATE tasks SET completed = 0, completed_at = NULL, updated_at = ? WHERE id = ?', now, id);
      return { generatedTaskId: null };
    }

    let markedGenerated = task.recurrenceGenerated;
    if (task.recurrence !== 'none' && task.dueDate && !task.recurrenceGenerated) {
      const nextDue = nextTaskDueDate(task.dueDate, task.recurrence);
      if (nextDue) {
        const insert = await db.runAsync(
          `INSERT INTO tasks (title, notes, priority, due_date, due_time, category, project_id, reminder_minutes, recurrence,
                              recurrence_generated, completed, completed_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?, ?)`,
          task.title,
          task.notes,
          task.priority,
          nextDue,
          task.dueTime,
          task.category,
          task.projectId,
          task.reminderMinutes,
          task.recurrence,
          now,
          now,
        );
        generatedTaskId = insert.lastInsertRowId;
        markedGenerated = true;
        const subtaskRows = await db.getAllAsync<SubtaskRow>(
          'SELECT * FROM subtasks WHERE task_id = ? ORDER BY position ASC, id ASC',
          id,
        );
        for (const subtask of subtaskRows) {
          await db.runAsync(
            'INSERT INTO subtasks (task_id, title, completed, position, created_at) VALUES (?, ?, 0, ?, ?)',
            generatedTaskId,
            subtask.title,
            subtask.position,
            now,
          );
        }
      }
    }

    await db.runAsync(
      'UPDATE tasks SET completed = 1, completed_at = ?, recurrence_generated = ?, updated_at = ? WHERE id = ?',
      now,
      markedGenerated ? 1 : 0,
      now,
      id,
    );
    return { generatedTaskId };
  });
  emitDataChanged();
  return result;
}

export async function deleteTask(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM tasks WHERE id = ?', id);
  emitDataChanged();
}

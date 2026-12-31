import { getDb, withTransaction } from '@/database/db';
import type { Goal, GoalCategory, GoalInput, GoalMilestone } from '@/types/models';
import { emitDataChanged } from '@/stores/dataBus';
import { isValidDateKey } from '@/utils/date';
import { cleanText, requireFinite, requireText, toBool } from '@/utils/validation';

interface GoalRow {
  id: number;
  title: string;
  description: string;
  category: string;
  target_value: number;
  current_value: number;
  unit: string;
  start_date: string | null;
  deadline: string | null;
  reminder_enabled: number;
  created_at: number;
  updated_at: number;
}

interface MilestoneRow {
  id: number;
  goal_id: number;
  title: string;
  completed: number;
  position: number;
  created_at: number;
}

const CATEGORY_VALUES: GoalCategory[] = ['personal', 'career', 'learning', 'health', 'finance', 'other'];

function mapMilestone(row: MilestoneRow): GoalMilestone {
  return {
    id: row.id,
    goalId: row.goal_id,
    title: row.title,
    completed: toBool(row.completed),
    position: row.position,
    createdAt: row.created_at,
  };
}

function mapGoal(row: GoalRow, milestones: GoalMilestone[]): Goal {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: (CATEGORY_VALUES.includes(row.category as GoalCategory) ? row.category : 'personal') as GoalCategory,
    targetValue: row.target_value,
    currentValue: row.current_value,
    unit: row.unit,
    startDate: row.start_date,
    deadline: row.deadline,
    reminderEnabled: toBool(row.reminder_enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    milestones,
  };
}

function normalizeInput(input: GoalInput): GoalInput {
  const title = requireText(input.title, 'Goal title', 120);
  const targetValue = requireFinite(input.targetValue, 'Target value');
  if (targetValue <= 0) throw new Error('The target value must be greater than zero.');
  const currentValue = requireFinite(input.currentValue, 'Current progress');
  if (currentValue < 0) throw new Error('Progress cannot be negative.');
  if (currentValue > targetValue) throw new Error('Current progress cannot exceed the target value.');
  const startDate = input.startDate && isValidDateKey(input.startDate) ? input.startDate : null;
  const deadline = input.deadline && isValidDateKey(input.deadline) ? input.deadline : null;
  if (startDate && deadline && deadline < startDate) {
    throw new Error('The deadline cannot be before the start date.');
  }
  const category: GoalCategory = CATEGORY_VALUES.includes(input.category) ? input.category : 'personal';
  const milestones = input.milestones
    .map((item) => ({ title: cleanText(item.title, 100), completed: !!item.completed }))
    .filter((item) => item.title.length > 0)
    .slice(0, 30);
  return {
    title,
    description: cleanText(input.description, 2000),
    category,
    targetValue: Math.round(targetValue * 100) / 100,
    currentValue: Math.round(currentValue * 100) / 100,
    unit: cleanText(input.unit, 12) || '%',
    startDate,
    deadline,
    reminderEnabled: !!input.reminderEnabled && deadline !== null,
    milestones,
  };
}

async function loadMilestonesByGoal(): Promise<Map<number, GoalMilestone[]>> {
  const db = await getDb();
  const rows = await db.getAllAsync<MilestoneRow>('SELECT * FROM goal_milestones ORDER BY goal_id ASC, position ASC, id ASC');
  const grouped = new Map<number, GoalMilestone[]>();
  for (const row of rows) {
    const list = grouped.get(row.goal_id) ?? [];
    list.push(mapMilestone(row));
    grouped.set(row.goal_id, list);
  }
  return grouped;
}

export async function listGoals(): Promise<Goal[]> {
  const db = await getDb();
  const [rows, milestones] = await Promise.all([
    db.getAllAsync<GoalRow>('SELECT * FROM goals ORDER BY updated_at DESC'),
    loadMilestonesByGoal(),
  ]);
  return rows.map((row) => mapGoal(row, milestones.get(row.id) ?? []));
}

export async function getGoal(id: number): Promise<Goal | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<GoalRow>('SELECT * FROM goals WHERE id = ?', id);
  if (!row) return null;
  const milestoneRows = await db.getAllAsync<MilestoneRow>(
    'SELECT * FROM goal_milestones WHERE goal_id = ? ORDER BY position ASC, id ASC',
    id,
  );
  return mapGoal(row, milestoneRows.map(mapMilestone));
}

export async function createGoal(input: GoalInput): Promise<number> {
  const data = normalizeInput(input);
  const now = Date.now();
  const id = await withTransaction(async () => {
    const db = await getDb();
    const result = await db.runAsync(
      `INSERT INTO goals (title, description, category, target_value, current_value, unit, start_date, deadline,
                          reminder_enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      data.title,
      data.description,
      data.category,
      data.targetValue,
      data.currentValue,
      data.unit,
      data.startDate,
      data.deadline,
      data.reminderEnabled ? 1 : 0,
      now,
      now,
    );
    for (let index = 0; index < data.milestones.length; index += 1) {
      const milestone = data.milestones[index];
      await db.runAsync(
        'INSERT INTO goal_milestones (goal_id, title, completed, position, created_at) VALUES (?, ?, ?, ?, ?)',
        result.lastInsertRowId,
        milestone.title,
        milestone.completed ? 1 : 0,
        index,
        now,
      );
    }
    return result.lastInsertRowId;
  });
  emitDataChanged();
  return id;
}

export async function updateGoal(id: number, input: GoalInput): Promise<void> {
  const data = normalizeInput(input);
  const now = Date.now();
  await withTransaction(async () => {
    const db = await getDb();
    const existing = await db.getFirstAsync<{ id: number }>('SELECT id FROM goals WHERE id = ?', id);
    if (!existing) throw new Error('Goal not found.');
    await db.runAsync(
      `UPDATE goals
       SET title = ?, description = ?, category = ?, target_value = ?, current_value = ?, unit = ?, start_date = ?,
           deadline = ?, reminder_enabled = ?, updated_at = ?
       WHERE id = ?`,
      data.title,
      data.description,
      data.category,
      data.targetValue,
      data.currentValue,
      data.unit,
      data.startDate,
      data.deadline,
      data.reminderEnabled ? 1 : 0,
      now,
      id,
    );
    await db.runAsync('DELETE FROM goal_milestones WHERE goal_id = ?', id);
    for (let index = 0; index < data.milestones.length; index += 1) {
      const milestone = data.milestones[index];
      await db.runAsync(
        'INSERT INTO goal_milestones (goal_id, title, completed, position, created_at) VALUES (?, ?, ?, ?, ?)',
        id,
        milestone.title,
        milestone.completed ? 1 : 0,
        index,
        now,
      );
    }
  });
  emitDataChanged();
}

export async function updateGoalProgress(id: number, currentValue: number): Promise<void> {
  if (!Number.isFinite(currentValue)) throw new Error('Enter a valid progress value.');
  await withTransaction(async () => {
    const db = await getDb();
    const row = await db.getFirstAsync<{ target_value: number }>('SELECT target_value FROM goals WHERE id = ?', id);
    if (!row) throw new Error('Goal not found.');
    const clamped = Math.max(0, Math.min(row.target_value, Math.round(currentValue * 100) / 100));
    await db.runAsync('UPDATE goals SET current_value = ?, updated_at = ? WHERE id = ?', clamped, Date.now(), id);
  });
  emitDataChanged();
}

export async function setMilestoneCompleted(milestoneId: number, completed: boolean): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ goal_id: number }>('SELECT goal_id FROM goal_milestones WHERE id = ?', milestoneId);
  if (!row) throw new Error('Milestone not found.');
  const now = Date.now();
  await db.runAsync('UPDATE goal_milestones SET completed = ? WHERE id = ?', completed ? 1 : 0, milestoneId);
  await db.runAsync('UPDATE goals SET updated_at = ? WHERE id = ?', now, row.goal_id);
  emitDataChanged();
}

export async function deleteGoal(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM goals WHERE id = ?', id);
  emitDataChanged();
}

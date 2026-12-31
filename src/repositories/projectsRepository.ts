import { getDb } from '@/database/db';
import type { ProjectInput, ProjectStatus, ProjectSummary } from '@/types/models';
import { emitDataChanged } from '@/stores/dataBus';
import { isValidDateKey } from '@/utils/date';
import { cleanText, requireText, safeColor } from '@/utils/validation';
import { DATA_COLOR_DEFAULT } from '@/theme/tokens';

interface ProjectRow {
  id: number;
  name: string;
  description: string;
  color: string;
  icon: string;
  start_date: string | null;
  deadline: string | null;
  status: string;
  created_at: number;
  updated_at: number;
  total_tasks?: number | null;
  completed_tasks?: number | null;
}

const PROJECT_SELECT = `
  SELECT p.id, p.name, p.description, p.color, p.icon, p.start_date, p.deadline, p.status, p.created_at, p.updated_at,
    COUNT(t.id) AS total_tasks,
    COALESCE(SUM(CASE WHEN t.completed = 1 THEN 1 ELSE 0 END), 0) AS completed_tasks
  FROM projects p
  LEFT JOIN tasks t ON t.project_id = p.id
`;

function mapProject(row: ProjectRow): ProjectSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    color: row.color,
    icon: row.icon,
    startDate: row.start_date,
    deadline: row.deadline,
    status: row.status === 'completed' ? 'completed' : 'active',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    totalTasks: Number(row.total_tasks ?? 0),
    completedTasks: Number(row.completed_tasks ?? 0),
  };
}

function normalizeInput(input: ProjectInput): ProjectInput {
  const name = requireText(input.name, 'Project name', 100);
  const startDate = input.startDate && isValidDateKey(input.startDate) ? input.startDate : null;
  const deadline = input.deadline && isValidDateKey(input.deadline) ? input.deadline : null;
  if (startDate && deadline && deadline < startDate) {
    throw new Error('The deadline cannot be before the start date.');
  }
  const status: ProjectStatus = input.status === 'completed' ? 'completed' : 'active';
  return {
    name,
    description: cleanText(input.description, 2000),
    color: safeColor(input.color, DATA_COLOR_DEFAULT),
    icon: cleanText(input.icon, 60) || 'folder-outline',
    startDate,
    deadline,
    status,
  };
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ProjectRow>(
    `${PROJECT_SELECT}
     GROUP BY p.id
     ORDER BY CASE WHEN p.status = 'active' THEN 0 ELSE 1 END,
              CASE WHEN p.deadline IS NULL THEN 1 ELSE 0 END,
              p.deadline ASC,
              p.created_at DESC`,
  );
  return rows.map(mapProject);
}

export async function getProject(id: number): Promise<ProjectSummary | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<ProjectRow>(`${PROJECT_SELECT} WHERE p.id = ? GROUP BY p.id`, id);
  return row ? mapProject(row) : null;
}

export async function createProject(input: ProjectInput): Promise<number> {
  const db = await getDb();
  const data = normalizeInput(input);
  const now = Date.now();
  const result = await db.runAsync(
    `INSERT INTO projects (name, description, color, icon, start_date, deadline, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    data.name,
    data.description,
    data.color,
    data.icon,
    data.startDate,
    data.deadline,
    data.status,
    now,
    now,
  );
  emitDataChanged();
  return result.lastInsertRowId;
}

export async function updateProject(id: number, input: ProjectInput): Promise<void> {
  const db = await getDb();
  const data = normalizeInput(input);
  const result = await db.runAsync(
    `UPDATE projects
     SET name = ?, description = ?, color = ?, icon = ?, start_date = ?, deadline = ?, status = ?, updated_at = ?
     WHERE id = ?`,
    data.name,
    data.description,
    data.color,
    data.icon,
    data.startDate,
    data.deadline,
    data.status,
    Date.now(),
    id,
  );
  if (result.changes === 0) throw new Error('Project not found.');
  emitDataChanged();
}

export async function setProjectStatus(id: number, status: ProjectStatus): Promise<void> {
  const db = await getDb();
  const result = await db.runAsync('UPDATE projects SET status = ?, updated_at = ? WHERE id = ?', status, Date.now(), id);
  if (result.changes === 0) throw new Error('Project not found.');
  emitDataChanged();
}

export async function deleteProject(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM projects WHERE id = ?', id);
  emitDataChanged();
}

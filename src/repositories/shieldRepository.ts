import { getDb, withTransaction } from '@/database/db';
import type { BreakUsage, ShieldBag, ShieldBagInput, ShieldSession, ShieldSessionStatus } from '@/types/models';
import { emitDataChanged } from '@/stores/dataBus';
import { MAX_BAG_APPS } from '@/types/shield';
import { cleanText, requireText } from '@/utils/validation';

interface BagRow {
  id: number;
  name: string;
  created_at: number;
  updated_at: number;
}

interface BagAppRow {
  id: number;
  bag_id: number;
  package_name: string;
  app_name: string;
  icon_uri: string | null;
  position: number;
}

interface ShieldSessionRow {
  id: number;
  client_id: string;
  bag_id: number | null;
  bag_name: string;
  planned_seconds: number;
  actual_seconds: number;
  started_at: number;
  ended_at: number | null;
  status: string;
  breaks_used: number;
  break_seconds: number;
  created_at: number;
}

function mapSession(row: ShieldSessionRow): ShieldSession {
  const status: ShieldSessionStatus =
    row.status === 'completed' ? 'completed' : row.status === 'cancelled' ? 'cancelled' : 'active';
  return {
    id: row.id,
    clientId: row.client_id,
    bagId: row.bag_id,
    bagName: row.bag_name,
    plannedSeconds: row.planned_seconds,
    actualSeconds: row.actual_seconds,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    status,
    breaksUsed: row.breaks_used,
    breakSeconds: row.break_seconds,
    createdAt: row.created_at,
  };
}

export async function listBags(): Promise<ShieldBag[]> {
  const db = await getDb();
  const [bags, apps] = await Promise.all([
    db.getAllAsync<BagRow>('SELECT * FROM focus_shield_bags ORDER BY id ASC'),
    db.getAllAsync<BagAppRow>('SELECT * FROM focus_shield_bag_apps ORDER BY bag_id ASC, position ASC, id ASC'),
  ]);
  return bags.map((bag) => ({
    id: bag.id,
    name: bag.name,
    createdAt: bag.created_at,
    updatedAt: bag.updated_at,
    apps: apps
      .filter((app) => app.bag_id === bag.id)
      .map((app) => ({
        id: app.id,
        bagId: app.bag_id,
        packageName: app.package_name,
        appName: app.app_name,
        iconUri: app.icon_uri,
        position: app.position,
      })),
  }));
}

export async function getBag(id: number): Promise<ShieldBag | null> {
  const bags = await listBags();
  return bags.find((bag) => bag.id === id) ?? null;
}

export async function saveBag(id: number, input: ShieldBagInput): Promise<void> {
  const name = requireText(input.name, 'Bag name', 30);
  const unique = new Map<string, { packageName: string; appName: string; iconUri: string | null }>();
  for (const app of input.apps) {
    const packageName = cleanText(app.packageName, 200);
    if (!packageName || unique.has(packageName)) continue;
    unique.set(packageName, {
      packageName,
      appName: cleanText(app.appName, 120) || packageName,
      iconUri: app.iconUri,
    });
  }
  const apps = Array.from(unique.values());
  if (apps.length > MAX_BAG_APPS) throw new Error(`A bag can hold at most ${MAX_BAG_APPS} apps.`);

  await withTransaction(async () => {
    const db = await getDb();
    const result = await db.runAsync(
      'UPDATE focus_shield_bags SET name = ?, updated_at = ? WHERE id = ?',
      name,
      Date.now(),
      id,
    );
    if (result.changes === 0) throw new Error('Bag not found.');
    await db.runAsync('DELETE FROM focus_shield_bag_apps WHERE bag_id = ?', id);
    for (let index = 0; index < apps.length; index += 1) {
      const app = apps[index];
      await db.runAsync(
        'INSERT INTO focus_shield_bag_apps (bag_id, package_name, app_name, icon_uri, position) VALUES (?, ?, ?, ?, ?)',
        id,
        app.packageName,
        app.appName,
        app.iconUri,
        index,
      );
    }
  });
  emitDataChanged();
}

export async function startShieldSession(input: {
  clientId: string;
  bagId: number | null;
  bagName: string;
  plannedSeconds: number;
  startedAt: number;
}): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await withTransaction(async () => {
    // Any stale active rows from a previous session are marked cancelled before the new session starts.
    await db.runAsync(
      "UPDATE focus_shield_sessions SET status = 'cancelled', ended_at = ?, actual_seconds = MAX(0, (? - started_at) / 1000) WHERE status = 'active' AND client_id != ?",
      now,
      now,
      input.clientId,
    );
    await db.runAsync(
      `INSERT OR IGNORE INTO focus_shield_sessions
         (client_id, bag_id, bag_name, planned_seconds, actual_seconds, started_at, ended_at, status, breaks_used, break_seconds, created_at)
       VALUES (?, ?, ?, ?, 0, ?, NULL, 'active', 0, 0, ?)`,
      input.clientId,
      input.bagId,
      input.bagName,
      Math.round(input.plannedSeconds),
      Math.round(input.startedAt),
      now,
    );
  });
  emitDataChanged();
}

/** Marks any lingering active sessions as cancelled (used when native state is idle). */
export async function cancelStaleShieldSessions(): Promise<void> {
  const db = await getDb();
  const result = await db.runAsync(
    "UPDATE focus_shield_sessions SET status = 'cancelled', ended_at = ? WHERE status = 'active'",
    Date.now(),
  );
  if (result.changes > 0) emitDataChanged();
}

export async function completeShieldSession(input: {
  clientId: string;
  bagId: number | null;
  bagName: string;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: number;
  endedAt: number;
  breaksUsed: number;
  breakSeconds: number;
}): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO focus_shield_sessions
       (client_id, bag_id, bag_name, planned_seconds, actual_seconds, started_at, ended_at, status, breaks_used, break_seconds, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?)
     ON CONFLICT(client_id) DO UPDATE SET
       status = 'completed', actual_seconds = excluded.actual_seconds, ended_at = excluded.ended_at,
       breaks_used = excluded.breaks_used, break_seconds = excluded.break_seconds, planned_seconds = excluded.planned_seconds`,
    input.clientId,
    input.bagId,
    input.bagName,
    Math.max(0, Math.round(input.plannedSeconds)),
    Math.max(0, Math.round(input.actualSeconds)),
    Math.round(input.startedAt),
    Math.round(input.endedAt),
    Math.max(0, Math.round(input.breaksUsed)),
    Math.max(0, Math.round(input.breakSeconds)),
    Date.now(),
  );
  emitDataChanged();
}

export async function listShieldSessions(limit = 150): Promise<ShieldSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ShieldSessionRow>(
    'SELECT * FROM focus_shield_sessions ORDER BY COALESCE(ended_at, started_at) DESC, id DESC LIMIT ?',
    limit,
  );
  return rows.map(mapSession);
}

export async function getBreakUsage(dateKey: string): Promise<BreakUsage> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ date: string; breaks_used: number; updated_at: number }>(
    'SELECT * FROM break_usage WHERE date = ?',
    dateKey,
  );
  return {
    date: dateKey,
    breaksUsed: row ? row.breaks_used : 0,
    updatedAt: row ? row.updated_at : 0,
  };
}

/** Mirrors the native break counter for the given local calendar day. */
export async function recordBreakUsage(dateKey: string, breaksUsed: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO break_usage (date, breaks_used, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET breaks_used = excluded.breaks_used, updated_at = excluded.updated_at`,
    dateKey,
    Math.max(0, Math.round(breaksUsed)),
    Date.now(),
  );
}

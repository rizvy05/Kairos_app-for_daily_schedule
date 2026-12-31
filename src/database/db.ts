import * as SQLite from 'expo-sqlite';
import { MIGRATIONS } from './migrations';

export const DATABASE_NAME = 'kairos.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function openAndMigrate(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await runMigrations(db);
  return db;
}

async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  let currentVersion = row?.user_version ?? 0;

  for (const migration of MIGRATIONS) {
    if (migration.version <= currentVersion) continue;
    await db.withTransactionAsync(async () => {
      await db.execAsync(migration.statements);
      await db.execAsync(`PRAGMA user_version = ${migration.version};`);
    });
    currentVersion = migration.version;
  }

  // PRAGMA foreign_keys can be reset by opening a fresh connection; enforce it every time.
  await db.execAsync('PRAGMA foreign_keys = ON;');
}

/** Returns the single shared SQLite connection, initializing schema and migrations on first use. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = openAndMigrate().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

/** Runs a set of statements atomically on the shared connection. */
export async function withTransaction<T>(task: () => Promise<T>): Promise<T> {
  const db = await getDb();
  let result: T | undefined;
  let failed = false;
  let failure: unknown;
  await db.withTransactionAsync(async () => {
    try {
      result = await task();
    } catch (error) {
      failed = true;
      failure = error;
      throw error;
    }
  });
  if (failed) throw failure;
  return result as T;
}

/** Closes and deletes the database, then recreates an empty migrated schema. */
export async function resetDatabase(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      await db.closeAsync();
    } catch {
      // Ignore close issues; deletion below is authoritative.
    }
    dbPromise = null;
  }
  try {
    await SQLite.deleteDatabaseAsync(DATABASE_NAME);
  } catch {
    // If the file is already gone there is nothing to delete.
  }
  await getDb();
}

/** Ensures the database is initialized; used at app start to surface migration errors early. */
export async function initializeDatabase(): Promise<void> {
  await getDb();
}

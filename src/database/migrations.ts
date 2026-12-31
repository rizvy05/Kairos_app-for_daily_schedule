export interface Migration {
  version: number;
  statements: string;
}

/**
 * Ordered schema migrations. The applied version is tracked with SQLite's `PRAGMA user_version`.
 * Never edit a shipped migration; append a new version to evolve the schema.
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    statements: `
      CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#8875D8',
        icon TEXT NOT NULL DEFAULT 'folder-outline',
        start_date TEXT,
        deadline TEXT,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
        due_date TEXT,
        due_time TEXT,
        category TEXT NOT NULL DEFAULT 'General',
        project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
        reminder_minutes INTEGER,
        recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekdays', 'weekly', 'monthly')),
        recurrence_generated INTEGER NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0,
        completed_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
      CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(completed);
      CREATE INDEX IF NOT EXISTS idx_tasks_completed_at ON tasks(completed_at);

      CREATE TABLE IF NOT EXISTS subtasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        position INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_subtasks_task_id ON subtasks(task_id);

      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'personal',
        color TEXT NOT NULL DEFAULT '#8875D8',
        location TEXT NOT NULL DEFAULT '',
        all_day INTEGER NOT NULL DEFAULT 0,
        start_at INTEGER NOT NULL,
        end_at INTEGER NOT NULL,
        recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly', 'yearly')),
        recurrence_end TEXT,
        reminder_minutes INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_events_start_at ON events(start_at);

      CREATE TABLE IF NOT EXISTS reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        trigger_at INTEGER NOT NULL,
        repeat_rule TEXT NOT NULL DEFAULT 'none' CHECK (repeat_rule IN ('none', 'daily', 'weekly')),
        repeat_days TEXT,
        time_of_day TEXT,
        source_type TEXT NOT NULL CHECK (source_type IN ('task', 'event', 'habit', 'goal', 'custom')),
        source_id INTEGER,
        notification_id TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_reminders_trigger_at ON reminders(trigger_at);
      CREATE INDEX IF NOT EXISTS idx_reminders_source ON reminders(source_type, source_id);

      CREATE TABLE IF NOT EXISTS habits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT 'leaf-outline',
        color TEXT NOT NULL DEFAULT '#8875D8',
        type TEXT NOT NULL DEFAULT 'build' CHECK (type IN ('build', 'break')),
        frequency TEXT NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily', 'weekly')),
        target_days TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
        reminder_enabled INTEGER NOT NULL DEFAULT 0,
        reminder_time TEXT,
        notes TEXT NOT NULL DEFAULT '',
        archived INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS habit_completions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 1,
        completed_at INTEGER,
        UNIQUE (habit_id, date)
      );
      CREATE INDEX IF NOT EXISTS idx_habit_completions_date ON habit_completions(date);

      CREATE TABLE IF NOT EXISTS goals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'personal',
        target_value REAL NOT NULL DEFAULT 100,
        current_value REAL NOT NULL DEFAULT 0,
        unit TEXT NOT NULL DEFAULT '%',
        start_date TEXT,
        deadline TEXT,
        reminder_enabled INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS goal_milestones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        position INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_goal_milestones_goal_id ON goal_milestones(goal_id);

      CREATE TABLE IF NOT EXISTS focus_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id TEXT NOT NULL UNIQUE,
        session_type TEXT NOT NULL CHECK (session_type IN ('pomodoro', 'short_break', 'long_break', 'custom', 'stopwatch')),
        planned_seconds INTEGER NOT NULL,
        actual_seconds INTEGER NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER NOT NULL,
        task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
        project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
        label TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_focus_sessions_ended_at ON focus_sessions(ended_at);

      CREATE TABLE IF NOT EXISTS focus_shield_bags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS focus_shield_bag_apps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bag_id INTEGER NOT NULL REFERENCES focus_shield_bags(id) ON DELETE CASCADE,
        package_name TEXT NOT NULL,
        app_name TEXT NOT NULL,
        icon_uri TEXT,
        position INTEGER NOT NULL DEFAULT 0,
        UNIQUE (bag_id, package_name)
      );
      CREATE INDEX IF NOT EXISTS idx_shield_bag_apps_bag_id ON focus_shield_bag_apps(bag_id);

      CREATE TABLE IF NOT EXISTS focus_shield_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id TEXT NOT NULL UNIQUE,
        bag_id INTEGER REFERENCES focus_shield_bags(id) ON DELETE SET NULL,
        bag_name TEXT NOT NULL,
        planned_seconds INTEGER NOT NULL,
        actual_seconds INTEGER NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        status TEXT NOT NULL CHECK (status IN ('active', 'completed', 'cancelled')),
        breaks_used INTEGER NOT NULL DEFAULT 0,
        break_seconds INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_focus_shield_sessions_ended_at ON focus_shield_sessions(ended_at);

      CREATE TABLE IF NOT EXISTS break_usage (
        date TEXT PRIMARY KEY,
        breaks_used INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dashboard_preferences (
        widget_id TEXT PRIMARY KEY,
        position INTEGER NOT NULL,
        visible INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL
      );

      INSERT OR IGNORE INTO focus_shield_bags (id, name, created_at, updated_at) VALUES
        (1, 'Bag 1', strftime('%s','now') * 1000, strftime('%s','now') * 1000),
        (2, 'Bag 2', strftime('%s','now') * 1000, strftime('%s','now') * 1000),
        (3, 'Bag 3', strftime('%s','now') * 1000, strftime('%s','now') * 1000);

      INSERT OR IGNORE INTO dashboard_preferences (widget_id, position, visible, updated_at) VALUES
        ('overview', 0, 1, 0),
        ('todayTasks', 1, 1, 0),
        ('upcomingEvents', 2, 1, 0),
        ('habits', 3, 1, 0),
        ('focus', 4, 1, 0),
        ('summary', 5, 1, 0),
        ('quickActions', 6, 1, 0);
    `,
  },
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 1;

// Core domain models for KAIROS. All timestamps are epoch milliseconds (UTC);
// date keys are local calendar days formatted as YYYY-MM-DD; times are local HH:mm.

export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskRecurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
export type EventRecurrence = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
export type HabitFrequency = 'daily' | 'weekly';
export type HabitType = 'build' | 'break';
export type GoalCategory = 'personal' | 'career' | 'learning' | 'health' | 'finance' | 'other';
export type ProjectStatus = 'active' | 'completed';
export type ReminderSource = 'task' | 'event' | 'habit' | 'goal' | 'custom';
export type ReminderRepeat = 'none' | 'daily' | 'weekly';
export type FocusSessionType = 'pomodoro' | 'short_break' | 'long_break' | 'custom' | 'stopwatch';
export type ShieldSessionStatus = 'active' | 'completed' | 'cancelled';
export type EventCategory = 'work' | 'study' | 'personal' | 'health' | 'social' | 'other';

export interface Project {
  id: number;
  name: string;
  description: string;
  color: string;
  icon: string;
  startDate: string | null;
  deadline: string | null;
  status: ProjectStatus;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectInput {
  name: string;
  description: string;
  color: string;
  icon: string;
  startDate: string | null;
  deadline: string | null;
  status: ProjectStatus;
}

export interface ProjectSummary extends Project {
  totalTasks: number;
  completedTasks: number;
}

export interface Subtask {
  id: number;
  taskId: number;
  title: string;
  completed: boolean;
  position: number;
  createdAt: number;
}

export interface SubtaskInput {
  id?: number;
  title: string;
  completed: boolean;
}

export interface Task {
  id: number;
  title: string;
  notes: string;
  priority: Priority;
  dueDate: string | null;
  dueTime: string | null;
  category: string;
  projectId: number | null;
  reminderMinutes: number | null;
  recurrence: TaskRecurrence;
  recurrenceGenerated: boolean;
  completed: boolean;
  completedAt: number | null;
  createdAt: number;
  updatedAt: number;
  subtasks: Subtask[];
  projectName: string | null;
  projectColor: string | null;
}

export interface TaskInput {
  title: string;
  notes: string;
  priority: Priority;
  dueDate: string | null;
  dueTime: string | null;
  category: string;
  projectId: number | null;
  reminderMinutes: number | null;
  recurrence: TaskRecurrence;
  subtasks: SubtaskInput[];
}

export interface EventItem {
  id: number;
  title: string;
  notes: string;
  category: EventCategory;
  color: string;
  location: string;
  allDay: boolean;
  startAt: number;
  endAt: number;
  recurrence: EventRecurrence;
  recurrenceEnd: string | null;
  reminderMinutes: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface EventInput {
  title: string;
  notes: string;
  category: EventCategory;
  color: string;
  location: string;
  allDay: boolean;
  startAt: number;
  endAt: number;
  recurrence: EventRecurrence;
  recurrenceEnd: string | null;
  reminderMinutes: number | null;
}

export interface EventOccurrence {
  event: EventItem;
  occurrenceStart: number;
  occurrenceEnd: number;
  isRecurring: boolean;
}

export interface Reminder {
  id: number;
  title: string;
  body: string;
  triggerAt: number;
  repeatRule: ReminderRepeat;
  repeatDays: number[];
  timeOfDay: string | null;
  sourceType: ReminderSource;
  sourceId: number | null;
  notificationId: string | null;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CustomReminderInput {
  title: string;
  body: string;
  triggerAt: number;
  repeatRule: ReminderRepeat;
  repeatDays: number[];
}

export interface Habit {
  id: number;
  name: string;
  icon: string;
  color: string;
  type: HabitType;
  frequency: HabitFrequency;
  targetDays: number[];
  reminderEnabled: boolean;
  reminderTime: string | null;
  notes: string;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface HabitInput {
  name: string;
  icon: string;
  color: string;
  type: HabitType;
  frequency: HabitFrequency;
  targetDays: number[];
  reminderEnabled: boolean;
  reminderTime: string | null;
  notes: string;
}

export interface HabitCompletion {
  id: number;
  habitId: number;
  date: string;
  completed: boolean;
  completedAt: number | null;
}

export interface Goal {
  id: number;
  title: string;
  description: string;
  category: GoalCategory;
  targetValue: number;
  currentValue: number;
  unit: string;
  startDate: string | null;
  deadline: string | null;
  reminderEnabled: boolean;
  createdAt: number;
  updatedAt: number;
  milestones: GoalMilestone[];
}

export interface GoalMilestone {
  id: number;
  goalId: number;
  title: string;
  completed: boolean;
  position: number;
  createdAt: number;
}

export interface GoalInput {
  title: string;
  description: string;
  category: GoalCategory;
  targetValue: number;
  currentValue: number;
  unit: string;
  startDate: string | null;
  deadline: string | null;
  reminderEnabled: boolean;
  milestones: { id?: number; title: string; completed: boolean }[];
}

export interface FocusSession {
  id: number;
  clientId: string;
  sessionType: FocusSessionType;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: number;
  endedAt: number;
  taskId: number | null;
  projectId: number | null;
  label: string | null;
  createdAt: number;
  taskTitle?: string | null;
  projectName?: string | null;
}

export interface FocusSessionInput {
  clientId: string;
  sessionType: FocusSessionType;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: number;
  endedAt: number;
  taskId: number | null;
  projectId: number | null;
  label: string | null;
}

export interface ShieldBag {
  id: number;
  name: string;
  createdAt: number;
  updatedAt: number;
  apps: ShieldApp[];
}

export interface ShieldApp {
  id: number;
  bagId: number;
  packageName: string;
  appName: string;
  iconUri: string | null;
  position: number;
}

export interface ShieldBagInput {
  name: string;
  apps: { packageName: string; appName: string; iconUri: string | null }[];
}

export interface ShieldSession {
  id: number;
  clientId: string;
  bagId: number | null;
  bagName: string;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: number;
  endedAt: number | null;
  status: ShieldSessionStatus;
  breaksUsed: number;
  breakSeconds: number;
  createdAt: number;
}

export interface ShieldSessionInput {
  clientId: string;
  bagId: number | null;
  bagName: string;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: number;
  endedAt: number;
  breaksUsed: number;
  breakSeconds: number;
}

export interface BreakUsage {
  date: string;
  breaksUsed: number;
  updatedAt: number;
}

export type WidgetId =
  | 'overview'
  | 'todayTasks'
  | 'upcomingEvents'
  | 'habits'
  | 'focus'
  | 'summary'
  | 'quickActions';

export interface WidgetPreference {
  widgetId: WidgetId;
  position: number;
  visible: boolean;
}

export interface DateWindow {
  startMs: number;
  endMs: number;
}

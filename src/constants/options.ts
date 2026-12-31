import { Ionicons } from '@expo/vector-icons';
import type { EventCategory, EventRecurrence, GoalCategory, HabitType, Priority, ProjectStatus, ReminderRepeat, TaskRecurrence } from '@/types/models';
import { STATUS_COLORS } from '@/theme/tokens';

export type IconName = keyof typeof Ionicons.glyphMap;

export function asIconName(name: string | null | undefined, fallback: IconName = 'ellipse-outline'): IconName {
  if (name && name in Ionicons.glyphMap) return name as IconName;
  return fallback;
}

export const PRIORITIES: { value: Priority; label: string; color: string; rank: number }[] = [
  { value: 'urgent', label: 'Urgent', color: STATUS_COLORS.priorityUrgent, rank: 4 },
  { value: 'high', label: 'High', color: STATUS_COLORS.priorityHigh, rank: 3 },
  { value: 'medium', label: 'Medium', color: STATUS_COLORS.priorityMedium, rank: 2 },
  { value: 'low', label: 'Low', color: STATUS_COLORS.priorityLow, rank: 1 },
];

export function priorityMeta(priority: Priority): { label: string; color: string; rank: number } {
  return PRIORITIES.find((item) => item.value === priority) ?? PRIORITIES[2];
}

export const TASK_CATEGORIES = ['General', 'Work', 'Study', 'Personal', 'Health', 'Errands', 'Finance'];

export const EVENT_CATEGORIES: { value: EventCategory; label: string; color: string; icon: IconName }[] = [
  { value: 'work', label: 'Work', color: STATUS_COLORS.eventWork, icon: 'briefcase-outline' },
  { value: 'study', label: 'Study', color: STATUS_COLORS.eventStudy, icon: 'school-outline' },
  { value: 'personal', label: 'Personal', color: STATUS_COLORS.eventPersonal, icon: 'home-outline' },
  { value: 'health', label: 'Health', color: STATUS_COLORS.eventHealth, icon: 'fitness-outline' },
  { value: 'social', label: 'Social', color: STATUS_COLORS.eventSocial, icon: 'people-outline' },
  { value: 'other', label: 'Other', color: STATUS_COLORS.eventOther, icon: 'ellipsis-horizontal-circle-outline' },
];

export function eventCategoryMeta(category: EventCategory): { label: string; color: string; icon: IconName } {
  return EVENT_CATEGORIES.find((item) => item.value === category) ?? EVENT_CATEGORIES[5];
}

export const TASK_RECURRENCES: { value: TaskRecurrence; label: string }[] = [
  { value: 'none', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

export const EVENT_RECURRENCES: { value: EventRecurrence; label: string }[] = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

export const TASK_RECURRENCE_LABEL: Record<TaskRecurrence, string> = {
  none: '',
  daily: 'Daily',
  weekdays: 'Weekdays',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

export const EVENT_RECURRENCE_LABEL: Record<EventRecurrence, string> = {
  none: '',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

export const REMINDER_OFFSETS: { value: number | null; label: string }[] = [
  { value: null, label: 'No reminder' },
  { value: 0, label: 'At time' },
  { value: 10, label: '10 min before' },
  { value: 30, label: '30 min before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
];

export function reminderOffsetLabel(minutes: number | null): string {
  if (minutes === null) return 'No reminder';
  const found = REMINDER_OFFSETS.find((item) => item.value === minutes);
  if (found) return found.label;
  if (minutes % 1440 === 0) return `${minutes / 1440} day${minutes / 1440 > 1 ? 's' : ''} before`;
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes / 60 > 1 ? 's' : ''} before`;
  return `${minutes} min before`;
}

export const GOAL_CATEGORIES: { value: GoalCategory; label: string; icon: IconName; color: string }[] = [
  { value: 'personal', label: 'Personal', icon: 'sparkles-outline', color: STATUS_COLORS.eventStudy },
  { value: 'career', label: 'Career', icon: 'briefcase-outline', color: STATUS_COLORS.eventWork },
  { value: 'learning', label: 'Learning', icon: 'book-outline', color: STATUS_COLORS.priorityMedium },
  { value: 'health', label: 'Health', icon: 'fitness-outline', color: STATUS_COLORS.eventHealth },
  { value: 'finance', label: 'Finance', icon: 'wallet-outline', color: STATUS_COLORS.eventPersonal },
  { value: 'other', label: 'Other', icon: 'flag-outline', color: STATUS_COLORS.eventOther },
];

export function goalCategoryMeta(category: GoalCategory): { label: string; icon: IconName; color: string } {
  return GOAL_CATEGORIES.find((item) => item.value === category) ?? GOAL_CATEGORIES[0];
}

export const PROJECT_ICONS: IconName[] = [
  'folder-outline',
  'briefcase-outline',
  'book-outline',
  'school-outline',
  'fitness-outline',
  'airplane-outline',
  'code-slash-outline',
  'heart-outline',
  'home-outline',
  'cart-outline',
  'musical-notes-outline',
  'brush-outline',
  'flask-outline',
  'rocket-outline',
  'wallet-outline',
  'people-outline',
  'camera-outline',
  'game-controller-outline',
  'leaf-outline',
  'trophy-outline',
];

export const HABIT_ICONS: IconName[] = [
  'leaf-outline',
  'water-outline',
  'walk-outline',
  'barbell-outline',
  'book-outline',
  'moon-outline',
  'sunny-outline',
  'journal-outline',
  'bed-outline',
  'nutrition-outline',
  'code-slash-outline',
  'musical-notes-outline',
  'heart-outline',
  'flower-outline',
  'bicycle-outline',
  'alarm-outline',
];

export const HABIT_DAYS: { value: number; label: string }[] = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
];

export const HABIT_TYPE_META: Record<HabitType, { label: string; hint: string; icon: IconName }> = {
  build: { label: 'Build a habit', hint: 'Do it consistently', icon: 'trending-up-outline' },
  break: { label: 'Break a habit', hint: 'Stay free from it', icon: 'shield-checkmark-outline' },
};

export const REMINDER_REPEATS: { value: ReminderRepeat; label: string }[] = [
  { value: 'none', label: 'Once' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
];

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  active: 'Active',
  completed: 'Completed',
};

export const FOCUS_MODE_LABEL: Record<string, string> = {
  pomodoro: 'Pomodoro',
  short_break: 'Short Break',
  long_break: 'Long Break',
  custom: 'Custom Timer',
  stopwatch: 'Stopwatch',
  shield: 'Focus Shield',
};

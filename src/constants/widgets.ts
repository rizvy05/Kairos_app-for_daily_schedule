import type { IconName } from './options';
import type { WidgetId, WidgetPreference } from '@/types/models';

export interface WidgetMeta {
  id: WidgetId;
  label: string;
  description: string;
  icon: IconName;
}

export const WIDGET_META: WidgetMeta[] = [
  { id: 'overview', label: 'Daily overview', description: 'Today’s progress, focus and habit completion', icon: 'pie-chart-outline' },
  { id: 'todayTasks', label: 'Today’s tasks', description: 'Tasks due today and overdue', icon: 'checkbox-outline' },
  { id: 'upcomingEvents', label: 'Upcoming events', description: 'Your next scheduled events', icon: 'calendar-outline' },
  { id: 'habits', label: 'Habits', description: 'Today’s habit checklist', icon: 'leaf-outline' },
  { id: 'focus', label: 'Focus', description: 'Focus time today and quick timer start', icon: 'timer-outline' },
  { id: 'summary', label: 'Productivity summary', description: 'A plain-language snapshot of today', icon: 'sparkles-outline' },
  { id: 'quickActions', label: 'Quick actions', description: 'Shortcuts to capture and plan', icon: 'flash-outline' },
];

export const DEFAULT_WIDGETS: WidgetPreference[] = WIDGET_META.map((meta, index) => ({
  widgetId: meta.id,
  position: index,
  visible: true,
}));

export function widgetMeta(id: WidgetId): WidgetMeta {
  return WIDGET_META.find((item) => item.id === id) ?? WIDGET_META[0];
}

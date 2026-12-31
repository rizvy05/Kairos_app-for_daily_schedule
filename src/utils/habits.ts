import type { Habit } from '@/types/models';
import { addDays, addDaysToKey, startOfWeek, toDateKey, weekdayOfKey } from './date';

export interface HabitWeekDot {
  dateKey: string;
  weekday: number;
  scheduled: boolean;
  completed: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface HabitHistoryCell {
  dateKey: string;
  scheduled: boolean;
  completed: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  scheduledLast30: number;
  completedLast30: number;
  completionRate: number; // 0..1
  missedLast30: number;
  todayScheduled: boolean;
  todayCompleted: boolean;
  week: HabitWeekDot[];
  history: HabitHistoryCell[]; // 12 weeks, Monday-first, chronological (84 cells)
}

export function isHabitScheduledOn(
  habit: Pick<Habit, 'frequency' | 'targetDays'>,
  dateKey: string,
): boolean {
  if (habit.frequency === 'daily') return true;
  if (!habit.targetDays || habit.targetDays.length === 0) return false;
  return habit.targetDays.includes(weekdayOfKey(dateKey));
}

/**
 * Computes streaks, completion rate, missed days and calendar cells from actual completion records.
 * Scheduled days that are not scheduled (for weekday-specific habits) are skipped rather than breaking a streak.
 */
export function calculateHabitStats(habit: Habit, completedDates: Set<string>, todayKey: string): HabitStats {
  const createdKey = toDateKey(habit.createdAt);
  const todayScheduled = isHabitScheduledOn(habit, todayKey);
  const todayCompleted = completedDates.has(todayKey);

  // Current streak: walk backward through scheduled days.
  let currentStreak = 0;
  let cursor = todayKey;
  if (todayScheduled && !todayCompleted) {
    cursor = addDaysToKey(todayKey, -1);
  }
  let guard = 0;
  while (cursor >= createdKey && guard < 5000) {
    if (isHabitScheduledOn(habit, cursor)) {
      if (completedDates.has(cursor)) currentStreak += 1;
      else break;
    }
    cursor = addDaysToKey(cursor, -1);
    guard += 1;
  }

  // Best streak and last-30-days stats in a single forward pass.
  const windowStart = addDaysToKey(todayKey, -29);
  const rateStart = windowStart > createdKey ? windowStart : createdKey;
  let bestStreak = 0;
  let running = 0;
  let scheduledLast30 = 0;
  let completedLast30 = 0;
  let missedLast30 = 0;

  let day = createdKey;
  let forwardGuard = 0;
  while (day <= todayKey && forwardGuard < 8000) {
    if (isHabitScheduledOn(habit, day)) {
      const done = completedDates.has(day);
      if (done) {
        running += 1;
        if (running > bestStreak) bestStreak = running;
      } else if (day === todayKey) {
        // Today is still pending; it does not break the best streak yet.
      } else {
        running = 0;
      }
      if (day >= rateStart) {
        scheduledLast30 += 1;
        if (done) completedLast30 += 1;
        else if (day < todayKey) missedLast30 += 1;
      }
    }
    day = addDaysToKey(day, 1);
    forwardGuard += 1;
  }

  // This week's seven dots (Monday first).
  const weekStart = toDateKey(startOfWeek(new Date(new Date().setHours(12, 0, 0, 0)), 1));
  const week: HabitWeekDot[] = [];
  for (let i = 0; i < 7; i += 1) {
    const key = addDaysToKey(weekStart, i);
    week.push({
      dateKey: key,
      weekday: weekdayOfKey(key),
      scheduled: isHabitScheduledOn(habit, key),
      completed: completedDates.has(key),
      isToday: key === todayKey,
      isFuture: key > todayKey,
    });
  }

  // History grid: 12 full weeks (84 days) ending with the current week.
  const gridStartDate = addDays(startOfWeek(new Date(new Date().setHours(12, 0, 0, 0)), 1), -77);
  const history: HabitHistoryCell[] = [];
  for (let i = 0; i < 84; i += 1) {
    const key = toDateKey(addDays(gridStartDate, i));
    history.push({
      dateKey: key,
      scheduled: isHabitScheduledOn(habit, key),
      completed: completedDates.has(key),
      isToday: key === todayKey,
      isFuture: key > todayKey,
    });
  }

  const completionRate = scheduledLast30 > 0 ? completedLast30 / scheduledLast30 : 0;

  return {
    currentStreak,
    bestStreak,
    scheduledLast30,
    completedLast30,
    completionRate,
    missedLast30,
    todayScheduled,
    todayCompleted,
    week,
    history,
  };
}

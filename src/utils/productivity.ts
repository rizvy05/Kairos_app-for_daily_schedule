import type { DayActivity } from '@/repositories/analyticsRepository';

export interface DailyGoals {
  focusGoalMin: number;
  taskGoal: number;
}

/** Focus timer time + completed Focus Shield time for a day. */
export function dayTotalFocusSeconds(day: Pick<DayActivity, 'focusSeconds' | 'shieldSeconds'> | null | undefined): number {
  if (!day) return 0;
  return Math.max(0, day.focusSeconds) + Math.max(0, day.shieldSeconds);
}

/** Habit completion ratio for a day (0..1), or null when no habit was scheduled. */
export function dayHabitRatio(day: Pick<DayActivity, 'habitsCompleted' | 'habitsScheduled'> | null | undefined): number | null {
  if (!day || day.habitsScheduled <= 0) return null;
  return Math.max(0, Math.min(1, day.habitsCompleted / day.habitsScheduled));
}

/**
 * KAIROS daily productivity score (0..100):
 * - 40 points for focused time toward the daily focus goal
 * - 35 points for completed tasks toward the daily task goal
 * - 25 points for completing the habits scheduled that day
 */
export function computeDayScore(day: DayActivity | null | undefined, goals: DailyGoals): number {
  if (!day) return 0;
  const focusPart = Math.min(1, dayTotalFocusSeconds(day) / 60 / Math.max(1, goals.focusGoalMin)) * 40;
  const taskPart = Math.min(1, day.tasksCompleted / Math.max(1, goals.taskGoal)) * 35;
  const habitPart = (dayHabitRatio(day) ?? 0) * 25;
  const total = focusPart + taskPart + habitPart;
  return total <= 0 ? 0 : Math.max(1, Math.round(total));
}

export function scoreLabel(score: number): string {
  if (score >= 85) return 'Excellent';
  if (score >= 65) return 'Strong';
  if (score >= 40) return 'Steady';
  if (score > 0) return 'Building';
  return 'Quiet';
}

/** Maps a 0..100 score to one of four heat levels (0 = no activity). */
export function scoreLevel(score: number): 0 | 1 | 2 | 3 | 4 {
  if (score <= 0) return 0;
  if (score < 30) return 1;
  if (score < 55) return 2;
  if (score < 80) return 3;
  return 4;
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0%';
  return `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
}

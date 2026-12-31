import type { DayActivity } from '@/repositories/analyticsRepository';
import {
  MONTH_SHORT,
  addDays,
  addDaysToKey,
  dayStartMs,
  endOfDay,
  formatDateKey,
  pad2,
  startOfDay,
  startOfWeek,
  toDateKey,
} from './date';
import {
  computeDayScore,
  dayTotalFocusSeconds,
  scoreLabel,
  scoreLevel,
  type DailyGoals,
} from './productivity';

export type AnalyticsPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface AnalyticsBucket {
  key: string;
  label: string;
  startMs: number;
  endMs: number;
}

export interface AnalyticsRange {
  period: AnalyticsPeriod;
  buckets: AnalyticsBucket[];
  /** Query window for the current period (elapsed time only). */
  startMs: number;
  endMs: number;
  /** Query window for the immediately preceding period of equal shape. */
  previousStartMs: number;
  previousEndMs: number;
  /** Human readable range description. */
  description: string;
  /** Human readable description of the comparison window. */
  previousDescription: string;
}

function safeEnd(date: Date): Date {
  // Avoid 23:59:59.999 edge cases with DST by clamping to the day end via endOfDay.
  return endOfDay(date);
}

/** Builds the current and comparison windows for the Analytics period selector. */
export function buildAnalyticsRange(period: AnalyticsPeriod, now: Date): AnalyticsRange {
  const today = startOfDay(now);
  const buckets: AnalyticsBucket[] = [];
  let previousStart: Date;
  let previousEnd: Date;
  let description: string;
  let previousDescription: string;

  if (period === 'daily') {
    const start = addDays(today, -13);
    for (let i = 0; i < 14; i += 1) {
      const day = addDays(start, i);
      const dayEnd = safeEnd(day);
      buckets.push({
        key: toDateKey(day),
        label: String(day.getDate()),
        startMs: dayStartMs(day),
        endMs: dayEnd.getTime(),
      });
    }
    previousStart = addDays(start, -14);
    previousEnd = addDays(start, -1);
    description = `${formatDateKey(toDateKey(start), 'short')} – ${formatDateKey(toDateKey(today), 'short')} · ${today.getFullYear()}`;
    previousDescription = `${formatDateKey(toDateKey(previousStart), 'short')} – ${formatDateKey(toDateKey(previousEnd), 'short')}`;
  } else if (period === 'weekly') {
    const weekStart = startOfWeek(today, 1);
    const start = addDays(weekStart, -49);
    for (let i = 0; i < 8; i += 1) {
      const ws = addDays(start, i * 7);
      const we = addDays(ws, 6);
      buckets.push({
        key: toDateKey(ws),
        label: `${MONTH_SHORT[ws.getMonth()]} ${ws.getDate()}`,
        startMs: dayStartMs(ws),
        endMs: safeEnd(we).getTime(),
      });
    }
    previousStart = addDays(start, -56);
    previousEnd = addDays(weekStart, -1);
    description = `Last 8 weeks · ${formatDateKey(toDateKey(start), 'short')} – Today`;
    previousDescription = `${formatDateKey(toDateKey(previousStart), 'short')} – ${formatDateKey(toDateKey(previousEnd), 'short')}`;
  } else if (period === 'monthly') {
    const year = today.getFullYear();
    const month = today.getMonth();
    for (let i = 0; i < 6; i += 1) {
      const ms = new Date(year, month - 5 + i, 1);
      const me = new Date(year, month - 5 + i + 1, 0);
      buckets.push({
        key: `${ms.getFullYear()}-${pad2(ms.getMonth() + 1)}`,
        label: MONTH_SHORT[ms.getMonth()],
        startMs: dayStartMs(ms),
        endMs: safeEnd(me).getTime(),
      });
    }
    previousStart = new Date(year, month - 11, 1);
    previousEnd = new Date(year, month - 5, 0);
    const first = buckets[0];
    description = `Last 6 months · ${first.label} ${new Date(first.startMs).getFullYear()} – ${MONTH_SHORT[month]} ${year}`;
    previousDescription = `${MONTH_SHORT[previousStart.getMonth()]} ${previousStart.getFullYear()} – ${MONTH_SHORT[previousEnd.getMonth()]} ${previousEnd.getFullYear()}`;
  } else {
    const year = today.getFullYear();
    for (let i = 0; i < 5; i += 1) {
      const yr = year - 4 + i;
      buckets.push({
        key: String(yr),
        label: String(yr),
        startMs: new Date(yr, 0, 1).getTime(),
        endMs: new Date(yr, 11, 31, 23, 59, 59, 999).getTime(),
      });
    }
    previousStart = new Date(year - 9, 0, 1);
    previousEnd = new Date(year - 5, 11, 31);
    description = `Last 5 years · ${year - 4} – ${year}`;
    previousDescription = `${year - 9} – ${year - 5}`;
  }

  return {
    period,
    buckets,
    startMs: buckets[0].startMs,
    endMs: safeEnd(today).getTime(),
    previousStartMs: dayStartMs(previousStart),
    previousEndMs: safeEnd(previousEnd).getTime(),
    description,
    previousDescription,
  };
}

/** Earliest day key the analytics screen needs (covers the period, comparison and 12-week heatmap). */
export function analyticsFetchStartMs(range: AnalyticsRange, now: Date): number {
  const heatStart = dayStartMs(addDays(startOfWeek(startOfDay(now), 1), -77));
  return Math.min(range.previousStartMs, heatStart);
}

export interface PeriodAggregate {
  focusSeconds: number;
  timerSeconds: number;
  shieldSeconds: number;
  tasksCompleted: number;
  habitsCompleted: number;
  habitsScheduled: number;
  activeDays: number;
  avgScore: number;
  /** Completed / scheduled habits in the window (0..1), or null when nothing was scheduled. */
  habitConsistency: number | null;
}

export interface BucketSummary extends PeriodAggregate {
  key: string;
  label: string;
}

function emptyAggregate(): PeriodAggregate {
  return {
    focusSeconds: 0,
    timerSeconds: 0,
    shieldSeconds: 0,
    tasksCompleted: 0,
    habitsCompleted: 0,
    habitsScheduled: 0,
    activeDays: 0,
    avgScore: 0,
    habitConsistency: null,
  };
}

function isActiveDay(day: DayActivity | undefined): boolean {
  if (!day) return false;
  return (
    day.focusSeconds > 0 ||
    day.shieldSeconds > 0 ||
    day.tasksCompleted > 0 ||
    day.habitsCompleted > 0 ||
    day.habitsScheduled > 0
  );
}

/** Aggregates daily activity between two day keys (inclusive, local calendar days). */
export function aggregateActivity(
  activity: Record<string, DayActivity>,
  startKey: string,
  endKey: string,
  goals: DailyGoals,
): PeriodAggregate {
  const totals = emptyAggregate();
  if (startKey > endKey) return totals;
  let scoreSum = 0;
  let day = startKey;
  let guard = 0;
  while (day <= endKey && guard < 8000) {
    const entry = activity[day];
    if (entry) {
      totals.timerSeconds += Math.max(0, entry.focusSeconds);
      totals.shieldSeconds += Math.max(0, entry.shieldSeconds);
      totals.focusSeconds += dayTotalFocusSeconds(entry);
      totals.tasksCompleted += Math.max(0, entry.tasksCompleted);
      totals.habitsCompleted += Math.max(0, entry.habitsCompleted);
      totals.habitsScheduled += Math.max(0, entry.habitsScheduled);
    }
    if (isActiveDay(entry)) {
      totals.activeDays += 1;
      scoreSum += computeDayScore(entry, goals);
    }
    day = addDaysToKey(day, 1);
    guard += 1;
  }
  totals.avgScore = totals.activeDays > 0 ? Math.round(scoreSum / totals.activeDays) : 0;
  totals.habitConsistency = totals.habitsScheduled > 0 ? totals.habitsCompleted / totals.habitsScheduled : null;
  return totals;
}

/** Aggregates the daily activity map into the range's chart buckets. */
export function summarizeBuckets(
  activity: Record<string, DayActivity>,
  range: AnalyticsRange,
  goals: DailyGoals,
): BucketSummary[] {
  return range.buckets.map((bucket) => {
    const startKey = toDateKey(bucket.startMs);
    const endKey = toDateKey(bucket.endMs);
    const summary = aggregateActivity(activity, startKey, endKey, goals);
    return { ...summary, key: bucket.key, label: bucket.label };
  });
}

export interface Report30 {
  hasData: boolean;
  focusSeconds: number;
  previousFocusSeconds: number;
  tasksCompleted: number;
  previousTasksCompleted: number;
  habitConsistency: number | null;
  previousHabitConsistency: number | null;
  activeDays: number;
  previousActiveDays: number;
  avgScore: number;
  previousAvgScore: number;
  bestDayKey: string | null;
  bestDayScore: number;
  narrative: string[];
}

/** Compares the last 30 days (today included) with the 30 days before that. */
export function buildReport30(
  activity: Record<string, DayActivity>,
  goals: DailyGoals,
  now: Date,
): Report30 {
  const todayKey = toDateKey(now);
  const currentStart = addDaysToKey(todayKey, -29);
  const previousStart = addDaysToKey(todayKey, -59);
  const previousEnd = addDaysToKey(todayKey, -30);

  const current = aggregateActivity(activity, currentStart, todayKey, goals);
  const previous = aggregateActivity(activity, previousStart, previousEnd, goals);

  let bestDayKey: string | null = null;
  let bestDayScore = 0;
  for (let offset = 0; offset < 30; offset += 1) {
    const key = addDaysToKey(currentStart, offset);
    const entry = activity[key];
    if (!isActiveDay(entry)) continue;
    const score = computeDayScore(entry, goals);
    if (score > bestDayScore) {
      bestDayScore = score;
      bestDayKey = key;
    }
  }

  const hasData = current.activeDays > 0 || previous.activeDays > 0;
  const narrative: string[] = [];
  if (current.activeDays > 0) {
    const parts: string[] = [];
    if (current.focusSeconds > 0) {
      parts.push(`you focused for ${formatShortDuration(current.focusSeconds)} across ${current.activeDays} active day${current.activeDays === 1 ? '' : 's'}`);
    } else {
      parts.push(`you were active on ${current.activeDays} day${current.activeDays === 1 ? '' : 's'}`);
    }
    if (current.tasksCompleted > 0) {
      parts.push(`completed ${current.tasksCompleted} task${current.tasksCompleted === 1 ? '' : 's'}`);
    }
    if (current.habitConsistency !== null) {
      parts.push(`kept ${Math.round(current.habitConsistency * 100)}% of scheduled habits`);
    }
    narrative.push(`Over the last 30 days ${parts.join(', ')}.`);
  }

  const focusDelta = percentChange(current.focusSeconds, previous.focusSeconds);
  if (current.focusSeconds > 0 || previous.focusSeconds > 0) {
    if (previous.focusSeconds <= 0) {
      narrative.push('There was no focus time in the previous 30 days to compare with.');
    } else {
      const direction = focusDelta !== null && focusDelta >= 0 ? 'up' : 'down';
      narrative.push(
        `Focus time is ${direction} ${Math.abs(focusDelta ?? 0)}% compared with the previous 30 days (${formatShortDuration(previous.focusSeconds)}).`,
      );
    }
  }

  if (current.tasksCompleted > 0 || previous.tasksCompleted > 0) {
    if (previous.tasksCompleted <= 0) {
      narrative.push(`New this month: ${current.tasksCompleted} task${current.tasksCompleted === 1 ? '' : 's'} completed.`);
    } else {
      const delta = percentChange(current.tasksCompleted, previous.tasksCompleted);
      const direction = delta !== null && delta >= 0 ? 'up' : 'down';
      narrative.push(
        `Tasks completed are ${direction} ${Math.abs(delta ?? 0)}% (${previous.tasksCompleted} in the previous 30 days).`,
      );
    }
  }

  if (bestDayKey && bestDayScore > 0) {
    narrative.push(
      `Your strongest day was ${formatDateKey(bestDayKey, 'medium')} with a score of ${bestDayScore}/100 — ${scoreLabel(bestDayScore).toLowerCase()}.`,
    );
  }

  return {
    hasData,
    focusSeconds: current.focusSeconds,
    previousFocusSeconds: previous.focusSeconds,
    tasksCompleted: current.tasksCompleted,
    previousTasksCompleted: previous.tasksCompleted,
    habitConsistency: current.habitConsistency,
    previousHabitConsistency: previous.habitConsistency,
    activeDays: current.activeDays,
    previousActiveDays: previous.activeDays,
    avgScore: current.avgScore,
    previousAvgScore: previous.avgScore,
    bestDayKey,
    bestDayScore,
    narrative,
  };
}

/** Percentage change from previous to current. Returns null when there is no previous value to divide by. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function formatShortDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

export interface HeatmapColumn {
  cells: { key: string; score: number; level: 0 | 1 | 2 | 3 | 4; isFuture: boolean }[];
  label: string;
}

/** 12 full weeks (Monday-first) of daily productivity scores ending with the current week. */
export function buildScoreHeatmap(
  activity: Record<string, DayActivity>,
  goals: DailyGoals,
  now: Date,
): HeatmapColumn[] {
  const todayKey = toDateKey(now);
  const gridStart = addDays(startOfWeek(startOfDay(now), 1), -77);
  const columns: HeatmapColumn[] = [];
  let lastMonth = -1;
  for (let week = 0; week < 12; week += 1) {
    const cells: HeatmapColumn['cells'] = [];
    let monthForLabel = -1;
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const day = addDays(gridStart, week * 7 + weekday);
      const key = toDateKey(day);
      const isFuture = key > todayKey;
      const score = isFuture ? 0 : computeDayScore(activity[key], goals);
      if (weekday === 0) monthForLabel = day.getMonth();
      cells.push({ key, score, level: isFuture ? 0 : scoreLevel(score), isFuture });
    }
    const label = monthForLabel !== lastMonth ? MONTH_SHORT[monthForLabel] : '';
    if (monthForLabel !== -1) lastMonth = monthForLabel;
    columns.push({ cells, label });
  }
  return columns;
}

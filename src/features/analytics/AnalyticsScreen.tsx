import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme, DATA_COLOR_NEUTRAL } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useNow } from '@/hooks/useNow';
import { useSettings } from '@/providers/SettingsProvider';
import { StackScreen } from '@/components/Screen';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { IconButton } from '@/components/IconButton';
import { SectionTitle } from '@/components/SectionTitle';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ProgressBar } from '@/components/Progress';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { BarChart, BreakdownBar, DonutChart, Heatmap, type ChartDatum, type HeatCell } from '@/components/Charts';
import { FadeInView } from '@/components/Animated';
import { goalCategoryMeta } from '@/constants/options';
import {
  getDailyActivity,
  getProjectDistribution,
  type ProjectSlice,
} from '@/repositories/analyticsRepository';
import { listGoals } from '@/repositories/goalsRepository';
import { DATA_COLOR_SHIELD } from '@/theme/tokens';
import type { Goal } from '@/types/models';
import {
  aggregateActivity,
  analyticsFetchStartMs,
  buildAnalyticsRange,
  buildReport30,
  buildScoreHeatmap,
  percentChange,
  summarizeBuckets,
  type AnalyticsPeriod,
  type AnalyticsRange,
  type BucketSummary,
  type HeatmapColumn,
  type PeriodAggregate,
  type Report30,
} from '@/utils/analytics';
import { formatDateKey, formatDuration, toDateKey } from '@/utils/date';
import { formatPercent, scoreLabel } from '@/utils/productivity';

const PERIODS: { value: AnalyticsPeriod; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

const PERIOD_UNIT: Record<AnalyticsPeriod, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  yearly: 'year',
};

interface AnalyticsData {
  range: AnalyticsRange;
  buckets: BucketSummary[];
  current: PeriodAggregate;
  previous: PeriodAggregate;
  heat: HeatmapColumn[];
  distribution: ChartDatum[];
  goals: Goal[];
  report: Report30;
}

function foldSlices(slices: ProjectSlice[]): ChartDatum[] {
  const positive = slices.filter((slice) => slice.seconds > 0);
  if (positive.length <= 6) {
    return positive.map((slice) => ({ label: slice.name, value: slice.seconds, color: slice.color }));
  }
  const top: ChartDatum[] = positive.slice(0, 5).map((slice) => ({ label: slice.name, value: slice.seconds, color: slice.color }));
  const rest = positive.slice(5).reduce((sum, slice) => sum + slice.seconds, 0);
  top.push({ label: 'Other', value: rest, color: DATA_COLOR_NEUTRAL });
  return top;
}

async function loadAnalytics(
  period: AnalyticsPeriod,
  focusGoalMin: number,
  taskGoal: number,
  nowMs: number,
): Promise<AnalyticsData> {
  const now = new Date(nowMs);
  const goals = { focusGoalMin, taskGoal };
  const range = buildAnalyticsRange(period, now);
  const todayKey = toDateKey(now);
  const fetchStart = analyticsFetchStartMs(range, now);
  const [activity, slices, goalList] = await Promise.all([
    getDailyActivity(fetchStart, range.endMs),
    getProjectDistribution(range.startMs, range.endMs),
    listGoals(),
  ]);

  return {
    range,
    buckets: summarizeBuckets(activity, range, goals),
    current: aggregateActivity(activity, toDateKey(range.startMs), todayKey, goals),
    previous: aggregateActivity(activity, toDateKey(range.previousStartMs), toDateKey(range.previousEndMs), goals),
    heat: buildScoreHeatmap(activity, goals, now),
    distribution: foldSlices(slices),
    goals: goalList,
    report: buildReport30(activity, goals, now),
  };
}

interface DeltaInfo {
  text: string;
  tone: 'up' | 'down' | 'flat' | 'none';
}

function percentDelta(current: number, previous: number, suffix = '% vs prev'): DeltaInfo {
  if (current === 0 && previous === 0) return { text: 'No change', tone: 'none' };
  if (previous === 0) return current > 0 ? { text: 'New this period', tone: 'up' } : { text: 'No change', tone: 'none' };
  const delta = percentChange(current, previous) ?? 0;
  if (delta === 0) return { text: `No change ${suffix}`, tone: 'flat' };
  return { text: `${delta > 0 ? '+' : ''}${delta}${suffix}`, tone: delta > 0 ? 'up' : 'down' };
}

function pointsDelta(current: number, previous: number): DeltaInfo {
  if (current === 0 && previous === 0) return { text: 'No change', tone: 'none' };
  if (previous === 0) return current > 0 ? { text: 'New this period', tone: 'up' } : { text: 'No change', tone: 'none' };
  const diff = Math.round((current - previous) * 100);
  if (diff === 0) return { text: 'No change vs prev', tone: 'flat' };
  return { text: `${diff > 0 ? '+' : ''}${diff} pts vs prev`, tone: diff > 0 ? 'up' : 'down' };
}

function toneColor(tone: DeltaInfo['tone'], colors: { success: string; danger: string; muted: string }): string {
  if (tone === 'up') return colors.success;
  if (tone === 'down') return colors.danger;
  return colors.muted;
}

function toneIcon(tone: DeltaInfo['tone']): keyof typeof Ionicons.glyphMap {
  if (tone === 'up') return 'trending-up';
  if (tone === 'down') return 'trending-down';
  return 'remove-outline';
}

export function AnalyticsScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { profile } = useSettings();
  const [period, setPeriod] = useState<AnalyticsPeriod>('daily');
  const nowMs = useNow(60_000);
  const todayKey = toDateKey(nowMs);
  const focusGoalMin = profile.dailyFocusGoalMin;
  const taskGoal = profile.dailyTaskGoal;

  const { data, loading, refreshing, error, refresh } = useQuery<AnalyticsData>(
    () => loadAnalytics(period, focusGoalMin, taskGoal, Date.now()),
    [period, focusGoalMin, taskGoal, todayKey],
  );

  const snapshotDate = useMemo(() => new Date(nowMs), [nowMs]);

  const heatColumns = useMemo<HeatCell[][]>(() => {
    if (!data) return [];
    return data.heat.map((column) =>
      column.cells.map((cell) => ({
        key: cell.key,
        level: cell.level,
        label: `${formatDateKey(cell.key, 'medium')}: ${cell.score}/100`,
      })),
    );
  }, [data]);
  const heatLabels = useMemo(() => (data ? data.heat.map((column) => column.label) : []), [data]);

  const chartKey = (list: BucketSummary[]) => list.map((bucket) => `${bucket.key}:${bucket.focusSeconds}:${bucket.tasksCompleted}:${bucket.habitsCompleted}`).join('|');

  const focusData: ChartDatum[] = useMemo(
    () =>
      (data?.buckets ?? []).map((bucket) => ({
        label: bucket.label,
        value: Math.round((bucket.focusSeconds / 60) * 10) / 10,
      })),
    [data],
  );
  const taskData: ChartDatum[] = useMemo(
    () => (data?.buckets ?? []).map((bucket) => ({ label: bucket.label, value: bucket.tasksCompleted })),
    [data],
  );
  const habitData: ChartDatum[] = useMemo(
    () =>
      (data?.buckets ?? []).map((bucket) => ({
        label: bucket.label,
        value: bucket.habitConsistency === null ? 0 : Math.round(bucket.habitConsistency * 100),
      })),
    [data],
  );

  const hasAnyData = !!data && (data.current.activeDays > 0 || data.previous.activeDays > 0);
  const current = data?.current;
  const previous = data?.previous;
  const unit = PERIOD_UNIT[period];
  const habitDeltaValue = (value: number | null | undefined): number => value ?? 0;

  return (
    <StackScreen
      title="Analytics"
      subtitle="Your real activity, stored on this device"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <IconButton
          icon="settings-outline"
          accessibilityLabel="Profile and goals"
          onPress={() => router.push('/profile' as Href)}
        />
      }>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      <SegmentedControl options={PERIODS} value={period} onChange={setPeriod} accessibilityLabel="Analytics period" />

      {loading && !data ? (
        <Card>
          <LoadingState label="Crunching your real data…" />
        </Card>
      ) : !data || !current || !previous ? (
        <Card>
          <EmptyState
            icon="stats-chart-outline"
            title="Analytics unavailable"
            message="KAIROS could not read your activity right now. Pull down to try again."
            actionLabel="Retry"
            onAction={() => void refresh()}
          />
        </Card>
      ) : (
        <FadeInView key={`${period}-${data.range.description}`} style={{ gap: theme.layout.sectionGap }}>
          <View style={{ gap: 10 }}>
            <SectionTitle
              title={period === 'daily' ? 'Last 14 days' : period === 'weekly' ? 'Last 8 weeks' : period === 'monthly' ? 'Last 6 months' : 'Last 5 years'}
              subtitle={`${data.range.description} · compared with ${data.range.previousDescription}`}
            />
            {!hasAnyData ? (
              <Card>
                <EmptyState
                  icon="bar-chart-outline"
                  title="Nothing to analyse in this window yet"
                  message="Every chart here is built from real records on this device. Finish a focus session, complete a task, or check in a habit and it will show up immediately."
                  actionLabel="Open Focus timer"
                  onAction={() => router.push('/(tabs)/focus' as Href)}
                />
              </Card>
            ) : (
              <>
                <Card>
                  <View style={styles.statGrid}>
                    <StatTile
                      icon="timer-outline"
                      label="Focus time"
                      value={formatDuration(current.focusSeconds, { compact: true })}
                      delta={percentDelta(current.focusSeconds, previous.focusSeconds)}
                      tint={colors.primary}
                    />
                    <StatTile
                      icon="checkbox-outline"
                      label="Tasks completed"
                      value={String(current.tasksCompleted)}
                      delta={percentDelta(current.tasksCompleted, previous.tasksCompleted)}
                      tint={colors.success}
                    />
                    <StatTile
                      icon="leaf-outline"
                      label="Habit consistency"
                      value={current.habitConsistency === null ? '—' : formatPercent(current.habitConsistency)}
                      delta={pointsDelta(habitDeltaValue(current.habitConsistency), habitDeltaValue(previous.habitConsistency))}
                      tint={colors.info}
                    />
                    <StatTile
                      icon="sparkles-outline"
                      label="Avg daily score"
                      value={String(current.avgScore)}
                      delta={percentDelta(current.avgScore, previous.avgScore)}
                      tint={colors.accent}
                      hint={scoreLabel(current.avgScore)}
                    />
                  </View>
                  <AppText variant="caption" color="muted" style={{ marginTop: 12 }}>
                    {current.activeDays} active day{current.activeDays === 1 ? '' : 's'} in this period. Average daily score uses days with
                    any focus, task or habit activity.
                  </AppText>
                </Card>

                <Card padding={theme.layout.compact ? 12 : 15}>
                  <AppText variant="label" color="secondary" style={{ marginBottom: 8 }}>
                    Compared with previous period ({data.range.previousDescription})
                  </AppText>
                  <ComparisonRow
                    icon="timer-outline"
                    label="Focus time"
                    value={formatDuration(current.focusSeconds, { compact: true })}
                    previousValue={formatDuration(previous.focusSeconds, { compact: true })}
                    delta={percentDelta(current.focusSeconds, previous.focusSeconds)}
                  />
                  <ComparisonRow
                    icon="checkbox-outline"
                    label="Tasks completed"
                    value={String(current.tasksCompleted)}
                    previousValue={String(previous.tasksCompleted)}
                    delta={percentDelta(current.tasksCompleted, previous.tasksCompleted)}
                  />
                  <ComparisonRow
                    icon="leaf-outline"
                    label="Habit consistency"
                    value={current.habitConsistency === null ? '—' : formatPercent(current.habitConsistency)}
                    previousValue={previous.habitConsistency === null ? '—' : formatPercent(previous.habitConsistency)}
                    delta={pointsDelta(habitDeltaValue(current.habitConsistency), habitDeltaValue(previous.habitConsistency))}
                    last
                  />
                </Card>
              </>
            )}
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle title="Focus trend" subtitle={`Total focus minutes per ${unit}`} />
            <Card>
              <BarChart
                key={`focus-${chartKey(data.buckets)}`}
                data={focusData}
                height={158}
                formatValue={(value) => `${value >= 10 ? Math.round(value) : Math.round(value * 10) / 10}m`}
              />
              <View style={{ marginTop: 14, gap: 8 }}>
                <BreakdownBar
                  segments={[
                    { value: current.timerSeconds, color: colors.primary },
                    { value: current.shieldSeconds, color: DATA_COLOR_SHIELD },
                  ]}
                />
                <View style={styles.legendRow}>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
                    <AppText variant="caption" color="secondary">
                      Timer {formatDuration(current.timerSeconds, { compact: true })}
                    </AppText>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: DATA_COLOR_SHIELD }]} />
                    <AppText variant="caption" color="secondary">
                      Focus Shield {formatDuration(current.shieldSeconds, { compact: true })}
                    </AppText>
                  </View>
                </View>
                {current.focusSeconds === 0 ? (
                  <AppText variant="caption" color="muted">
                    No focus time recorded in this period. Finish a timer session or a Focus Shield session and it will appear here.
                  </AppText>
                ) : null}
              </View>
            </Card>
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle
              title="Task completion"
              subtitle={current.tasksCompleted > 0 ? `${current.tasksCompleted} task${current.tasksCompleted === 1 ? '' : 's'} completed this period` : `Completed tasks per ${unit}`}
            />
            <Card>
              <BarChart key={`tasks-${chartKey(data.buckets)}`} data={taskData} height={148} color={colors.success} formatValue={(value) => String(Math.round(value))} />
              {current.tasksCompleted === 0 ? (
                <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
                  No tasks completed in this period. Check items off in Tasks and they will be counted here.
                </AppText>
              ) : null}
            </Card>
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle
              title="Habit consistency"
              subtitle={
                current.habitsScheduled > 0
                  ? `${current.habitsCompleted} of ${current.habitsScheduled} scheduled check-ins · ${formatPercent(current.habitConsistency ?? 0)}`
                  : `Share of scheduled habits completed per ${unit}`
              }
            />
            <Card>
              <BarChart key={`habits-${chartKey(data.buckets)}`} data={habitData} height={148} color={colors.info} formatValue={(value) => `${Math.round(value)}%`} />
              {current.habitsScheduled === 0 ? (
                <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
                  No habits were scheduled in this period. Create a habit and check in daily to build consistency.
                </AppText>
              ) : null}
            </Card>
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle title="Time distribution" subtitle="Where your focus time went" />
            <Card>
              {data.distribution.length === 0 ? (
                <EmptyState
                  compact
                  icon="pie-chart-outline"
                  title="No focus time to distribute"
                  message="Focus sessions filed under projects, and completed Focus Shield sessions, appear here as a breakdown."
                />
              ) : (
                <DonutChart
                  data={data.distribution}
                  centerLabel={formatDuration(current.focusSeconds, { compact: true })}
                  centerSub="total focus"
                />
              )}
            </Card>
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle title="Consistency map" subtitle="Daily productivity score over the last 12 weeks" />
            <Card>
              <Heatmap columns={heatColumns} columnLabels={heatLabels} cellSize={17} />
              <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
                Darker squares mean a higher daily score (0–100), built from focus time toward your {focusGoalMin}-minute goal,
                completed tasks toward your {taskGoal}-task goal, and habit check-ins.
              </AppText>
            </Card>
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle
              title="Goal progress"
              subtitle={data.goals.length > 0 ? `${data.goals.length} goal${data.goals.length === 1 ? '' : 's'} tracked` : 'What you are moving toward'}
              actionLabel="All goals"
              onAction={() => router.push('/goals' as Href)}
            />
            <Card padding={theme.layout.compact ? 12 : 15}>
              {data.goals.length === 0 ? (
                <EmptyState
                  compact
                  icon="flag-outline"
                  title="No goals yet"
                  message="Set a goal with a target and KAIROS will visualise your progress here."
                  actionLabel="Create a goal"
                  onAction={() => router.push('/goals/form' as Href)}
                />
              ) : (
                data.goals.map((goal, index) => {
                  const meta = goalCategoryMeta(goal.category);
                  const ratio = goal.targetValue > 0 ? Math.max(0, Math.min(1, goal.currentValue / goal.targetValue)) : 0;
                  return (
                    <Pressable
                      key={goal.id}
                      onPress={() => router.push(`/goals/${goal.id}` as Href)}
                      accessibilityRole="button"
                      accessibilityLabel={`Open goal ${goal.title}`}
                      style={({ pressed }) => [
                        styles.goalRow,
                        {
                          paddingVertical: theme.layout.compact ? 8 : 10,
                          borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                          borderTopColor: colors.divider,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}>
                      <View style={[styles.goalIcon, { backgroundColor: meta.color, borderRadius: theme.radii.sm }]}>
                        <Ionicons name={meta.icon} size={16} color={colors.card} />
                      </View>
                      <View style={styles.flex}>
                        <View style={styles.goalHeader}>
                          <AppText variant="small" weight="600" numberOfLines={1} style={styles.flex}>
                            {goal.title}
                          </AppText>
                          <AppText variant="caption" weight="700" color="primary">
                            {Math.round(ratio * 100)}%
                          </AppText>
                        </View>
                        <ProgressBar progress={ratio} color={meta.color} height={6} style={{ marginTop: 6 }} />
                        <AppText variant="caption" color="muted" style={{ marginTop: 4 }}>
                          {Number.isInteger(goal.currentValue) ? goal.currentValue : Math.round(goal.currentValue * 100) / 100} /{' '}
                          {Number.isInteger(goal.targetValue) ? goal.targetValue : Math.round(goal.targetValue * 100) / 100} {goal.unit}
                          {goal.deadline ? ` · due ${formatDateKey(goal.deadline, 'short')}` : ''}
                        </AppText>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </Card>
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle title="30-day transformation" subtitle="Today vs the 30 days before, always measured from today" />
            <Card>
              {!data.report.hasData ? (
                <EmptyState
                  compact
                  icon="trending-up-outline"
                  title="Your 30-day report starts with your first record"
                  message="Once you have logged focus time, completed tasks or habit check-ins in the last 60 days, this report compares your last 30 days with the 30 before."
                />
              ) : (
                <>
                  <View style={styles.reportGrid}>
                    <ReportTile
                      label="Focus time"
                      value={formatDuration(data.report.focusSeconds, { compact: true })}
                      previous={`Prev ${formatDuration(data.report.previousFocusSeconds, { compact: true })}`}
                    />
                    <ReportTile
                      label="Tasks completed"
                      value={String(data.report.tasksCompleted)}
                      previous={`Prev ${data.report.previousTasksCompleted}`}
                    />
                    <ReportTile
                      label="Habit consistency"
                      value={data.report.habitConsistency === null ? '—' : formatPercent(data.report.habitConsistency)}
                      previous={
                        data.report.previousHabitConsistency === null
                          ? 'Prev —'
                          : `Prev ${formatPercent(data.report.previousHabitConsistency)}`
                      }
                    />
                    <ReportTile
                      label="Active days"
                      value={String(data.report.activeDays)}
                      previous={`Prev ${data.report.previousActiveDays}`}
                    />
                  </View>
                  <View style={{ gap: 8, marginTop: 14 }}>
                    {data.report.narrative.map((line, index) => (
                      <View key={index} style={styles.narrativeRow}>
                        <View style={[styles.bullet, { backgroundColor: colors.primary }]} />
                        <AppText variant="small" color="secondary" style={styles.flex}>
                          {line}
                        </AppText>
                      </View>
                    ))}
                  </View>
                  {data.report.bestDayKey ? (
                    <View style={[styles.bestDay, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md, marginTop: 14 }]}>
                      <Ionicons name="trophy-outline" size={17} color={colors.warning} />
                      <View style={styles.flex}>
                        <AppText variant="small" weight="600">
                          Strongest day: {formatDateKey(data.report.bestDayKey, 'medium')}
                        </AppText>
                        <AppText variant="caption" color="secondary">
                          Score {data.report.bestDayScore}/100 · {scoreLabel(data.report.bestDayScore)}
                        </AppText>
                      </View>
                    </View>
                  ) : null}
                  <AppText variant="caption" color="muted" style={{ marginTop: 12 }}>
                    Scores are computed against your current goals ({focusGoalMin} min focus and {taskGoal} tasks per day) as of{' '}
                    {formatDateKey(snapshotDate ? toDateKey(snapshotDate) : todayKey, 'medium')}.
                  </AppText>
                </>
              )}
            </Card>
          </View>
        </FadeInView>
      )}
    </StackScreen>
  );
}

function StatTile({
  icon,
  label,
  value,
  delta,
  tint,
  hint,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  delta: DeltaInfo;
  tint: string;
  hint?: string;
}) {
  const { theme } = useTheme();
  const { colors } = theme;
  const deltaColor = toneColor(delta.tone, colors);
  return (
    <View style={[styles.statTile, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md }]}>
      <View style={styles.statTop}>
        <View style={[styles.statIcon, { backgroundColor: colors.card, borderRadius: theme.radii.sm }]}>
          <Ionicons name={icon} size={15} color={tint} />
        </View>
        <AppText variant="caption" color="secondary" numberOfLines={1} style={styles.flex}>
          {label}
        </AppText>
      </View>
      <AppText variant="heading" numberOfLines={1} style={{ marginTop: 8 }}>
        {value}
      </AppText>
      {hint ? (
        <AppText variant="caption" color="muted">
          {hint}
        </AppText>
      ) : null}
      <View style={styles.deltaRow}>
        <Ionicons name={toneIcon(delta.tone)} size={12} color={deltaColor} />
        <AppText variant="caption" style={{ color: deltaColor, flex: 1 }} numberOfLines={1}>
          {delta.text}
        </AppText>
      </View>
    </View>
  );
}

function ComparisonRow({
  icon,
  label,
  value,
  previousValue,
  delta,
  last = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  previousValue: string;
  delta: DeltaInfo;
  last?: boolean;
}) {
  const { theme } = useTheme();
  const { colors } = theme;
  const deltaColor = toneColor(delta.tone, colors);
  return (
    <View
      style={[
        styles.comparisonRow,
        {
          paddingVertical: theme.layout.compact ? 8 : 10,
          borderTopWidth: last ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: colors.divider,
        },
      ]}>
      <Ionicons name={icon} size={16} color={colors.muted} />
      <View style={styles.flex}>
        <AppText variant="small" weight="600">
          {label}
        </AppText>
        <AppText variant="caption" color="muted">
          Previous: {previousValue}
        </AppText>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <AppText variant="body" weight="700">
          {value}
        </AppText>
        <View style={styles.deltaRow}>
          <Ionicons name={toneIcon(delta.tone)} size={12} color={deltaColor} />
          <AppText variant="caption" style={{ color: deltaColor }}>
            {delta.text}
          </AppText>
        </View>
      </View>
    </View>
  );
}

function ReportTile({ label, value, previous }: { label: string; value: string; previous: string }) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <View style={[styles.reportTile, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md }]}>
      <AppText variant="caption" color="secondary" numberOfLines={1}>
        {label}
      </AppText>
      <AppText variant="heading" numberOfLines={1} style={{ marginTop: 2 }}>
        {value}
      </AppText>
      <AppText variant="caption" color="muted" numberOfLines={1}>
        {previous}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statTile: { flexGrow: 1, flexBasis: '46%', padding: 12 },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statIcon: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  deltaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3 },
  comparisonRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goalIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  goalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reportGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reportTile: { flexGrow: 1, flexBasis: '46%', padding: 12 },
  narrativeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bullet: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  bestDay: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
});

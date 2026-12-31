import React, { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTheme, readableOn } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useNow } from '@/hooks/useNow';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { ProgressBar, RingProgress } from '@/components/Progress';
import { SectionTitle } from '@/components/SectionTitle';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { HABIT_DAYS, HABIT_TYPE_META, asIconName } from '@/constants/options';
import {
  deleteHabit,
  getHabit,
  listCompletions,
  setHabitArchived,
  setHabitCompletion,
} from '@/repositories/habitsRepository';
import type { Habit } from '@/types/models';
import { calculateHabitStats, isHabitScheduledOn } from '@/utils/habits';
import { formatDateKey, formatTimeString, toDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/id';
import { formatPercent } from '@/utils/productivity';

interface HabitDetailData {
  habit: Habit | null;
  completed: Set<string>;
}

export function scheduleLabel(habit: Habit): string {
  if (habit.frequency === 'daily') return 'Every day';
  const days = HABIT_DAYS.filter((day) => habit.targetDays.includes(day.value)).map((day) => day.label);
  return days.length > 0 ? days.join(', ') : 'No days selected';
}

export function HabitDetailScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const params = useLocalSearchParams<{ id?: string }>();
  const habitId = params.id ? Number(params.id) : NaN;
  const validId = Number.isFinite(habitId) && habitId > 0;
  const todayKey = toDateKey(useNow(60000));

  const { data, loading, refreshing, error, refresh } = useQuery<HabitDetailData>(async () => {
    if (!validId) return { habit: null, completed: new Set<string>() };
    const [habit, completions] = await Promise.all([getHabit(habitId), listCompletions()]);
    return { habit, completed: completions.get(habitId) ?? new Set<string>() };
  }, [habitId, validId]);

  const habit = data?.habit ?? null;
  const completed = data?.completed ?? new Set<string>();
  const stats = useMemo(
    () => (habit ? calculateHabitStats(habit, completed, todayKey) : null),
    [habit, completed, todayKey],
  );

  const toggleToday = useCallback(async () => {
    if (!habit || !stats?.todayScheduled) return;
    try {
      await setHabitCompletion(habit.id, todayKey, !stats.todayCompleted);
    } catch (e) {
      toast(errorMessage(e, 'Could not update this habit.'), 'error');
    }
  }, [habit, stats, todayKey, toast]);

  const handleArchive = async () => {
    if (!habit) return;
    try {
      await setHabitArchived(habit.id, !habit.archived);
      toast(!habit.archived ? 'Habit archived. Its history is kept.' : 'Habit restored.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Could not update this habit.'), 'error');
    }
  };

  const handleDelete = async () => {
    if (!habit) return;
    const ok = await confirm({
      title: 'Delete habit?',
      message: `“${habit.name}” and all of its completion history will be permanently removed.`,
      confirmLabel: 'Delete habit',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteHabit(habit.id);
      toast('Habit deleted.', 'success');
      router.replace('/(tabs)/habits' as Href);
    } catch (e) {
      toast(errorMessage(e, 'Could not delete this habit.'), 'error');
    }
  };

  if (!validId || (!loading && !error && !habit)) {
    return (
      <StackScreen title="Habit not found">
        <Card>
          <EmptyState
            icon="leaf-outline"
            title="This habit is no longer here"
            message="It may have been deleted. Your other habits are waiting on the Habits tab."
            actionLabel="Back to habits"
            onAction={() => router.replace('/(tabs)/habits' as Href)}
          />
        </Card>
      </StackScreen>
    );
  }

  if (loading && !habit) {
    return (
      <StackScreen title="Habit">
        <Card>
          <LoadingState label="Loading habit…" />
        </Card>
      </StackScreen>
    );
  }

  if (!habit || !stats) return null;

  const meta = HABIT_TYPE_META[habit.type];
  const scheduledToday = isHabitScheduledOn(habit, todayKey);
  const columns = Array.from({ length: 12 }, (_, col) => stats.history.slice(col * 7, col * 7 + 7));

  return (
    <StackScreen
      title={habit.name}
      subtitle={habit.archived ? 'Archived' : scheduleLabel(habit)}
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <IconButton
          icon="create-outline"
          accessibilityLabel="Edit habit"
          backgroundColor={colors.primary}
          color={colors.onPrimary}
          onPress={() => router.push(`/habits/form?id=${habit.id}` as Href)}
        />
      }>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      <Card>
        <View style={styles.heroRow}>
          <View style={[styles.heroIcon, { backgroundColor: habit.color, borderRadius: theme.radii.lg }]}>
            <Ionicons name={asIconName(habit.icon, 'leaf-outline')} size={28} color={readableOn(habit.color)} />
          </View>
          <View style={styles.flex}>
            <AppText variant="heading" numberOfLines={2}>
              {habit.name}
            </AppText>
            <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
              {meta.label} · {scheduleLabel(habit)}
            </AppText>
            {habit.archived ? (
              <AppText variant="caption" color="warning" style={{ marginTop: 4 }}>
                Archived — restore it to resume tracking
              </AppText>
            ) : null}
          </View>
        </View>
        {habit.notes ? (
          <AppText variant="small" color="secondary" style={{ marginTop: 12 }}>
            {habit.notes}
          </AppText>
        ) : null}

        {scheduledToday && !habit.archived ? (
          <Button
            label={stats.todayCompleted ? 'Completed today' : 'Mark done for today'}
            icon={stats.todayCompleted ? 'checkmark-circle' : 'ellipse-outline'}
            variant={stats.todayCompleted ? 'success' : 'primary'}
            onPress={() => void toggleToday()}
            fullWidth
            style={{ marginTop: 14 }}
          />
        ) : habit.archived ? null : (
          <AppText variant="caption" color="muted" style={{ marginTop: 12 }}>
            Not scheduled today — rest day.
          </AppText>
        )}
      </Card>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Consistency" subtitle="Calculated from your real check-offs" />
        <Card>
          <View style={styles.ringRow}>
            <RingProgress
              progress={stats.completionRate}
              size={116}
              strokeWidth={11}
              color={habit.color}
              label={formatPercent(stats.completionRate)}
              sublabel="30 days"
            />
            <View style={styles.ringStats}>
              <StatRow icon="flame-outline" label="Current streak" value={`${stats.currentStreak} day${stats.currentStreak === 1 ? '' : 's'}`} tint={stats.currentStreak > 0 ? colors.warning : colors.muted} />
              <StatRow icon="trophy-outline" label="Best streak" value={`${stats.bestStreak} day${stats.bestStreak === 1 ? '' : 's'}`} tint={colors.primary} />
              <StatRow icon="checkmark-done-outline" label="Last 30 days" value={`${stats.completedLast30} of ${stats.scheduledLast30}`} tint={colors.success} />
              <StatRow icon="close-circle-outline" label="Missed" value={`${stats.missedLast30}`} tint={colors.muted} />
            </View>
          </View>
          <View style={{ marginTop: 16 }}>
            <AppText variant="label" color="secondary" style={{ marginBottom: 6 }}>
              Completion rate
            </AppText>
            <ProgressBar progress={stats.completionRate} color={habit.color} />
            <AppText variant="caption" color="muted" style={{ marginTop: 6 }}>
              {stats.scheduledLast30 === 0
                ? 'No scheduled days yet. Your rate appears after your first scheduled day.'
                : `${stats.completedLast30} completed of ${stats.scheduledLast30} scheduled day${stats.scheduledLast30 === 1 ? '' : 's'} in the last 30 days.`}
            </AppText>
          </View>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="This week" />
        <Card>
          <View style={styles.weekRow}>
            {stats.week.map((day) => {
              const label = HABIT_DAYS.find((item) => item.value === day.weekday)?.label ?? '';
              return (
                <View key={day.dateKey} style={styles.weekCell}>
                  <View
                    style={[
                      styles.weekDot,
                      {
                        backgroundColor: day.completed
                          ? habit.color
                          : day.scheduled
                            ? colors.surfaceSecondary
                            : 'transparent',
                        borderColor: day.isToday ? habit.color : day.scheduled ? colors.border : colors.divider,
                        borderWidth: day.isToday ? 2 : 1,
                        opacity: day.isFuture ? 0.45 : 1,
                      },
                    ]}>
                    {day.completed ? (
                      <Ionicons name="checkmark" size={15} color={readableOn(habit.color)} />
                    ) : day.scheduled ? (
                      <View style={[styles.weekDotInner, { backgroundColor: colors.border }]} />
                    ) : null}
                  </View>
                  <AppText variant="caption" color={day.isToday ? 'text' : 'muted'} style={{ fontSize: 10, lineHeight: 13 }}>
                    {label}
                  </AppText>
                </View>
              );
            })}
          </View>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Last 12 weeks" subtitle="Each column is a week, Monday to Sunday" />
        <Card>
          <View style={styles.gridRow}>
            <View style={styles.gridCol}>
              {[0, 1, 2, 3, 4, 5, 6].map((row) => (
                <View key={row} style={styles.gridLabelCell}>
                  <AppText variant="caption" color="muted" style={{ fontSize: 9, lineHeight: 11 }}>
                    {row % 2 === 0 ? (HABIT_DAYS[row]?.label.charAt(0) ?? '') : ''}
                  </AppText>
                </View>
              ))}
            </View>
            {columns.map((column, colIndex) => (
              <View key={colIndex} style={styles.gridCol}>
                {column.map((cell) => {
                  const fill = cell.completed
                    ? habit.color
                    : cell.scheduled
                      ? colors.surfaceSecondary
                      : 'transparent';
                  return (
                    <View
                      key={cell.dateKey}
                      accessible
                      accessibilityLabel={`${cell.dateKey}: ${cell.completed ? 'completed' : cell.scheduled ? 'missed or pending' : 'not scheduled'}`}
                      style={[
                        styles.gridCell,
                        {
                          backgroundColor: fill,
                          borderColor: cell.isToday ? colors.text : cell.scheduled ? colors.border : colors.divider,
                          borderWidth: cell.isToday ? 2 : 1,
                          opacity: cell.isFuture ? 0.35 : 1,
                        },
                      ]}
                    />
                  );
                })}
              </View>
            ))}
          </View>
          <View style={styles.legendRow}>
            <LegendDot color={habit.color} label="Completed" />
            <LegendDot color={colors.surfaceSecondary} border={colors.border} label="Scheduled" />
            <LegendDot color="transparent" border={colors.divider} label="Rest day" />
          </View>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Manage" />
        <Button
          label="Edit habit"
          icon="create-outline"
          variant="secondary"
          onPress={() => router.push(`/habits/form?id=${habit.id}` as Href)}
          fullWidth
        />
        <Button
          label={habit.archived ? 'Restore habit' : 'Archive habit'}
          icon={habit.archived ? 'refresh-outline' : 'archive-outline'}
          variant="secondary"
          onPress={() => void handleArchive()}
          fullWidth
        />
        <Button label="Delete habit" icon="trash-outline" variant="danger" onPress={() => void handleDelete()} fullWidth />
        <AppText variant="caption" color="muted" align="center">
          Tracking since {formatDateKey(toDateKey(habit.createdAt), 'medium')} ·{' '}
          {habit.reminderEnabled && habit.reminderTime ? `Reminder at ${formatTimeString(habit.reminderTime)}` : 'No reminder set'}
        </AppText>
      </View>
    </StackScreen>
  );
}

function StatRow({
  icon,
  label,
  value,
  tint,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  tint: string;
}) {
  return (
    <View style={styles.statRow}>
      <Ionicons name={icon} size={15} color={tint} />
      <AppText variant="caption" color="secondary" style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="small" weight="700">
        {value}
      </AppText>
    </View>
  );
}

function LegendDot({ color, border, label }: { color: string; border?: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color, borderColor: border ?? color, borderWidth: 1 }]} />
      <AppText variant="caption" color="muted">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  heroIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center' },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ringStats: { flex: 1, gap: 8 },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  weekCell: { alignItems: 'center', gap: 5, flex: 1 },
  weekDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  weekDotInner: { width: 7, height: 7, borderRadius: 4 },
  gridRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 3 },
  gridCol: { gap: 4, alignItems: 'center' },
  gridLabelCell: { height: 18, justifyContent: 'center' },
  gridCell: { width: 18, height: 18, borderRadius: 5 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 11, height: 11, borderRadius: 3 },
});

import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme, readableOn } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useNow } from '@/hooks/useNow';
import { useFeedback } from '@/providers/FeedbackProvider';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { PageHeader, TabScreen } from '@/components/Screen';
import { SectionTitle } from '@/components/SectionTitle';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { asIconName, HABIT_DAYS, HABIT_TYPE_META } from '@/constants/options';
import { listCompletions, listHabits, setHabitArchived, setHabitCompletion } from '@/repositories/habitsRepository';
import type { Habit } from '@/types/models';
import { calculateHabitStats, isHabitScheduledOn, type HabitStats } from '@/utils/habits';
import { toDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/id';
import { formatPercent } from '@/utils/productivity';

interface HabitsData {
  active: Habit[];
  archived: Habit[];
  completions: Map<number, Set<string>>;
}

async function loadHabits(): Promise<HabitsData> {
  const [all, completions] = await Promise.all([listHabits(true), listCompletions()]);
  return {
    active: all.filter((habit) => !habit.archived),
    archived: all.filter((habit) => habit.archived),
    completions,
  };
}

export function scheduleLabel(habit: Pick<Habit, 'frequency' | 'targetDays'>): string {
  if (habit.frequency === 'daily') return 'Every day';
  const ordered = HABIT_DAYS.filter((day) => habit.targetDays.includes(day.value));
  if (ordered.length === 0) return 'No days selected';
  if (ordered.length === 7) return 'Every day';
  return ordered.map((day) => day.label).join(', ');
}

export function HabitsScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast } = useFeedback();
  const now = useNow(60_000);
  const todayKey = toDateKey(now);
  const { data, loading, refreshing, error, refresh } = useQuery(() => loadHabits(), []);
  const [showArchived, setShowArchived] = useState(false);

  const habits = data?.active ?? [];

  const statsById = useMemo(() => {
    const map = new Map<number, HabitStats>();
    for (const habit of habits) {
      map.set(habit.id, calculateHabitStats(habit, data?.completions.get(habit.id) ?? new Set<string>(), todayKey));
    }
    return map;
  }, [habits, data, todayKey]);

  const todayHabits = useMemo(
    () =>
      habits
        .filter((habit) => isHabitScheduledOn(habit, todayKey))
        .sort((a, b) => Number(statsById.get(a.id)?.todayCompleted ?? false) - Number(statsById.get(b.id)?.todayCompleted ?? false)),
    [habits, statsById, todayKey],
  );
  const notTodayHabits = useMemo(
    () => habits.filter((habit) => !isHabitScheduledOn(habit, todayKey)),
    [habits, todayKey],
  );
  const completedToday = todayHabits.filter((habit) => statsById.get(habit.id)?.todayCompleted).length;

  const toggleHabit = useCallback(
    async (habit: Habit, dateKey: string, completed: boolean) => {
      try {
        await setHabitCompletion(habit.id, dateKey, completed);
      } catch (e) {
        toast(errorMessage(e, 'Could not update this habit.'), 'error');
      }
    },
    [toast],
  );

  const handleRestore = useCallback(
    async (habit: Habit) => {
      try {
        await setHabitArchived(habit.id, false);
        toast(`${habit.name} restored.`, 'success');
      } catch (e) {
        toast(errorMessage(e, 'Could not restore this habit.'), 'error');
      }
    },
    [toast],
  );

  const openDetail = (habit: Habit) => router.push(`/habits/${habit.id}` as Href);
  const openForm = () => router.push('/habits/form' as Href);

  return (
    <TabScreen refreshing={refreshing} onRefresh={refresh} bottomPadding={118}>
      <PageHeader
        title="Habits"
        subtitle={
          habits.length > 0
            ? todayHabits.length > 0
              ? `${completedToday} of ${todayHabits.length} done today`
              : 'Nothing scheduled today — enjoy the rest'
            : 'Small actions, repeated daily'
        }
        right={
          <IconButton
            icon="add"
            accessibilityLabel="Add habit"
            backgroundColor={colors.primary}
            color={colors.onPrimary}
            onPress={openForm}
          />
        }
      />

      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      {loading && !data ? (
        <Card>
          <LoadingState label="Loading your habits…" />
        </Card>
      ) : habits.length === 0 && (data?.archived.length ?? 0) === 0 ? (
        <Card>
          <EmptyState
            icon="leaf-outline"
            title="No habits yet"
            message="Create a habit to build — or one to break. Mark it done each day and watch your streak grow from real records."
            actionLabel="Create a habit"
            onAction={openForm}
          />
        </Card>
      ) : (
        <>
          {todayHabits.length > 0 ? (
            <View style={{ gap: 10 }}>
              <SectionTitle
                title="Today"
                subtitle={`${completedToday}/${todayHabits.length} complete`}
              />
              <Card padding={theme.layout.compact ? 10 : 14}>
                {todayHabits.map((habit, index) => {
                  const stats = statsById.get(habit.id);
                  const done = stats?.todayCompleted ?? false;
                  const meta = HABIT_TYPE_META[habit.type];
                  return (
                    <View key={habit.id}>
                      <View style={[styles.todayRow, { paddingVertical: theme.layout.compact ? 8 : 10 }]}>
                        <Pressable
                          onPress={() => void toggleHabit(habit, todayKey, !done)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: done }}
                          accessibilityLabel={`${done ? 'Mark incomplete' : 'Complete'} ${habit.name} today`}
                          hitSlop={8}
                          style={[
                            styles.checkButton,
                            {
                              backgroundColor: done ? habit.color : 'transparent',
                              borderColor: done ? habit.color : colors.border,
                            },
                          ]}>
                          {done ? (
                            <Ionicons name="checkmark" size={18} color={readableOn(habit.color)} />
                          ) : (
                            <Ionicons name={asIconName(habit.icon, 'leaf-outline')} size={16} color={habit.color} />
                          )}
                        </Pressable>
                        <Pressable
                          style={styles.flex}
                          onPress={() => openDetail(habit)}
                          accessibilityRole="button"
                          accessibilityLabel={`Open ${habit.name}`}>
                          <AppText
                            variant="body"
                            weight="600"
                            numberOfLines={1}
                            style={done ? { textDecorationLine: 'line-through', color: colors.muted } : undefined}>
                            {habit.name}
                          </AppText>
                          <AppText variant="caption" color="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
                            {meta.label} · {scheduleLabel(habit)}
                          </AppText>
                        </Pressable>
                        <View style={[styles.streakPill, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.full }]}>
                          <Ionicons name="flame-outline" size={13} color={(stats?.currentStreak ?? 0) > 0 ? colors.warning : colors.muted} />
                          <AppText variant="caption" weight="700" color={(stats?.currentStreak ?? 0) > 0 ? 'text' : 'muted'}>
                            {stats?.currentStreak ?? 0}
                          </AppText>
                        </View>
                      </View>
                      {index < todayHabits.length - 1 ? (
                        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                      ) : null}
                    </View>
                  );
                })}
              </Card>
            </View>
          ) : null}

          {todayHabits.length === 0 && habits.length > 0 ? (
            <Card>
              <EmptyState
                compact
                icon="moon-outline"
                title="A rest day"
                message="None of your habits are scheduled for today. They will be waiting on their next scheduled day."
              />
            </Card>
          ) : null}

          <View style={{ gap: 10 }}>
            <SectionTitle title="All habits" subtitle="Streaks and consistency from your real records" />
            {habits.length === 0 ? (
              <Card>
                <AppText variant="small" color="muted">
                  No active habits. Restore an archived habit below or create a new one.
                </AppText>
              </Card>
            ) : (
              <FadeInView style={{ gap: 10 }}>
                {habits.map((habit) => (
                  <HabitCard
                    key={habit.id}
                    habit={habit}
                    stats={statsById.get(habit.id)}
                    onPress={() => openDetail(habit)}
                    onToggleToday={() => {
                      const done = statsById.get(habit.id)?.todayCompleted ?? false;
                      void toggleHabit(habit, todayKey, !done);
                    }}
                  />
                ))}
              </FadeInView>
            )}
          </View>

          {notTodayHabits.length > 0 && todayHabits.length > 0 ? (
            <AppText variant="caption" color="muted" align="center">
              {notTodayHabits.length} habit{notTodayHabits.length === 1 ? '' : 's'} not scheduled today
            </AppText>
          ) : null}

          {(data?.archived.length ?? 0) > 0 ? (
            <View style={{ gap: 10 }}>
              <SectionTitle
                title={`Archived (${data?.archived.length ?? 0})`}
                subtitle="Paused habits keep their history"
                actionLabel={showArchived ? 'Hide' : 'Show'}
                onAction={() => setShowArchived((prev) => !prev)}
              />
              {showArchived ? (
                <Card padding={theme.layout.compact ? 10 : 14}>
                  {(data?.archived ?? []).map((habit, index) => (
                    <View key={habit.id}>
                      <View style={[styles.todayRow, { paddingVertical: 9 }]}>
                        <View
                          style={[
                            styles.archivedIcon,
                            { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md },
                          ]}>
                          <Ionicons name={asIconName(habit.icon, 'leaf-outline')} size={17} color={colors.muted} />
                        </View>
                        <Pressable style={styles.flex} onPress={() => openDetail(habit)} accessibilityRole="button" accessibilityLabel={`Open ${habit.name}`}>
                          <AppText variant="body" weight="600" numberOfLines={1} color="secondary">
                            {habit.name}
                          </AppText>
                          <AppText variant="caption" color="muted" numberOfLines={1}>
                            {scheduleLabel(habit)}
                          </AppText>
                        </Pressable>
                        <Button label="Restore" size="sm" variant="soft" onPress={() => void handleRestore(habit)} />
                      </View>
                      {index < (data?.archived.length ?? 0) - 1 ? (
                        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                      ) : null}
                    </View>
                  ))}
                </Card>
              ) : null}
            </View>
          ) : null}
        </>
      )}
    </TabScreen>
  );
}

function HabitCard({
  habit,
  stats,
  onPress,
  onToggleToday,
}: {
  habit: Habit;
  stats: HabitStats | undefined;
  onPress: () => void;
  onToggleToday: () => void;
}) {
  const { theme } = useTheme();
  const { colors } = theme;
  const meta = HABIT_TYPE_META[habit.type];
  const rate = stats?.completionRate ?? 0;
  return (
    <Card onPress={onPress} accessibilityLabel={`Open habit ${habit.name}`}>
      <View style={styles.habitHeader}>
        <View style={[styles.habitIcon, { backgroundColor: habit.color, borderRadius: theme.radii.md }]}>
          <Ionicons name={asIconName(habit.icon, 'leaf-outline')} size={22} color={readableOn(habit.color)} />
        </View>
        <View style={styles.flex}>
          <AppText variant="subheading" numberOfLines={1}>
            {habit.name}
          </AppText>
          <AppText variant="caption" color="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
            {meta.label} · {scheduleLabel(habit)}
          </AppText>
        </View>
        {stats?.todayScheduled ? (
          <Pressable
            onPress={onToggleToday}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: stats.todayCompleted }}
            accessibilityLabel={`${stats.todayCompleted ? 'Mark incomplete' : 'Complete'} ${habit.name} today`}
            hitSlop={8}
            style={[
              styles.todayToggle,
              {
                backgroundColor: stats.todayCompleted ? habit.color : colors.surfaceSecondary,
                borderColor: stats.todayCompleted ? habit.color : colors.border,
                borderRadius: theme.radii.full,
              },
            ]}>
            <Ionicons
              name={stats.todayCompleted ? 'checkmark' : 'add'}
              size={17}
              color={stats.todayCompleted ? readableOn(habit.color) : colors.textSecondary}
            />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.weekRow}>
        {(stats?.week ?? []).map((day) => {
          const label = HABIT_DAYS.find((item) => item.value === day.weekday)?.label ?? '';
          const filled = day.completed;
          return (
            <View key={day.dateKey} style={styles.weekDay}>
              <View
                style={[
                  styles.weekDot,
                  {
                    backgroundColor: filled
                      ? habit.color
                      : day.scheduled
                        ? colors.surfaceSecondary
                        : 'transparent',
                    borderColor: day.isToday ? habit.color : day.scheduled ? colors.border : 'transparent',
                    borderWidth: day.isToday ? 2 : 1,
                    opacity: day.isFuture ? 0.45 : 1,
                  },
                ]}>
                {filled ? <Ionicons name="checkmark" size={12} color={readableOn(habit.color)} /> : null}
              </View>
              <AppText variant="caption" color={day.isToday ? 'text' : 'muted'} style={{ fontSize: 9, lineHeight: 12 }}>
                {label.charAt(0)}
              </AppText>
            </View>
          );
        })}
      </View>

      <View style={[styles.habitFooter, { borderTopColor: colors.divider, marginTop: 12, paddingTop: 10 }]}>
        <View style={styles.footerStat}>
          <Ionicons name="flame-outline" size={14} color={(stats?.currentStreak ?? 0) > 0 ? colors.warning : colors.muted} />
          <AppText variant="caption" color="secondary">
            <AppText variant="caption" weight="700" color="text">
              {stats?.currentStreak ?? 0}
            </AppText>{' '}
            day streak
          </AppText>
        </View>
        <View style={styles.footerStat}>
          <Ionicons name="trophy-outline" size={14} color={colors.muted} />
          <AppText variant="caption" color="secondary">
            Best {stats?.bestStreak ?? 0}
          </AppText>
        </View>
        <View style={styles.footerStat}>
          <Ionicons name="pie-chart-outline" size={14} color={colors.muted} />
          <AppText variant="caption" color="secondary">
            {formatPercent(rate)} in 30 days
          </AppText>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  todayRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  checkButton: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  streakPill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 4 },
  archivedIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  habitHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  habitIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  todayToggle: { width: 38, height: 38, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, paddingHorizontal: 2 },
  weekDay: { alignItems: 'center', gap: 4 },
  weekDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  habitFooter: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, borderTopWidth: StyleSheet.hairlineWidth },
  footerStat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});

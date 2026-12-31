import React, { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme, readableOn } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useNow } from '@/hooks/useNow';
import { useSettings } from '@/providers/SettingsProvider';
import { useFeedback } from '@/providers/FeedbackProvider';
import { useFocusTimer } from '@/providers/FocusTimerProvider';
import { useFocusShield } from '@/providers/FocusShieldProvider';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { PageHeader, TabScreen } from '@/components/Screen';
import { SectionTitle } from '@/components/SectionTitle';
import { RingProgress, ProgressBar } from '@/components/Progress';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { Chip } from '@/components/Chip';
import { listWidgetPreferences } from '@/repositories/dashboardRepository';
import { listTasks, setTaskCompleted, deleteTask } from '@/repositories/tasksRepository';
import { listEvents } from '@/repositories/eventsRepository';
import { listHabits, listCompletions, setHabitCompletion } from '@/repositories/habitsRepository';
import { getTodaySnapshot, type DayActivity } from '@/repositories/analyticsRepository';
import type { EventItem, EventOccurrence, Habit, Task, WidgetId, WidgetPreference } from '@/types/models';
import { upcomingOccurrences } from '@/utils/recurrence';
import {
  dayEndMs,
  dayStartMs,
  formatDateKey,
  formatDuration,
  formatTimestamp,
  getGreeting,
  toDateKey,
} from '@/utils/date';
import { isHabitScheduledOn } from '@/utils/habits';
import { computeDayScore, dayHabitRatio, dayTotalFocusSeconds, formatPercent, scoreLabel } from '@/utils/productivity';
import { priorityMeta } from '@/constants/options';
import { errorMessage } from '@/utils/id';
import { emitDataChanged } from '@/stores/dataBus';

interface HomeData {
  widgets: WidgetPreference[];
  tasks: Task[];
  events: EventItem[];
  habits: Habit[];
  completions: Map<number, Set<string>>;
  activity: DayActivity;
  todayKey: string;
}

async function loadHome(now: number): Promise<HomeData> {
  const todayKey = toDateKey(now);
  const [widgets, tasks, events, habits, completions, activity] = await Promise.all([
    listWidgetPreferences(),
    listTasks(),
    listEvents(),
    listHabits(),
    listCompletions(),
    getTodaySnapshot(dayStartMs(now), dayEndMs(now), todayKey),
  ]);
  return { widgets, tasks, events, habits, completions, activity, todayKey };
}

function isDueTodayOrOverdue(task: Task, todayKey: string): boolean {
  if (task.completed) return false;
  if (!task.dueDate) return false;
  return task.dueDate <= todayKey;
}

export function HomeScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { profile } = useSettings();
  const { toast, confirm } = useFeedback();
  const { status: timerStatus, remainingSeconds, kind } = useFocusTimer();
  const { state: shieldState } = useFocusShield();
  const now = useNow(30_000);
  const todayKey = toDateKey(now);
  const { data, loading, refreshing, error, refresh } = useQuery(() => loadHome(Date.now()), [todayKey]);

  const goals = useMemo(
    () => ({ focusGoalMin: profile.dailyFocusGoalMin, taskGoal: profile.dailyTaskGoal }),
    [profile.dailyFocusGoalMin, profile.dailyTaskGoal],
  );

  const todayTasks = useMemo(() => {
    if (!data) return [];
    return data.tasks
      .filter((task) => isDueTodayOrOverdue(task, data.todayKey))
      .sort((a, b) => {
        const dateA = a.dueDate ?? '9999';
        const dateB = b.dueDate ?? '9999';
        if (dateA !== dateB) return dateA < dateB ? -1 : 1;
        const timeA = a.dueTime ?? '99:99';
        const timeB = b.dueTime ?? '99:99';
        if (timeA !== timeB) return timeA < timeB ? -1 : 1;
        return priorityMeta(b.priority).rank - priorityMeta(a.priority).rank;
      });
  }, [data]);

  const todayHabits = useMemo(() => {
    if (!data) return [];
    return data.habits.filter((habit) => isHabitScheduledOn(habit, data.todayKey));
  }, [data]);

  const upcomingEvents = useMemo(() => {
    if (!data) return [];
    return upcomingOccurrences(data.events, now, 60, 4);
  }, [data, now]);

  const score = useMemo(() => computeDayScore(data?.activity, goals), [data, goals]);
  const focusSeconds = dayTotalFocusSeconds(data?.activity);
  const focusGoalSeconds = profile.dailyFocusGoalMin * 60;
  const habitRatio = dayHabitRatio(data?.activity);

  const handleToggleTask = useCallback(
    async (task: Task) => {
      try {
        const result = await setTaskCompleted(task.id, !task.completed);
        if (!task.completed) {
          toast(result.generatedTaskId ? 'Task completed. Next recurring task created.' : 'Task completed.', 'success');
        } else {
          toast('Task reopened.', 'default');
        }
      } catch (e) {
        toast(errorMessage(e, 'Could not update this task.'), 'error');
      }
    },
    [toast],
  );

  const handleTaskLongPress = useCallback(
    async (task: Task) => {
      const choice = await confirm({
        title: 'Task options',
        message: `“${task.title}”`,
        confirmLabel: 'Delete task',
        cancelLabel: 'Keep',
        destructive: true,
      });
      if (!choice) return;
      try {
        await deleteTask(task.id);
        toast('Task deleted.', 'success');
      } catch (e) {
        toast(errorMessage(e, 'Could not delete this task.'), 'error');
      }
    },
    [confirm, toast],
  );

  const handleToggleHabit = useCallback(
    async (habit: Habit) => {
      if (!data) return;
      const done = data.completions.get(habit.id)?.has(data.todayKey) ?? false;
      try {
        await setHabitCompletion(habit.id, data.todayKey, !done);
      } catch (e) {
        toast(errorMessage(e, 'Could not update this habit.'), 'error');
      }
    },
    [data, toast],
  );

  const open = useCallback((path: string) => router.push(path as Href), [router]);

  const renderWidget = (widgetId: WidgetId) => {
    if (!data) return null;

    switch (widgetId) {
      case 'overview': {
        const completedTasks = data.activity.tasksCompleted;
        return (
          <Card key={widgetId}>
            <SectionTitle title="Today at a glance" subtitle={scoreLabel(score) + ' · ' + score + '/100'} />
            <View style={[styles.overviewRow, { marginTop: 14 }]}>
              <RingProgress
                progress={score / 100}
                size={112}
                strokeWidth={10}
                label={String(score)}
                sublabel="score"
              />
              <View style={styles.overviewStats}>
                <OverviewStat
                  icon="timer-outline"
                  label="Focus"
                  value={formatDuration(focusSeconds, { compact: true })}
                  tint={colors.primary}
                />
                <OverviewStat
                  icon="checkbox-outline"
                  label="Tasks done"
                  value={`${completedTasks}/${profile.dailyTaskGoal}`}
                  tint={colors.success}
                />
                <OverviewStat
                  icon="leaf-outline"
                  label="Habits"
                  value={habitRatio === null ? '—' : `${data.activity.habitsCompleted}/${data.activity.habitsScheduled}`}
                  tint={colors.info}
                />
              </View>
            </View>
          </Card>
        );
      }

      case 'todayTasks':
        return (
          <View key={widgetId} style={{ gap: 10 }}>
            <SectionTitle
              title="Today’s tasks"
              subtitle={todayTasks.length > 0 ? `${todayTasks.length} open` : 'All clear'}
              actionLabel="View all"
              onAction={() => open('/(tabs)/tasks')}
            />
            <Card padding={theme.layout.compact ? 12 : 16}>
              {todayTasks.length === 0 ? (
                <EmptyState
                  compact
                  icon="checkmark-done-outline"
                  title="Nothing due today"
                  message="Tasks due today or overdue will appear here."
                  actionLabel="Add a task"
                  onAction={() => open(`/tasks/form?dueDate=${data.todayKey}`)}
                />
              ) : (
                todayTasks.slice(0, 5).map((task, index) => (
                  <View key={task.id}>
                    <View style={[styles.taskRow, { paddingVertical: theme.layout.compact ? 8 : 10 }]}>
                      <Pressable
                        onPress={() => void handleToggleTask(task)}
                        onLongPress={() => void handleTaskLongPress(task)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: false }}
                        accessibilityLabel={`Complete ${task.title}`}
                        hitSlop={8}
                        style={[
                          styles.checkbox,
                          { borderColor: priorityMeta(task.priority).color, backgroundColor: 'transparent' },
                        ]}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: priorityMeta(task.priority).color }} />
                      </Pressable>
                      <Pressable
                        style={styles.flex}
                        onPress={() => open(`/tasks/form?id=${task.id}`)}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${task.title}`}>
                        <AppText variant="body" weight="600" numberOfLines={1}>
                          {task.title}
                        </AppText>
                        <View style={styles.metaRow}>
                          {task.dueDate && task.dueDate < data.todayKey ? (
                            <AppText variant="caption" color="danger">
                              Overdue · {formatDateKey(task.dueDate, 'short')}
                            </AppText>
                          ) : (
                            <AppText variant="caption" color="secondary">
                              Today{task.dueTime ? ` · ${formatTimestamp(new Date(`${data.todayKey}T${task.dueTime}:00`).getTime())}` : ''}
                            </AppText>
                          )}
                          {task.projectName ? (
                            <AppText variant="caption" color="secondary" numberOfLines={1}>
                              · {task.projectName}
                            </AppText>
                          ) : null}
                        </View>
                      </Pressable>
                      <Chip label={priorityMeta(task.priority).label} size="sm" color={priorityMeta(task.priority).color} selected={task.priority === 'urgent' || task.priority === 'high'} />
                    </View>
                    {index < Math.min(todayTasks.length, 5) - 1 ? (
                      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                    ) : null}
                  </View>
                ))
              )}
              {todayTasks.length > 5 ? (
                <Pressable onPress={() => open('/(tabs)/tasks')} accessibilityRole="button" style={{ paddingTop: 10, alignItems: 'center' }}>
                  <AppText variant="label" color="primary">
                    +{todayTasks.length - 5} more tasks
                  </AppText>
                </Pressable>
              ) : null}
            </Card>
          </View>
        );

      case 'upcomingEvents':
        return (
          <View key={widgetId} style={{ gap: 10 }}>
            <SectionTitle
              title="Upcoming events"
              subtitle={upcomingEvents.length > 0 ? 'Next on your calendar' : 'Calendar is clear'}
              actionLabel="Calendar"
              onAction={() => open('/(tabs)/calendar')}
            />
            <Card padding={theme.layout.compact ? 12 : 16}>
              {upcomingEvents.length === 0 ? (
                <EmptyState
                  compact
                  icon="calendar-outline"
                  title="No upcoming events"
                  message="Schedule something or enjoy the open space."
                  actionLabel="Add event"
                  onAction={() => open('/calendar/form')}
                />
              ) : (
                upcomingEvents.map((occurrence, index) => (
                  <EventRow
                    key={`${occurrence.event.id}-${occurrence.occurrenceStart}`}
                    occurrence={occurrence}
                    isLast={index === upcomingEvents.length - 1}
                    onPress={() => open(`/calendar/form?id=${occurrence.event.id}`)}
                  />
                ))
              )}
            </Card>
          </View>
        );

      case 'habits': {
        const doneCount = todayHabits.filter((habit) => data.completions.get(habit.id)?.has(data.todayKey)).length;
        return (
          <View key={widgetId} style={{ gap: 10 }}>
            <SectionTitle
              title="Habits"
              subtitle={todayHabits.length > 0 ? `${doneCount} of ${todayHabits.length} complete today` : 'No habits scheduled today'}
              actionLabel="Manage"
              onAction={() => open('/(tabs)/habits')}
            />
            <Card padding={theme.layout.compact ? 12 : 16}>
              {todayHabits.length === 0 ? (
                <EmptyState
                  compact
                  icon="leaf-outline"
                  title={data.habits.length === 0 ? 'Build your first habit' : 'A rest day'}
                  message={
                    data.habits.length === 0
                      ? 'Small, steady actions shape your days.'
                      : 'None of your habits are scheduled for today.'
                  }
                  actionLabel={data.habits.length === 0 ? 'Create habit' : undefined}
                  onAction={data.habits.length === 0 ? () => open('/habits/form') : undefined}
                />
              ) : (
                <>
                  {todayHabits.map((habit, index) => {
                    const done = data.completions.get(habit.id)?.has(data.todayKey) ?? false;
                    return (
                      <View key={habit.id}>
                        <Pressable
                          onPress={() => void handleToggleHabit(habit)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: done }}
                          accessibilityLabel={`${done ? 'Mark incomplete' : 'Complete'} ${habit.name}`}
                          style={({ pressed }) => [
                            styles.habitRow,
                            { paddingVertical: theme.layout.compact ? 8 : 10, opacity: pressed ? 0.7 : 1 },
                          ]}>
                          <View
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: 18,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: done ? habit.color : colors.surfaceSecondary,
                            }}>
                            <Ionicons
                              name={done ? 'checkmark' : 'ellipse-outline'}
                              size={18}
                              color={done ? readableOn(habit.color) : colors.muted}
                            />
                          </View>
                          <View style={styles.flex}>
                            <AppText
                              variant="body"
                              weight="600"
                              style={done ? { textDecorationLine: 'line-through', color: colors.muted } : undefined}
                              numberOfLines={1}>
                              {habit.name}
                            </AppText>
                            <AppText variant="caption" color="secondary">
                              {habit.type === 'break' ? 'Breaking a habit' : 'Building a habit'}
                            </AppText>
                          </View>
                          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                        </Pressable>
                        {index < todayHabits.length - 1 ? (
                          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                        ) : null}
                      </View>
                    );
                  })}
                  <View style={{ marginTop: 8 }}>
                    <ProgressBar progress={todayHabits.length > 0 ? doneCount / todayHabits.length : 0} height={6} />
                  </View>
                </>
              )}
            </Card>
          </View>
        );
      }

      case 'focus': {
        const shieldRunning = shieldState.status === 'active' || shieldState.status === 'break';
        return (
          <View key={widgetId} style={{ gap: 10 }}>
            <SectionTitle title="Focus" subtitle="Deep work and protected time" />
            <Card>
              <View style={styles.focusTop}>
                <View style={styles.flex}>
                  <AppText variant="caption" color="secondary">
                    Focused today
                  </AppText>
                  <AppText variant="heading" style={{ marginTop: 2 }}>
                    {formatDuration(focusSeconds, { compact: true })}
                  </AppText>
                  <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
                    of {profile.dailyFocusGoalMin} min goal
                  </AppText>
                </View>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Ionicons name="timer-outline" size={22} color={colors.primary} />
                </View>
              </View>
              <View style={{ marginTop: 12 }}>
                <ProgressBar progress={focusGoalSeconds > 0 ? focusSeconds / focusGoalSeconds : 0} />
              </View>
              {timerStatus === 'running' || timerStatus === 'paused' ? (
                <View style={[styles.activeTimer, { backgroundColor: colors.primarySoft, borderRadius: theme.radii.md }]}>
                  <Ionicons name={timerStatus === 'running' ? 'pulse-outline' : 'pause-circle-outline'} size={16} color={colors.primary} />
                  <AppText variant="small" color="primary" style={{ flex: 1, fontWeight: '600' }}>
                    {kind === 'stopwatch' ? 'Stopwatch' : 'Timer'} {timerStatus === 'paused' ? 'paused' : 'running'}
                  </AppText>
                  {timerStatus === 'running' && kind !== 'stopwatch' ? (
                    <AppText variant="label" color="primary">
                      {formatDuration(remainingSeconds, { compact: true })} left
                    </AppText>
                  ) : null}
                </View>
              ) : null}
              {shieldRunning ? (
                <View style={[styles.activeTimer, { backgroundColor: colors.successSoft, borderRadius: theme.radii.md }]}>
                  <Ionicons name="shield-checkmark-outline" size={16} color={colors.success} />
                  <AppText variant="small" color="success" style={{ flex: 1, fontWeight: '600' }}>
                    Focus Shield active · {shieldState.bagName}
                  </AppText>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <Button
                  label={timerStatus === 'idle' ? 'Start focus' : 'Open timer'}
                  icon="timer-outline"
                  onPress={() => open('/(tabs)/focus')}
                  style={{ flex: 1 }}
                />
                <Button
                  label="Shield"
                  icon="shield-checkmark-outline"
                  variant="soft"
                  onPress={() => open(shieldRunning ? '/focus-shield/active' : '/focus-shield')}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          </View>
        );
      }

      case 'summary': {
        const parts: string[] = [];
        if (focusSeconds > 0) parts.push(`You focused for ${formatDuration(focusSeconds, { compact: true })}`);
        if (data.activity.tasksCompleted > 0) {
          parts.push(`completed ${data.activity.tasksCompleted} task${data.activity.tasksCompleted === 1 ? '' : 's'}`);
        }
        if (data.activity.habitsCompleted > 0) {
          parts.push(`checked off ${data.activity.habitsCompleted} habit${data.activity.habitsCompleted === 1 ? '' : 's'}`);
        }
        let summary: string;
        if (parts.length === 0) {
          summary = 'A quiet day so far. Pick one small thing and give it your full attention.';
        } else {
          summary = `${parts.join(', ')}. ${score >= 65 ? 'That is a strong day — keep the rhythm gentle.' : 'Momentum is building, one moment at a time.'}`;
        }
        return (
          <View key={widgetId} style={{ gap: 10 }}>
            <SectionTitle title="Summary" subtitle={`${scoreLabel(score)} day · ${formatPercent(score / 100)}`} />
            <Card>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 3, borderRadius: 2, backgroundColor: colors.primary }} />
                <AppText variant="body" color="secondary" style={{ flex: 1 }}>
                  {summary}
                </AppText>
              </View>
              <Pressable
                onPress={() => open('/analytics')}
                accessibilityRole="button"
                style={({ pressed }) => [styles.linkRow, { marginTop: 12, opacity: pressed ? 0.6 : 1 }]}>
                <AppText variant="label" color="primary">
                  View your analytics
                </AppText>
                <Ionicons name="arrow-forward" size={15} color={colors.primary} />
              </Pressable>
            </Card>
          </View>
        );
      }

      case 'quickActions':
        return (
          <View key={widgetId} style={{ gap: 10 }}>
            <SectionTitle title="Quick actions" subtitle="Capture and begin" />
            <View style={styles.quickGrid}>
              <QuickAction icon="add-circle-outline" label="New task" onPress={() => open(`/tasks/form?dueDate=${data.todayKey}`)} />
              <QuickAction icon="calendar-outline" label="New event" onPress={() => open(`/calendar/form?date=${data.todayKey}`)} />
              <QuickAction icon="timer-outline" label="Focus timer" onPress={() => open('/(tabs)/focus')} />
              <QuickAction icon="shield-checkmark-outline" label="Focus Shield" onPress={() => open('/focus-shield')} />
              <QuickAction icon="notifications-outline" label="Reminders" onPress={() => open('/reminders')} />
              <QuickAction icon="flag-outline" label="Goals" onPress={() => open('/goals')} />
            </View>
          </View>
        );

      default:
        return null;
    }
  };

  return (
    <TabScreen refreshing={refreshing} onRefresh={refresh} bottomPadding={118}>
      <PageHeader
        title={`${getGreeting(new Date(now))}${profile.displayName ? `, ${profile.displayName}` : ''}`}
        subtitle={new Date(now).toLocaleDateString(undefined, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })}
        right={
          <>
            <IconButton icon="color-palette-outline" accessibilityLabel="Appearance Studio" onPress={() => open('/appearance')} />
            <IconButton icon="settings-outline" accessibilityLabel="Settings" onPress={() => open('/settings')} />
          </>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      {loading && !data ? (
        <Card>
          <LoadingState label="Gathering your day…" />
        </Card>
      ) : data ? (
        data.widgets.filter((widget) => widget.visible).length === 0 ? (
          <Card>
            <EmptyState
              icon="grid-outline"
              title="Your dashboard is empty"
              message="Choose which widgets appear on Home in Appearance Studio."
              actionLabel="Open Appearance Studio"
              onAction={() => open('/appearance')}
            />
          </Card>
        ) : (
          data.widgets
            .filter((widget) => widget.visible)
            .map((widget, index) => (
              <FadeInView key={widget.widgetId} delay={index * 45}>
                {renderWidget(widget.widgetId)}
              </FadeInView>
            ))
        )
      ) : null}
    </TabScreen>
  );
}

function OverviewStat({ icon, label, value, tint }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; tint: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.overviewStat}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: theme.colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={15} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="caption" color="secondary" numberOfLines={1}>
          {label}
        </AppText>
        <AppText variant="small" weight="700" numberOfLines={1}>
          {value}
        </AppText>
      </View>
    </View>
  );
}

function EventRow({ occurrence, isLast, onPress }: { occurrence: EventOccurrence; isLast: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  const { event } = occurrence;
  const date = new Date(occurrence.occurrenceStart);
  const todayKey = toDateKey(new Date());
  const startKey = toDateKey(date);
  const tomorrowKey = toDateKey(new Date(Date.now() + 86_400_000));
  const dayLabel = startKey === todayKey ? 'Today' : startKey === tomorrowKey ? 'Tomorrow' : formatDateKey(startKey, 'short');
  const timeLabel = event.allDay ? 'All day' : formatTimestamp(occurrence.occurrenceStart);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${dayLabel} ${timeLabel}`}
      style={({ pressed }) => [
        styles.eventRow,
        {
          paddingVertical: theme.layout.compact ? 9 : 11,
          borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.divider,
          opacity: pressed ? 0.65 : 1,
        },
      ]}>
      <View style={{ width: 4, height: 36, borderRadius: 2, backgroundColor: event.color }} />
      <View style={styles.flex}>
        <AppText variant="body" weight="600" numberOfLines={1}>
          {event.title}
        </AppText>
        <AppText variant="caption" color="secondary" numberOfLines={1}>
          {dayLabel} · {timeLabel}
          {event.location ? ` · ${event.location}` : ''}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.colors.muted} />
    </Pressable>
  );
}

function QuickAction({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        theme.card,
        styles.quickAction,
        { borderRadius: theme.radii.lg, padding: theme.layout.compact ? 12 : 14, opacity: pressed ? 0.7 : 1 },
      ]}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <AppText variant="small" weight="600" numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overviewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  overviewStats: { flex: 1, gap: 10 },
  overviewStat: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  checkbox: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 3, marginTop: 2 },
  habitRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  focusTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  activeTimer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, paddingVertical: 8, marginTop: 10 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickAction: { width: '48%', flexGrow: 1, flexBasis: 140, flexDirection: 'row', alignItems: 'center', gap: 10 },
});

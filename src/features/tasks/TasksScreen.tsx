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
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { PageHeader, TabScreen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { PRIORITIES, TASK_RECURRENCE_LABEL, priorityMeta } from '@/constants/options';
import { deleteTask, listTasks, setTaskCompleted } from '@/repositories/tasksRepository';
import type { Task } from '@/types/models';
import { formatDateKey, formatTimeString, toDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/id';

type TaskView = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed' | 'project' | 'priority';
type SortKey = 'due' | 'priority' | 'created' | 'title';

const VIEWS: { value: TaskView; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'today', label: 'Today' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'completed', label: 'Completed' },
  { value: 'project', label: 'By project' },
  { value: 'priority', label: 'By priority' },
];

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'due', label: 'Due date' },
  { value: 'priority', label: 'Priority' },
  { value: 'created', label: 'Newest' },
  { value: 'title', label: 'A–Z' },
];

function dueSortValue(task: Task): number {
  if (!task.dueDate) return Number.MAX_SAFE_INTEGER;
  const date = new Date(`${task.dueDate}T${task.dueTime ?? '23:59'}:00`).getTime();
  return Number.isFinite(date) ? date : Number.MAX_SAFE_INTEGER;
}

function compareTasks(a: Task, b: Task, sort: SortKey): number {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  switch (sort) {
    case 'priority': {
      const rank = priorityMeta(b.priority).rank - priorityMeta(a.priority).rank;
      if (rank !== 0) return rank;
      return dueSortValue(a) - dueSortValue(b);
    }
    case 'created':
      return b.createdAt - a.createdAt;
    case 'title':
      return a.title.localeCompare(b.title);
    case 'due':
    default:
      return dueSortValue(a) - dueSortValue(b) || priorityMeta(b.priority).rank - priorityMeta(a.priority).rank;
  }
}

interface TaskSection {
  key: string;
  title: string | null;
  subtitle?: string;
  accent?: string;
  data: Task[];
}

export function TasksScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const now = useNow(60_000);
  const todayKey = toDateKey(now);
  const [view, setView] = useState<TaskView>('all');
  const [sort, setSort] = useState<SortKey>('due');
  const [search, setSearch] = useState('');
  const { data: tasks, loading, refreshing, error, refresh } = useQuery(() => listTasks(), []);
  const openForm = useCallback((params?: { id?: number; dueDate?: string }) => {
    const query = params?.id !== undefined ? `?id=${params.id}` : params?.dueDate ? `?dueDate=${params.dueDate}` : '';
    router.push(`/tasks/form${query}` as Href);
  }, [router]);

  const counts = useMemo(() => {
    const list = tasks ?? [];
    const open = list.filter((task) => !task.completed);
    return {
      open: open.length,
      overdue: open.filter((task) => task.dueDate && task.dueDate < todayKey).length,
      today: open.filter((task) => task.dueDate === todayKey).length,
      completed: list.length - open.length,
    };
  }, [tasks, todayKey]);

  const sections = useMemo<TaskSection[]>(() => {
    const list = tasks ?? [];
    const query = search.trim().toLowerCase();
    let filtered = list.filter((task) => {
      switch (view) {
        case 'today':
          return !task.completed && task.dueDate === todayKey;
        case 'upcoming':
          return !task.completed && !!task.dueDate && task.dueDate > todayKey;
        case 'overdue':
          return !task.completed && !!task.dueDate && task.dueDate < todayKey;
        case 'completed':
          return task.completed;
        case 'project':
        case 'priority':
          return !task.completed;
        case 'all':
        default:
          return true;
      }
    });
    if (query) {
      filtered = filtered.filter((task) =>
        [task.title, task.notes, task.category, task.projectName ?? ''].some((text) => text.toLowerCase().includes(query)),
      );
    }
    const sorted = [...filtered].sort((a, b) => compareTasks(a, b, sort));

    if (view === 'project') {
      const groups = new Map<string, Task[]>();
      for (const task of sorted) {
        const name = task.projectName ?? 'No project';
        const existing = groups.get(name);
        if (existing) existing.push(task);
        else groups.set(name, [task]);
      }
      return Array.from(groups.entries())
        .sort(([a], [b]) => {
          if (a === 'No project') return 1;
          if (b === 'No project') return -1;
          return a.localeCompare(b);
        })
        .map(([name, data]) => ({
          key: `project-${name}`,
          title: name,
          subtitle: `${data.length} task${data.length === 1 ? '' : 's'}`,
          accent: data[0]?.projectColor ?? colors.muted,
          data,
        }));
    }

    if (view === 'priority') {
      return PRIORITIES.map((priority) => ({
        key: `priority-${priority.value}`,
        title: priority.label,
        subtitle: `${sorted.filter((task) => task.priority === priority.value).length} task${
          sorted.filter((task) => task.priority === priority.value).length === 1 ? '' : 's'
        }`,
        accent: priority.color,
        data: sorted.filter((task) => task.priority === priority.value),
      })).filter((section) => section.data.length > 0);
    }

    return [{ key: 'flat', title: null, data: sorted }];
  }, [tasks, view, sort, search, todayKey, colors.muted]);

  const totalVisible = sections.reduce((sum, section) => sum + section.data.length, 0);

  const handleToggle = useCallback(
    async (task: Task) => {
      try {
        const result = await setTaskCompleted(task.id, !task.completed);
        if (!task.completed) {
          toast(result.generatedTaskId ? 'Completed. Next recurring task created.' : 'Task completed.', 'success');
        } else {
          toast('Task moved back to open.', 'default');
        }
      } catch (e) {
        toast(errorMessage(e, 'Could not update this task.'), 'error');
      }
    },
    [toast],
  );

  const handleDelete = useCallback(
    async (task: Task) => {
      const ok = await confirm({
        title: 'Delete task?',
        message: `“${task.title}” and its subtasks will be permanently removed.`,
        confirmLabel: 'Delete',
        destructive: true,
      });
      if (!ok) return;
      try {
        await deleteTask(task.id);
        toast('Task deleted.', 'success');
      } catch (e) {
        toast(errorMessage(e, 'Could not delete this task.'), 'error');
      }
    },
    [confirm, toast],
  );

  const hasAnyTasks = (tasks?.length ?? 0) > 0;
  const isFiltering = search.trim().length > 0 || view !== 'all';

  const renderTask = (task: Task) => {
    const priority = priorityMeta(task.priority);
    const overdue = !task.completed && !!task.dueDate && task.dueDate < todayKey;
    const dueToday = !task.completed && task.dueDate === todayKey;
    const doneSubtasks = task.subtasks.filter((subtask) => subtask.completed).length;
    return (
      <View key={task.id} style={[styles.taskRow, { paddingVertical: theme.layout.compact ? 9 : 12 }]}>
        <Pressable
          onPress={() => void handleToggle(task)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: task.completed }}
          accessibilityLabel={`${task.completed ? 'Reopen' : 'Complete'} ${task.title}`}
          hitSlop={8}
          style={[
            styles.checkbox,
            {
              borderColor: priority.color,
              backgroundColor: task.completed ? colors.primary : 'transparent',
              borderRadius: 12,
            },
          ]}>
          {task.completed ? (
            <Ionicons name="checkmark" size={15} color={colors.onPrimary} />
          ) : (
            <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: priority.color }} />
          )}
        </Pressable>

        <Pressable
          style={styles.flex}
          onPress={() => openForm({ id: task.id })}
          onLongPress={() => void handleDelete(task)}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${task.title}`}>
          <AppText
            variant="body"
            weight="600"
            numberOfLines={2}
            style={task.completed ? { textDecorationLine: 'line-through', color: colors.muted } : undefined}>
            {task.title}
          </AppText>
          <View style={styles.metaRow}>
            {task.dueDate ? (
              <View style={styles.metaItem}>
                <Ionicons name="calendar-outline" size={12} color={overdue ? colors.danger : colors.muted} />
                <AppText variant="caption" style={{ color: overdue ? colors.danger : dueToday ? colors.primary : colors.textSecondary, fontWeight: dueToday || overdue ? '700' : '400' }}>
                  {overdue ? 'Overdue · ' : dueToday ? 'Today' : ''}
                  {overdue ? formatDateKey(task.dueDate, 'short') : ''}
                  {task.dueTime ? `${overdue || dueToday ? ' · ' : ''}${formatTimeString(task.dueTime)}` : ''}
                </AppText>
              </View>
            ) : null}
            {task.projectName ? (
              <View style={styles.metaItem}>
                <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: task.projectColor ?? colors.muted }} />
                <AppText variant="caption" color="secondary" numberOfLines={1}>
                  {task.projectName}
                </AppText>
              </View>
            ) : null}
            {task.subtasks.length > 0 ? (
              <View style={styles.metaItem}>
                <Ionicons name="list-outline" size={12} color={colors.muted} />
                <AppText variant="caption" color="secondary">
                  {doneSubtasks}/{task.subtasks.length}
                </AppText>
              </View>
            ) : null}
            {task.recurrence !== 'none' ? (
              <View style={styles.metaItem}>
                <Ionicons name="repeat" size={12} color={colors.muted} />
                <AppText variant="caption" color="secondary">
                  {TASK_RECURRENCE_LABEL[task.recurrence]}
                </AppText>
              </View>
            ) : null}
          </View>
        </Pressable>

        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Chip label={priority.label} size="sm" color={priority.color} selected={task.priority === 'urgent' || task.priority === 'high'} />
          {task.reminderMinutes !== null && !task.completed ? (
            <Ionicons name="notifications-outline" size={13} color={colors.muted} />
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <TabScreen refreshing={refreshing} onRefresh={refresh} bottomPadding={118}>
      <PageHeader
        title="Tasks"
        subtitle={
          hasAnyTasks
            ? `${counts.open} open${counts.overdue > 0 ? ` · ${counts.overdue} overdue` : ''} · ${counts.completed} done`
            : 'Capture what matters, one step at a time'
        }
        right={
          <IconButton
            icon="add"
            accessibilityLabel="Add task"
            backgroundColor={colors.primary}
            color={colors.onPrimary}
            onPress={() => openForm(view === 'today' ? { dueDate: todayKey } : undefined)}
          />
        }
      />

      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      <View style={{ gap: 10 }}>
        <TextField
          value={search}
          onChangeText={setSearch}
          placeholder="Search tasks, notes, projects…"
          icon="search-outline"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Search tasks"
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppText variant="label" color="muted">
            Sort
          </AppText>
          <View style={styles.flex}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {SORTS.map((option) => (
                <Chip
                  key={option.value}
                  label={option.label}
                  size="sm"
                  selected={sort === option.value}
                  onPress={() => setSort(option.value)}
                />
              ))}
            </View>
          </View>
        </View>
      </View>

      <View style={{ marginHorizontal: -theme.layout.pagePadding }}>
        <ScrollViewHorizontalChips value={view} onChange={setView} counts={counts} />
      </View>

      {loading && !tasks ? (
        <Card>
          <LoadingState label="Loading your tasks…" />
        </Card>
      ) : !hasAnyTasks ? (
        <Card>
          <EmptyState
            icon="checkbox-outline"
            title="No tasks yet"
            message="Add your first task and KAIROS will keep it, its due date and reminders in one calm place."
            actionLabel="Add a task"
            onAction={() => openForm()}
          />
        </Card>
      ) : totalVisible === 0 ? (
        <Card>
          <EmptyState
            icon="search-outline"
            title="No tasks here"
            message={isFiltering ? 'Try a different view or clear your search.' : 'Nothing to show in this view.'}
            actionLabel={isFiltering ? 'Clear filters' : undefined}
            actionVariant="soft"
            onAction={
              isFiltering
                ? () => {
                    setSearch('');
                    setView('all');
                  }
                : undefined
            }
          />
        </Card>
      ) : (
        <FadeInView key={`${view}-${sort}-${search}`}>
          <View style={{ gap: 14 }}>
            {sections.map((section) => (
              <View key={section.key} style={{ gap: 8 }}>
                {section.title ? (
                  <View style={styles.sectionHeader}>
                    {section.accent ? (
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: section.accent }} />
                    ) : null}
                    <AppText variant="subheading" style={{ flex: 1 }} numberOfLines={1}>
                      {section.title}
                    </AppText>
                    <AppText variant="caption" color="secondary">
                      {section.subtitle}
                    </AppText>
                  </View>
                ) : null}
                <Card padding={theme.layout.compact ? 10 : 14}>
                  {section.data.map((task, index) => (
                    <React.Fragment key={task.id}>
                      {renderTask(task)}
                      {index < section.data.length - 1 ? (
                        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                      ) : null}
                    </React.Fragment>
                  ))}
                </Card>
              </View>
            ))}
            <AppText variant="caption" color="muted" align="center">
              Tap to edit · long-press a task to delete
            </AppText>
          </View>
        </FadeInView>
      )}
    </TabScreen>
  );
}

function ScrollViewHorizontalChips({
  value,
  onChange,
  counts,
}: {
  value: TaskView;
  onChange: (view: TaskView) => void;
  counts: { open: number; overdue: number; today: number; completed: number };
}) {
  const { theme } = useTheme();
  const labelFor = (view: TaskView, label: string): string => {
    if (view === 'all') return `${label} (${counts.open + counts.completed})`;
    if (view === 'today') return `${label} (${counts.today})`;
    if (view === 'overdue') return `${label} (${counts.overdue})`;
    if (view === 'completed') return `${label} (${counts.completed})`;
    return label;
  };
  return (
    <View style={{ paddingHorizontal: theme.layout.pagePadding }}>
      <View style={styles.chipScroll}>
        {VIEWS.map((option) => (
          <Chip
            key={option.value}
            label={labelFor(option.value, option.label)}
            size="sm"
            selected={value === option.value}
            onPress={() => onChange(option.value)}
            style={value === option.value ? { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary } : undefined}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  taskRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  checkbox: { width: 24, height: 24, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 0 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 2 },
  chipScroll: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});

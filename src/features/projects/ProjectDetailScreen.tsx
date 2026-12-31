import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTheme, readableOn } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { RingProgress } from '@/components/Progress';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { SectionTitle } from '@/components/SectionTitle';
import { asIconName, priorityMeta, PROJECT_STATUS_LABEL } from '@/constants/options';
import { getProject, setProjectStatus } from '@/repositories/projectsRepository';
import { listTasks, setTaskCompleted } from '@/repositories/tasksRepository';
import type { ProjectSummary, Task } from '@/types/models';
import { formatDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/id';

interface DetailData {
  project: ProjectSummary | null;
  tasks: Task[];
}

export function ProjectDetailScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const params = useLocalSearchParams<{ id?: string }>();
  const projectId = Number(params.id);

  const { data, loading, refreshing, error, refresh } = useQuery<DetailData>(async () => {
    if (!Number.isFinite(projectId)) return { project: null, tasks: [] };
    const [project, tasks] = await Promise.all([getProject(projectId), listTasks()]);
    return { project, tasks: tasks.filter((task) => task.projectId === projectId) };
  }, [projectId]);

  const project = data?.project ?? null;
  const tasks = data?.tasks ?? [];
  const sortedTasks = useMemo(
    () => [...tasks].sort((a, b) => Number(a.completed) - Number(b.completed) || priorityMeta(b.priority).rank - priorityMeta(a.priority).rank),
    [tasks],
  );
  const ratio = project && project.totalTasks > 0 ? project.completedTasks / project.totalTasks : 0;

  const handleToggleStatus = async () => {
    if (!project) return;
    const next = project.status === 'completed' ? 'active' : 'completed';
    try {
      await setProjectStatus(project.id, next);
      toast(next === 'completed' ? 'Project marked complete.' : 'Project reopened.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Could not update the project.'), 'error');
    }
  };

  const handleToggleTask = async (task: Task) => {
    try {
      const result = await setTaskCompleted(task.id, !task.completed);
      if (!task.completed) {
        toast(result.generatedTaskId ? 'Task completed. Next recurring task created.' : 'Task completed.', 'success');
      }
    } catch (e) {
      toast(errorMessage(e, 'Could not update this task.'), 'error');
    }
  };

  const handleCompleteAll = async () => {
    const openTasks = tasks.filter((task) => !task.completed);
    if (openTasks.length === 0) return;
    const ok = await confirm({
      title: 'Complete all tasks?',
      message: `Mark ${openTasks.length} open task${openTasks.length === 1 ? '' : 's'} as complete? Recurring tasks will create their next occurrence.`,
      confirmLabel: 'Complete all',
    });
    if (!ok) return;
    try {
      for (const task of openTasks) {
        await setTaskCompleted(task.id, true);
      }
      toast('All project tasks completed.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Could not complete every task.'), 'error');
    }
  };

  return (
    <StackScreen
      title={project?.name ?? 'Project'}
      subtitle={project ? PROJECT_STATUS_LABEL[project.status] : undefined}
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        project ? (
          <IconButton
            icon="create-outline"
            accessibilityLabel="Edit project"
            onPress={() => router.push(`/projects/form?id=${project.id}` as Href)}
          />
        ) : null
      }>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {loading && !data ? (
        <Card>
          <LoadingState label="Loading project…" />
        </Card>
      ) : !project ? (
        <Card>
          <EmptyState
            icon="folder-open-outline"
            title="Project not found"
            message="This project may have been deleted."
            actionLabel="Back to projects"
            onAction={() => router.replace('/projects' as Href)}
          />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: theme.radii.lg,
                  backgroundColor: project.color,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Ionicons name={asIconName(project.icon, 'folder-outline')} size={28} color={readableOn(project.color)} />
              </View>
              <View style={styles.flex}>
                <AppText variant="subheading" numberOfLines={2}>
                  {project.name}
                </AppText>
                <View style={{ flexDirection: 'row', marginTop: 5 }}>
                  <Chip
                    label={PROJECT_STATUS_LABEL[project.status]}
                    size="sm"
                    selected
                    color={project.status === 'completed' ? colors.success : colors.primary}
                  />
                </View>
              </View>
              <RingProgress
                progress={ratio}
                size={68}
                strokeWidth={7}
                color={project.color}
                label={`${Math.round(ratio * 100)}%`}
              />
            </View>
            {project.description ? (
              <AppText variant="body" color="secondary" style={{ marginTop: 14 }}>
                {project.description}
              </AppText>
            ) : null}
            <View style={[styles.metaRow, { marginTop: 14 }]}>
              <View style={styles.metaItem}>
                <Ionicons name="play-outline" size={14} color={colors.muted} />
                <AppText variant="caption" color="secondary">
                  {project.startDate ? formatDateKey(project.startDate, 'medium') : 'No start date'}
                </AppText>
              </View>
              <View style={styles.metaItem}>
                <Ionicons name="flag-outline" size={14} color={colors.muted} />
                <AppText variant="caption" color="secondary">
                  {project.deadline ? `Due ${formatDateKey(project.deadline, 'medium')}` : 'No deadline'}
                </AppText>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <Button
                label={project.status === 'completed' ? 'Reopen project' : 'Mark complete'}
                icon={project.status === 'completed' ? 'refresh-outline' : 'checkmark-done-outline'}
                variant={project.status === 'completed' ? 'secondary' : 'primary'}
                onPress={() => void handleToggleStatus()}
                style={{ flex: 1 }}
              />
              <Button
                label="Add task"
                icon="add-outline"
                variant="soft"
                onPress={() => router.push(`/tasks/form?projectId=${project.id}` as Href)}
                style={{ flex: 1 }}
              />
            </View>
          </Card>

          <View style={{ gap: 10 }}>
            <SectionTitle
              title="Tasks"
              subtitle={
                project.totalTasks === 0
                  ? 'No tasks in this project yet'
                  : `${project.completedTasks} of ${project.totalTasks} complete`
              }
              actionLabel={tasks.some((task) => !task.completed) ? 'Complete all' : undefined}
              onAction={tasks.some((task) => !task.completed) ? () => void handleCompleteAll() : undefined}
            />
            {sortedTasks.length === 0 ? (
              <Card>
                <EmptyState
                  compact
                  icon="checkbox-outline"
                  title="Break it into steps"
                  message="Add tasks to this project and progress updates automatically."
                  actionLabel="Add first task"
                  onAction={() => router.push(`/tasks/form?projectId=${project.id}` as Href)}
                />
              </Card>
            ) : (
              <Card padding={theme.layout.compact ? 10 : 14}>
                {sortedTasks.map((task, index) => {
                  const priority = priorityMeta(task.priority);
                  return (
                    <View key={task.id}>
                      <View style={[styles.taskRow, { paddingVertical: theme.layout.compact ? 9 : 11 }]}>
                        <Pressable
                          onPress={() => void handleToggleTask(task)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: task.completed }}
                          accessibilityLabel={`${task.completed ? 'Reopen' : 'Complete'} ${task.title}`}
                          hitSlop={8}
                          style={[
                            styles.checkbox,
                            {
                              borderColor: priority.color,
                              backgroundColor: task.completed ? project.color : 'transparent',
                            },
                          ]}>
                          {task.completed ? <Ionicons name="checkmark" size={15} color={readableOn(project.color)} /> : null}
                        </Pressable>
                        <Pressable
                          style={styles.flex}
                          onPress={() => router.push(`/tasks/form?id=${task.id}` as Href)}
                          accessibilityRole="button"
                          accessibilityLabel={`Edit ${task.title}`}>
                          <AppText
                            variant="body"
                            weight="600"
                            numberOfLines={2}
                            style={task.completed ? { textDecorationLine: 'line-through', color: colors.muted } : undefined}>
                            {task.title}
                          </AppText>
                          <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
                            {priority.label}
                            {task.dueDate ? ` · due ${formatDateKey(task.dueDate, 'short')}` : ''}
                            {task.subtasks.length > 0
                              ? ` · ${task.subtasks.filter((subtask) => subtask.completed).length}/${task.subtasks.length} steps`
                              : ''}
                          </AppText>
                        </Pressable>
                        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                      </View>
                      {index < sortedTasks.length - 1 ? (
                        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                      ) : null}
                    </View>
                  );
                })}
              </Card>
            )}
          </View>
        </>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  checkbox: { width: 23, height: 23, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});

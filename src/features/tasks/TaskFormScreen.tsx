import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { Chip } from '@/components/Chip';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { DateField, TimeField } from '@/components/FormPickers';
import { ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import {
  PRIORITIES,
  REMINDER_OFFSETS,
  TASK_CATEGORIES,
  TASK_RECURRENCES,
  priorityMeta,
} from '@/constants/options';
import { createTask, deleteTask, getTask, updateTask } from '@/repositories/tasksRepository';
import { listProjects } from '@/repositories/projectsRepository';
import type { Priority, ProjectSummary, Task, TaskInput, TaskRecurrence } from '@/types/models';
import { errorMessage } from '@/utils/id';

interface DraftSubtask {
  key: string;
  title: string;
  completed: boolean;
}

interface FormQuery {
  task: Task | null;
  projects: ProjectSummary[];
}

export function TaskFormScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const params = useLocalSearchParams<{ id?: string; dueDate?: string; projectId?: string }>();
  const taskId = params.id ? Number(params.id) : null;
  const isEditing = taskId !== null && Number.isFinite(taskId);

  const { data, loading, error, refresh } = useQuery<FormQuery>(async () => {
    const [task, projects] = await Promise.all([
      isEditing && taskId !== null ? getTask(taskId) : Promise.resolve(null),
      listProjects(),
    ]);
    return { task, projects };
  }, [taskId, isEditing]);

  const [initialized, setInitialized] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [dueTime, setDueTime] = useState<string | null>(null);
  const [category, setCategory] = useState(TASK_CATEGORIES[0]);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [reminderMinutes, setReminderMinutes] = useState<number | null>(null);
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('none');
  const [subtasks, setSubtasks] = useState<DraftSubtask[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    if (data.task) {
      const task = data.task;
      setTitle(task.title);
      setNotes(task.notes);
      setPriority(task.priority);
      setDueDate(task.dueDate);
      setDueTime(task.dueTime);
      setCategory(task.category);
      setProjectId(task.projectId);
      setReminderMinutes(task.reminderMinutes);
      setRecurrence(task.recurrence);
      setSubtasks(task.subtasks.map((subtask) => ({ key: `s-${subtask.id}`, title: subtask.title, completed: subtask.completed })));
    } else {
      if (params.dueDate) setDueDate(params.dueDate);
      const projectParam = params.projectId ? Number(params.projectId) : null;
      if (projectParam !== null && Number.isFinite(projectParam)) setProjectId(projectParam);
    }
    setInitialized(true);
  }, [data, initialized, params.dueDate, params.projectId]);

  const activeProjects = useMemo(() => (data?.projects ?? []).filter((project) => project.status === 'active' || project.id === projectId), [data, projectId]);

  const addSubtask = () => {
    const text = newSubtask.trim();
    if (!text) return;
    setSubtasks((prev) => [...prev, { key: `new-${Date.now()}-${prev.length}`, title: text, completed: false }]);
    setNewSubtask('');
  };

  const handleSave = async () => {
    setFormError(null);
    setTitleError(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setTitleError('Give your task a title.');
      return;
    }
    if (reminderMinutes !== null && !dueDate) {
      setFormError('Add a due date to use a reminder, or choose “No reminder”.');
      return;
    }
    if (dueTime && !dueDate) {
      setFormError('Add a due date before setting a due time.');
      return;
    }
    const input: TaskInput = {
      title: cleanTitle,
      notes: notes.trim(),
      priority,
      dueDate,
      dueTime: dueDate ? dueTime : null,
      category,
      projectId,
      reminderMinutes: dueDate ? reminderMinutes : null,
      recurrence: dueDate ? recurrence : 'none',
      subtasks: subtasks.map((subtask) => ({ title: subtask.title, completed: subtask.completed })),
    };
    setSaving(true);
    try {
      if (isEditing && taskId !== null) {
        await updateTask(taskId, input);
        toast('Task updated.', 'success');
      } else {
        await createTask(input);
        toast('Task added.', 'success');
      }
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/tasks' as Href);
    } catch (e) {
      setFormError(errorMessage(e, 'Could not save this task.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEditing || taskId === null) return;
    const ok = await confirm({
      title: 'Delete task?',
      message: `“${title || 'This task'}” and its subtasks will be permanently removed.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteTask(taskId);
      toast('Task deleted.', 'success');
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/tasks' as Href);
    } catch (e) {
      toast(errorMessage(e, 'Could not delete this task.'), 'error');
    }
  };

  return (
    <StackScreen title={isEditing ? 'Edit task' : 'New task'} subtitle={isEditing ? 'Refine the details' : 'What needs to happen?'} refreshing={false} onRefresh={refresh}>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {loading && !data ? (
        <Card>
          <LoadingState />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ gap: 14 }}>
              <TextField
                label="Title"
                value={title}
                onChangeText={(text) => {
                  setTitle(text);
                  if (titleError) setTitleError(null);
                }}
                placeholder="e.g. Draft project proposal"
                required
                maxLength={160}
                error={titleError}
              />
              <View style={{ gap: 8 }}>
                <AppText variant="label" color="secondary">
                  Priority
                </AppText>
                <View style={styles.chipWrap}>
                  {PRIORITIES.map((item) => (
                    <Chip
                      key={item.value}
                      label={item.label}
                      color={item.color}
                      selected={priority === item.value}
                      onPress={() => setPriority(item.value)}
                    />
                  ))}
                </View>
              </View>
            </View>
          </Card>

          <Card>
            <View style={{ gap: 14 }}>
              <AppText variant="subheading">Schedule</AppText>
              <DateField
                label="Due date"
                value={dueDate}
                onChange={(next) => {
                  setDueDate(next);
                  if (!next) {
                    setDueTime(null);
                    setReminderMinutes(null);
                    setRecurrence('none');
                  }
                }}
                allowClear
                placeholder="No due date"
                hint={!dueDate ? 'Optional — add a date to set a time, reminder or repeat.' : undefined}
              />
              {dueDate ? (
                <>
                  <TimeField
                    label="Due time"
                    value={dueTime}
                    onChange={setDueTime}
                    allowClear
                    placeholder="Any time"
                    hint={!dueTime ? 'Reminders use 9:00 AM when no time is set.' : undefined}
                  />
                  <View style={{ gap: 8 }}>
                    <AppText variant="label" color="secondary">
                      Reminder
                    </AppText>
                    <View style={styles.chipWrap}>
                      {REMINDER_OFFSETS.map((item) => (
                        <Chip
                          key={String(item.value)}
                          label={item.label}
                          size="sm"
                          selected={reminderMinutes === item.value}
                          onPress={() => setReminderMinutes(item.value)}
                        />
                      ))}
                    </View>
                  </View>
                  <View style={{ gap: 8 }}>
                    <AppText variant="label" color="secondary">
                      Repeat
                    </AppText>
                    <View style={styles.chipWrap}>
                      {TASK_RECURRENCES.map((item) => (
                        <Chip
                          key={item.value}
                          label={item.label}
                          size="sm"
                          selected={recurrence === item.value}
                          onPress={() => setRecurrence(item.value)}
                        />
                      ))}
                    </View>
                    {recurrence !== 'none' ? (
                      <AppText variant="caption" color="muted">
                        Completing this task creates the next occurrence automatically.
                      </AppText>
                    ) : null}
                  </View>
                </>
              ) : null}
            </View>
          </Card>

          <Card>
            <View style={{ gap: 14 }}>
              <AppText variant="subheading">Organize</AppText>
              <View style={{ gap: 8 }}>
                <AppText variant="label" color="secondary">
                  Category
                </AppText>
                <View style={styles.chipWrap}>
                  {TASK_CATEGORIES.map((item) => (
                    <Chip key={item} label={item} size="sm" selected={category === item} onPress={() => setCategory(item)} />
                  ))}
                </View>
              </View>
              <View style={{ gap: 8 }}>
                <AppText variant="label" color="secondary">
                  Project
                </AppText>
                {activeProjects.length === 0 ? (
                  <AppText variant="caption" color="muted">
                    No projects yet. Create one from the Projects screen to group tasks.
                  </AppText>
                ) : (
                  <View style={styles.chipWrap}>
                    <Chip label="No project" size="sm" selected={projectId === null} onPress={() => setProjectId(null)} />
                    {activeProjects.map((project) => (
                      <Chip
                        key={project.id}
                        label={project.name}
                        icon={project.icon}
                        size="sm"
                        color={project.color}
                        selected={projectId === project.id}
                        onPress={() => setProjectId(project.id)}
                      />
                    ))}
                  </View>
                )}
              </View>
            </View>
          </Card>

          <Card>
            <View style={{ gap: 12 }}>
              <AppText variant="subheading">Subtasks</AppText>
              {subtasks.length === 0 ? (
                <AppText variant="caption" color="muted">
                  Break this task into smaller steps (optional).
                </AppText>
              ) : (
                subtasks.map((subtask, index) => (
                  <View key={subtask.key} style={styles.subtaskRow}>
                    <Pressable
                      onPress={() =>
                        setSubtasks((prev) =>
                          prev.map((item, i) => (i === index ? { ...item, completed: !item.completed } : item)),
                        )
                      }
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: subtask.completed }}
                      accessibilityLabel={`Toggle subtask ${subtask.title}`}
                      hitSlop={8}
                      style={[
                        styles.subtaskCheck,
                        {
                          borderColor: subtask.completed ? theme.colors.primary : theme.colors.border,
                          backgroundColor: subtask.completed ? theme.colors.primary : 'transparent',
                        },
                      ]}>
                      {subtask.completed ? <Ionicons name="checkmark" size={13} color={theme.colors.onPrimary} /> : null}
                    </Pressable>
                    <AppText
                      variant="small"
                      style={[
                        styles.flex,
                        subtask.completed ? { textDecorationLine: 'line-through', color: theme.colors.muted } : undefined,
                      ]}>
                      {subtask.title}
                    </AppText>
                    <IconButton
                      icon="close-outline"
                      accessibilityLabel={`Remove subtask ${subtask.title}`}
                      size={30}
                      iconSize={16}
                      color={theme.colors.muted}
                      backgroundColor="transparent"
                      onPress={() => setSubtasks((prev) => prev.filter((_, i) => i !== index))}
                    />
                  </View>
                ))
              )}
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <TextField
                  containerStyle={{ flex: 1 }}
                  value={newSubtask}
                  onChangeText={setNewSubtask}
                  placeholder="Add a step…"
                  maxLength={160}
                  returnKeyType="done"
                  onSubmitEditing={addSubtask}
                />
                <Button label="Add" icon="add-outline" variant="soft" onPress={addSubtask} disabled={!newSubtask.trim()} />
              </View>
            </View>
          </Card>

          <Card>
            <TextField
              label="Notes"
              value={notes}
              onChangeText={setNotes}
              placeholder="Details, context or links"
              multiline
              maxLength={4000}
            />
          </Card>

          {formError ? <ErrorBanner message={formError} /> : null}

          <Button
            label={isEditing ? 'Save changes' : 'Add task'}
            icon="checkmark-outline"
            onPress={() => void handleSave()}
            loading={saving}
            size="lg"
            fullWidth
          />
          {isEditing ? (
            <Button label="Delete task" icon="trash-outline" variant="danger" onPress={() => void handleDelete()} fullWidth />
          ) : null}
          <AppText variant="caption" color="muted" align="center">
            Current priority: {priorityMeta(priority).label}
          </AppText>
        </>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  subtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  subtaskCheck: { width: 21, height: 21, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});

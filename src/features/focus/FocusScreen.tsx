import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useNow } from '@/hooks/useNow';
import { useSettings } from '@/providers/SettingsProvider';
import { useFeedback } from '@/providers/FeedbackProvider';
import { useFocusTimer, type FocusTimerKind } from '@/providers/FocusTimerProvider';
import { useFocusShield } from '@/providers/FocusShieldProvider';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Chip } from '@/components/Chip';
import { RingProgress } from '@/components/Progress';
import { PageHeader, TabScreen } from '@/components/Screen';
import { SectionTitle } from '@/components/SectionTitle';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Stepper } from '@/components/Stepper';
import { SwitchRow } from '@/components/SwitchRow';
import { TextField } from '@/components/TextField';
import { ErrorBanner } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { FOCUS_MODE_LABEL } from '@/constants/options';
import { listFocusSessions, FOCUS_TYPES } from '@/repositories/focusRepository';
import { listTasks } from '@/repositories/tasksRepository';
import { listProjects } from '@/repositories/projectsRepository';
import type { FocusSession, ProjectSummary, Task } from '@/types/models';
import { formatClock, formatDuration, formatTimestamp, dayStartMs, dayEndMs, toDateKey } from '@/utils/date';

const KIND_OPTIONS: { value: FocusTimerKind; label: string; icon: string }[] = [
  { value: 'pomodoro', label: 'Pomodoro', icon: 'timer-outline' },
  { value: 'short_break', label: 'Short break', icon: 'cafe-outline' },
  { value: 'long_break', label: 'Long break', icon: 'moon-outline' },
  { value: 'custom', label: 'Custom', icon: 'hourglass-outline' },
  { value: 'stopwatch', label: 'Stopwatch', icon: 'stopwatch-outline' },
];

const KIND_LABEL: Record<FocusTimerKind, string> = {
  pomodoro: 'Pomodoro',
  short_break: 'Short break',
  long_break: 'Long break',
  custom: 'Custom timer',
  stopwatch: 'Stopwatch',
};

interface FocusData {
  tasks: Task[];
  projects: ProjectSummary[];
  sessions: FocusSession[];
}

async function loadFocusData(): Promise<FocusData> {
  const [tasks, projects, sessions] = await Promise.all([listTasks(), listProjects(), listFocusSessions(500)]);
  return { tasks, projects, sessions };
}

export function FocusScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { focusSettings, updateFocusSettings } = useSettings();
  const { confirm, toast } = useFeedback();
  const {
    ready,
    kind,
    status,
    plannedSeconds,
    remainingSeconds,
    elapsedSeconds,
    progress,
    taskId,
    projectId,
    label,
    cycleCount,
    startKind,
    pause,
    resume,
    reset,
    finishStopwatch,
    selectKind,
    setContext,
  } = useFocusTimer();
  const { supported: shieldSupported, state: shieldState } = useFocusShield();
  const now = useNow(30_000);
  const todayKey = toDateKey(now);
  const { data, loading, refreshing, error, refresh } = useQuery(() => loadFocusData(), []);
  const [picker, setPicker] = useState<'task' | 'project' | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [customLabel, setCustomLabel] = useState('');

  const running = status === 'running';
  const paused = status === 'paused';
  const active = running || paused;
  const isStopwatch = kind === 'stopwatch';

  // Keep the custom label in sync with the persisted timer context when no task/project is selected.
  useEffect(() => {
    if (taskId === null && projectId === null) setCustomLabel(label ?? '');
  }, [taskId, projectId, label]);

  const selectedTask = useMemo(() => data?.tasks.find((task) => task.id === taskId) ?? null, [data, taskId]);
  const selectedProject = useMemo(() => data?.projects.find((project) => project.id === projectId) ?? null, [data, projectId]);

  const openTasks = useMemo(() => (data?.tasks ?? []).filter((task) => !task.completed), [data]);
  const activeProjects = useMemo(
    () => (data?.projects ?? []).filter((project) => project.status === 'active' || project.id === projectId),
    [data, projectId],
  );

  const applyContext = useCallback(
    (nextTaskId: number | null, nextProjectId: number | null) => {
      const task = data?.tasks.find((item) => item.id === nextTaskId) ?? null;
      const project = data?.projects.find((item) => item.id === nextProjectId) ?? null;
      const nextLabel = task?.title ?? project?.name ?? (nextTaskId === null && nextProjectId === null ? customLabel.trim() || null : null);
      setContext({ taskId: nextTaskId, projectId: nextProjectId, label: nextLabel });
    },
    [data, customLabel, setContext],
  );

  const handlePickTask = (task: Task | null) => {
    setPicker(null);
    setPickerSearch('');
    if (!task) {
      applyContext(null, projectId);
      return;
    }
    applyContext(task.id, projectId ?? task.projectId ?? null);
  };

  const handlePickProject = (project: ProjectSummary | null) => {
    setPicker(null);
    setPickerSearch('');
    applyContext(taskId, project?.id ?? null);
  };

  const handleCustomLabelChange = (text: string) => {
    setCustomLabel(text);
    setContext({ taskId: null, projectId: null, label: text.trim() || null });
  };

  const clearContext = () => {
    setCustomLabel('');
    setContext({ taskId: null, projectId: null, label: null });
  };

  const handleStart = () => {
    if (status !== 'idle') return;
    startKind(kind);
  };

  const handleReset = async () => {
    if (!active) return;
    const ok = await confirm({
      title: isStopwatch ? 'Discard stopwatch?' : 'Reset timer?',
      message: isStopwatch
        ? 'The elapsed time will not be saved to your focus history.'
        : 'The current session will be abandoned and not saved to your focus history.',
      confirmLabel: isStopwatch ? 'Discard' : 'Reset',
      cancelLabel: 'Keep going',
      destructive: true,
    });
    if (ok) reset();
  };

  const handleFinishStopwatch = () => {
    if (!isStopwatch || !active) return;
    if (elapsedSeconds < 1) {
      toast('Run the stopwatch for at least a second before saving.', 'default');
      return;
    }
    finishStopwatch();
  };

  const handleSelectKind = (next: FocusTimerKind) => {
    if (active) {
      toast('Reset the current timer before switching modes.', 'default');
      return;
    }
    selectKind(next);
  };

  const todayStats = useMemo(() => {
    if (!data) return { focusSeconds: 0, sessions: 0 };
    const start = dayStartMs(now);
    const end = dayEndMs(now);
    const todays = data.sessions.filter(
      (session) => FOCUS_TYPES.includes(session.sessionType) && session.endedAt >= start && session.endedAt <= end,
    );
    return {
      focusSeconds: todays.reduce((sum, session) => sum + session.actualSeconds, 0),
      sessions: todays.length,
    };
  }, [data, now]);

  const recentSessions = useMemo(() => (data?.sessions ?? []).slice(0, 4), [data]);

  const displayTime = isStopwatch ? formatClock(elapsedSeconds) : formatClock(remainingSeconds);
  const ringProgress = isStopwatch
    ? active
      ? (elapsedSeconds % 60) / 60
      : 0
    : progress ?? 0;
  const ringColor = isStopwatch ? colors.info : status === 'idle' ? colors.primary : colors.primary;

  const shieldRunning = shieldState.status === 'active' || shieldState.status === 'break';
  const contextSummary =
    selectedTask?.title ?? selectedProject?.name ?? (label && label.trim().length > 0 ? label : 'No task or project');

  const pickerItems = useMemo(() => {
    const query = pickerSearch.trim().toLowerCase();
    if (picker === 'task') {
      const items = query ? openTasks.filter((task) => task.title.toLowerCase().includes(query)) : openTasks;
      return items.slice(0, 60);
    }
    if (picker === 'project') {
      return query ? activeProjects.filter((project) => project.name.toLowerCase().includes(query)) : activeProjects;
    }
    return [];
  }, [picker, pickerSearch, openTasks, activeProjects]);

  return (
    <TabScreen refreshing={refreshing} onRefresh={refresh} bottomPadding={118}>
      <PageHeader
        title="Focus"
        subtitle="Deep work, one moment at a time"
        right={
          <>
            <IconButton icon="stats-chart-outline" accessibilityLabel="Focus history" onPress={() => router.push('/focus/history' as Href)} />
            <IconButton icon="shield-checkmark-outline" accessibilityLabel="Focus Shield" onPress={() => router.push('/focus-shield' as Href)} />
          </>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      <Card>
        <SegmentedControl
          options={KIND_OPTIONS}
          value={kind}
          onChange={handleSelectKind}
          scrollable
          size="sm"
          accessibilityLabel="Timer mode"
        />

        <View style={styles.timerWrap}>
          <RingProgress
            progress={Math.max(0, Math.min(1, ringProgress))}
            size={248}
            strokeWidth={13}
            color={ringColor}
            trackColor={colors.surfaceSecondary}>
            <View style={{ alignItems: 'center', gap: 2 }}>
              <AppText variant="number" style={{ fontSize: 50, lineHeight: 56, letterSpacing: -1 }}>
                {displayTime}
              </AppText>
              <AppText variant="caption" color="secondary">
                {KIND_LABEL[kind]}
                {status !== 'idle' ? ` · ${running ? 'running' : 'paused'}` : ''}
              </AppText>
              {kind === 'pomodoro' && cycleCount > 0 ? (
                <AppText variant="caption" color="muted">
                  {cycleCount} completed
                </AppText>
              ) : null}
              {isStopwatch && status === 'idle' ? (
                <AppText variant="caption" color="muted">
                  Counts up · saves on finish
                </AppText>
              ) : null}
            </View>
          </RingProgress>
        </View>

        {kind === 'stopwatch' ? (
          <AppText variant="caption" color="muted" align="center" style={{ marginTop: 2 }}>
            {status === 'idle' ? 'Track open-ended work and save it to your history when you finish.' : 'Elapsed time'}
          </AppText>
        ) : (
          <View style={styles.plannedRow}>
            <Ionicons name="hourglass-outline" size={14} color={colors.muted} />
            <AppText variant="caption" color="secondary">
              {status === 'idle'
                ? `Planned ${formatDuration(plannedSeconds, { compact: true })}`
                : `${formatDuration(Math.max(0, plannedSeconds - remainingSeconds), { compact: true })} of ${formatDuration(plannedSeconds, { compact: true })}`}
            </AppText>
          </View>
        )}

        <View style={styles.controlsRow}>
          {status === 'idle' ? (
            <Button
              label={isStopwatch ? 'Start stopwatch' : 'Start focus'}
              icon="play"
              size="lg"
              onPress={handleStart}
              disabled={!ready}
              style={{ flex: 1 }}
            />
          ) : null}
          {running ? (
            <Button label="Pause" icon="pause" variant="secondary" size="lg" onPress={pause} style={{ flex: 1 }} />
          ) : null}
          {paused ? (
            <Button label="Resume" icon="play" variant="primary" size="lg" onPress={resume} style={{ flex: 1 }} />
          ) : null}
          {active ? (
            isStopwatch ? (
              <Button
                label="Finish & save"
                icon="checkmark-outline"
                variant="success"
                size="lg"
                onPress={handleFinishStopwatch}
                style={{ flex: 1 }}
              />
            ) : null
          ) : null}
        </View>

        {active ? (
          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 10 }}>
            <Button
              label={isStopwatch ? 'Discard' : 'Reset'}
              icon="refresh-outline"
              variant="ghost"
              size="sm"
              onPress={() => void handleReset()}
            />
          </View>
        ) : null}
      </Card>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Focus on" subtitle="Associate this session with a task or project" />
        <Card>
          <View style={styles.contextRow}>
            <View style={[styles.contextIcon, { backgroundColor: colors.primarySoft, borderRadius: theme.radii.md }]}>
              <Ionicons
                name={selectedTask ? 'checkbox-outline' : selectedProject ? 'folder-open-outline' : 'create-outline'}
                size={18}
                color={colors.primary}
              />
            </View>
            <View style={styles.flex}>
              <AppText variant="caption" color="secondary">
                Currently focusing on
              </AppText>
              <AppText variant="body" weight="600" numberOfLines={1}>
                {contextSummary}
              </AppText>
            </View>
            {taskId !== null || projectId !== null || (label !== null && label.length > 0) ? (
              <IconButton icon="close" accessibilityLabel="Clear focus context" size={32} iconSize={16} color={colors.muted} backgroundColor={colors.surfaceSecondary} onPress={clearContext} />
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Button
              label={selectedTask ? 'Change task' : 'Choose task'}
              icon="checkbox-outline"
              variant="secondary"
              size="sm"
              onPress={() => {
                setPickerSearch('');
                setPicker('task');
              }}
              style={{ flex: 1 }}
            />
            <Button
              label={selectedProject ? 'Change project' : 'Choose project'}
              icon="folder-open-outline"
              variant="secondary"
              size="sm"
              onPress={() => {
                setPickerSearch('');
                setPicker('project');
              }}
              style={{ flex: 1 }}
            />
          </View>

          {taskId === null && projectId === null ? (
            <View style={{ marginTop: 12 }}>
              <TextField
                label="Or add a label"
                value={customLabel}
                onChangeText={handleCustomLabelChange}
                placeholder="e.g. Deep reading"
                maxLength={60}
                hint="Stored with the session so you remember what you worked on."
              />
            </View>
          ) : (
            <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
              {selectedTask && selectedProject
                ? 'Sessions are filed under this task, which belongs to the project.'
                : selectedTask
                  ? 'Sessions are filed under this task. You can also attach a project.'
                  : 'Sessions are filed under this project.'}
            </AppText>
          )}
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle
          title="Today"
          subtitle="Focused time recorded from the timer and Focus Shield"
          actionLabel="History"
          onAction={() => router.push('/focus/history' as Href)}
        />
        <Card>
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <AppText variant="heading">{formatDuration(todayStats.focusSeconds, { compact: todayStats.focusSeconds >= 3600 ? false : true })}</AppText>
              <AppText variant="caption" color="secondary">
                Timer focus today
              </AppText>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.divider }]} />
            <View style={styles.stat}>
              <AppText variant="heading">{todayStats.sessions}</AppText>
              <AppText variant="caption" color="secondary">
                Session{todayStats.sessions === 1 ? '' : 's'}
              </AppText>
            </View>
          </View>
          {recentSessions.length > 0 ? (
            <View style={{ marginTop: 12, gap: 8 }}>
              {recentSessions.map((session) => (
                <View key={session.id} style={styles.recentRow}>
                  <Ionicons
                    name={session.sessionType === 'stopwatch' ? 'stopwatch-outline' : FOCUS_TYPES.includes(session.sessionType) ? 'timer-outline' : 'cafe-outline'}
                    size={15}
                    color={FOCUS_TYPES.includes(session.sessionType) ? colors.primary : colors.muted}
                  />
                  <AppText variant="small" style={{ flex: 1 }} numberOfLines={1}>
                    {session.label || session.taskTitle || session.projectName || FOCUS_MODE_LABEL[session.sessionType]}
                  </AppText>
                  <AppText variant="caption" color="secondary">
                    {formatDuration(session.actualSeconds, { compact: true })} · {formatTimestamp(session.endedAt, true)}
                  </AppText>
                </View>
              ))}
            </View>
          ) : (
            <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
              No sessions yet. Start a timer above and your completed focus time will appear here.
            </AppText>
          )}
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Focus Shield" subtitle="Block distracting apps on Android" />
        <Card>
          <View style={styles.contextRow}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: theme.radii.md,
                backgroundColor: shieldRunning ? colors.successSoft : colors.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={shieldRunning ? colors.success : colors.primary}
              />
            </View>
            <View style={styles.flex}>
              <AppText variant="body" weight="600">
                {shieldState.status === 'active'
                  ? `Shield active · ${shieldState.bagName}`
                  : shieldState.status === 'break'
                    ? `On a shield break · ${shieldState.bagName}`
                    : shieldState.status === 'completed'
                      ? 'Session complete'
                      : 'Protect your attention'}
              </AppText>
              <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
                {!shieldSupported
                  ? 'Requires the Android development build with Accessibility and overlay permissions.'
                  : shieldState.status === 'active'
                    ? 'Apps in your chosen bag are blocked until the session ends.'
                    : shieldState.status === 'break'
                      ? 'Blocking resumes automatically when the break ends.'
                      : shieldState.status === 'completed'
                        ? 'Open the completion screen to save your session.'
                        : 'Choose a bag, set a duration and slide to start.'}
              </AppText>
            </View>
          </View>
          <View style={{ marginTop: 12 }}>
            <Button
              label={
                shieldState.status === 'active' || shieldState.status === 'break'
                  ? 'Open active shield'
                  : shieldState.status === 'completed'
                    ? 'View completion'
                    : 'Open Focus Shield'
              }
              icon="shield-checkmark-outline"
              variant="soft"
              onPress={() =>
                router.push(
                  (shieldState.status === 'active' || shieldState.status === 'break'
                    ? '/focus-shield/active'
                    : shieldState.status === 'completed'
                      ? '/focus-shield/complete'
                      : '/focus-shield') as Href,
                )
              }
              fullWidth
            />
          </View>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Timer settings" subtitle="Defaults for new sessions. Changes apply to the next idle timer." />
        <Card>
          <View style={{ gap: 12 }}>
            <Stepper
              label="Pomodoro length"
              value={focusSettings.pomodoroMinutes}
              onChange={(value) => updateFocusSettings({ pomodoroMinutes: value })}
              min={5}
              max={120}
              step={5}
              suffix="min"
            />
            <Stepper
              label="Short break length"
              value={focusSettings.shortBreakMinutes}
              onChange={(value) => updateFocusSettings({ shortBreakMinutes: value })}
              min={1}
              max={60}
              step={1}
              suffix="min"
            />
            <Stepper
              label="Long break length"
              value={focusSettings.longBreakMinutes}
              onChange={(value) => updateFocusSettings({ longBreakMinutes: value })}
              min={5}
              max={120}
              step={5}
              suffix="min"
            />
            <Stepper
              label="Long break every"
              value={focusSettings.longBreakEvery}
              onChange={(value) => updateFocusSettings({ longBreakEvery: value })}
              min={2}
              max={8}
              step={1}
              suffix="pomodoros"
            />
            <Stepper
              label="Custom timer length"
              value={focusSettings.customMinutes}
              onChange={(value) => updateFocusSettings({ customMinutes: value })}
              min={5}
              max={300}
              step={5}
              suffix="min"
            />
          </View>
        </Card>
        <Card padding={theme.layout.compact ? 12 : 16}>
          <SwitchRow
            title="Completion sound"
            description="Play a gentle chime when a timer finishes"
            icon="musical-notes-outline"
            value={focusSettings.soundEnabled}
            onValueChange={(value) => updateFocusSettings({ soundEnabled: value })}
          />
          <SwitchRow
            title="Vibration"
            description="Vibrate when a session completes"
            icon="phone-portrait-outline"
            value={focusSettings.vibrationEnabled}
            onValueChange={(value) => updateFocusSettings({ vibrationEnabled: value })}
          />
        </Card>
      </View>

      {loading && !data ? (
        <FadeInView>
          <AppText variant="caption" color="muted" align="center">
            Loading your focus context…
          </AppText>
        </FadeInView>
      ) : null}

      <Modal
        visible={picker !== null}
        transparent
        animationType={theme.motion ? 'fade' : 'none'}
        onRequestClose={() => setPicker(null)}>
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderRadius: theme.radii.xl, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <AppText variant="subheading" style={{ flex: 1 }}>
                {picker === 'task' ? 'Choose a task' : 'Choose a project'}
              </AppText>
              <IconButton icon="close" accessibilityLabel="Close picker" size={34} iconSize={18} onPress={() => setPicker(null)} />
            </View>
            <TextField
              value={pickerSearch}
              onChangeText={setPickerSearch}
              placeholder={picker === 'task' ? 'Search open tasks…' : 'Search projects…'}
              icon="search-outline"
              autoCorrect={false}
              accessibilityLabel="Search"
            />
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 6, paddingVertical: 4 }} keyboardShouldPersistTaps="handled">
              <Pressable
                onPress={() => (picker === 'task' ? handlePickTask(null) : handlePickProject(null))}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.pickRow,
                  {
                    backgroundColor: colors.surfaceSecondary,
                    borderRadius: theme.radii.md,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}>
                <Ionicons name="remove-circle-outline" size={18} color={colors.muted} />
                <AppText variant="body" color="secondary" style={{ flex: 1 }}>
                  {picker === 'task' ? 'No task' : 'No project'}
                </AppText>
              </Pressable>

              {pickerItems.length === 0 ? (
                <AppText variant="small" color="muted" align="center" style={{ paddingVertical: 18 }}>
                  {picker === 'task'
                    ? openTasks.length === 0
                      ? 'No open tasks. Add a task from the Tasks tab first.'
                      : 'No matching tasks.'
                    : activeProjects.length === 0
                      ? 'No active projects. Create one from Projects.'
                      : 'No matching projects.'}
                </AppText>
              ) : null}

              {picker === 'task'
                ? (pickerItems as Task[]).map((task) => {
                    const selected = task.id === taskId;
                    return (
                      <Pressable
                        key={task.id}
                        onPress={() => handlePickTask(task)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                          styles.pickRow,
                          {
                            backgroundColor: selected ? colors.primarySoft : colors.surfaceSecondary,
                            borderRadius: theme.radii.md,
                            borderWidth: 1,
                            borderColor: selected ? colors.primaryBorder : 'transparent',
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}>
                        <Ionicons
                          name={selected ? 'radio-button-on' : 'radio-button-off'}
                          size={18}
                          color={selected ? colors.primary : colors.muted}
                        />
                        <View style={{ flex: 1 }}>
                          <AppText variant="body" weight="600" numberOfLines={1}>
                            {task.title}
                          </AppText>
                          <AppText variant="caption" color="secondary" numberOfLines={1}>
                            {task.projectName ?? 'No project'}
                            {task.dueDate ? ` · due ${task.dueDate === todayKey ? 'today' : task.dueDate}` : ''}
                          </AppText>
                        </View>
                        {task.priority === 'urgent' || task.priority === 'high' ? (
                          <Chip label={task.priority === 'urgent' ? 'Urgent' : 'High'} size="sm" />
                        ) : null}
                      </Pressable>
                    );
                  })
                : (pickerItems as ProjectSummary[]).map((project) => {
                    const selected = project.id === projectId;
                    return (
                      <Pressable
                        key={project.id}
                        onPress={() => handlePickProject(project)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                          styles.pickRow,
                          {
                            backgroundColor: selected ? colors.primarySoft : colors.surfaceSecondary,
                            borderRadius: theme.radii.md,
                            borderWidth: 1,
                            borderColor: selected ? colors.primaryBorder : 'transparent',
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}>
                        <Ionicons
                          name={selected ? 'radio-button-on' : 'radio-button-off'}
                          size={18}
                          color={selected ? colors.primary : colors.muted}
                        />
                        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: project.color }} />
                        <AppText variant="body" weight="600" numberOfLines={1} style={{ flex: 1 }}>
                          {project.name}
                        </AppText>
                      </Pressable>
                    );
                  })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  timerWrap: { alignItems: 'center', marginTop: 18, marginBottom: 10 },
  plannedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 6 },
  controlsRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  contextRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  contextIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  statsRow: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 18 },
  modalCard: { padding: 16, gap: 12, borderWidth: 1, maxHeight: '86%', width: '100%', maxWidth: 480, alignSelf: 'center' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 11 },
});

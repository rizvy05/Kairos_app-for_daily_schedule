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
import { AppText, type TextColorToken } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Chip } from '@/components/Chip';
import { RingProgress } from '@/components/Progress';
import { PageHeader, TabScreen } from '@/components/Screen';
import { SectionTitle } from '@/components/SectionTitle';
import { TextField } from '@/components/TextField';
import { ErrorBanner } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { DurationPicker } from '@/components/DurationPicker';
import { HmsClock } from '@/components/HmsClock';
import { FOCUS_MODE_LABEL } from '@/constants/options';
import { listFocusSessions, FOCUS_TYPES } from '@/repositories/focusRepository';
import { listTasks } from '@/repositories/tasksRepository';
import { listProjects } from '@/repositories/projectsRepository';
import type { FocusSession, ProjectSummary, Task } from '@/types/models';
import {
  formatCountdown,
  formatDuration,
  formatTimestamp,
  dayStartMs,
  dayEndMs,
  toDateKey,
} from '@/utils/date';
import { FocusFullScreenTimer } from './FocusFullScreenTimer';
import {
  durationBoundsFor,
  durationForKind,
  durationPatchFor,
  isBreakKind,
  TIMER_DURATION_PRESETS,
  TIMER_KIND_ICON,
  TIMER_KIND_LABEL,
  TIMER_MODE_OPTIONS,
  type TimerModeOption,
} from './timerConfig';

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
  const { supported: shieldSupported, state: shieldState, now: shieldNow } = useFocusShield();
  const now = useNow(30_000);
  const todayKey = toDateKey(now);
  const { data, loading, refreshing, error, refresh } = useQuery(() => loadFocusData(), []);
  const [picker, setPicker] = useState<'task' | 'project' | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [fullScreenOpen, setFullScreenOpen] = useState(false);

  const running = status === 'running';
  const paused = status === 'paused';
  const active = running || paused;
  const isStopwatch = kind === 'stopwatch';
  const isBreak = isBreakKind(kind);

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
    if (next === kind) return;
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

  const ringProgress = isStopwatch
    ? active
      ? (elapsedSeconds % 60) / 60
      : 0
    : progress ?? 0;
  const accentToken: TextColorToken = isBreak ? 'warning' : isStopwatch ? 'info' : 'primary';
  const accentColor = isBreak ? colors.warning : isStopwatch ? colors.info : colors.primary;
  const accentSoft = isBreak ? colors.warningSoft : isStopwatch ? colors.infoSoft : colors.primarySoft;

  const currentDurationSeconds = durationForKind(kind, focusSettings);
  const durationBounds = durationBoundsFor(kind);
  const durationPresets = useMemo(
    () =>
      TIMER_DURATION_PRESETS.filter(
        (preset) => preset.seconds >= durationBounds.min && preset.seconds <= durationBounds.max,
      ),
    [durationBounds.min, durationBounds.max],
  );
  const selectedMode = TIMER_MODE_OPTIONS.find((option) => option.value === kind) ?? TIMER_MODE_OPTIONS[0];
  const focusModes = TIMER_MODE_OPTIONS.filter((option) => option.group === 'focus');
  const breakModes = TIMER_MODE_OPTIONS.filter((option) => option.group === 'break');

  const shieldRunning = shieldState.status === 'active' || shieldState.status === 'break';
  const shieldRemainingSeconds =
    shieldState.status === 'active' && shieldState.endsAt
      ? Math.max(0, Math.ceil((shieldState.endsAt - shieldNow) / 1000))
      : shieldState.status === 'break' && shieldState.breakEndsAt
        ? Math.max(0, Math.ceil((shieldState.breakEndsAt - shieldNow) / 1000))
        : null;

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
        <View style={styles.timerHeader}>
          <View style={[styles.statusPill, { backgroundColor: accentSoft, borderRadius: theme.radii.full }]}>
            <Ionicons name={TIMER_KIND_ICON[kind]} size={14} color={accentColor} />
            <AppText variant="caption" weight="700" color={accentToken}>
              {TIMER_KIND_LABEL[kind]}
              {status !== 'idle' ? ` · ${running ? 'running' : 'paused'}` : ''}
            </AppText>
          </View>
          <Pressable
            onPress={() => setFullScreenOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Open full-screen timer"
            style={({ pressed }) => [
              styles.fullScreenPill,
              { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.full, opacity: pressed ? 0.72 : 1 },
            ]}>
            <Ionicons name="expand-outline" size={15} color={colors.primary} />
            <AppText variant="caption" weight="700" color="primary">
              Full screen
            </AppText>
          </Pressable>
        </View>

        <View style={styles.timerWrap}>
          <RingProgress
            progress={Math.max(0, Math.min(1, ringProgress))}
            size={248}
            strokeWidth={13}
            color={accentColor}
            trackColor={colors.surfaceSecondary}>
            <View style={{ alignItems: 'center', gap: 2, paddingHorizontal: 4 }}>
              <HmsClock totalSeconds={isStopwatch ? elapsedSeconds : remainingSeconds} numberSize={30} color={accentColor} accentColor={accentColor} />
              <AppText variant="caption" color="secondary">
                {isStopwatch ? (active ? 'elapsed' : 'stopwatch') : active ? 'remaining' : 'ready'}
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

        {isStopwatch ? (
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
              label={isStopwatch ? 'Start stopwatch' : isBreak ? 'Start break' : 'Start focus'}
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
          {active && isStopwatch ? (
            <Button
              label="Finish & save"
              icon="checkmark-outline"
              variant="success"
              size="lg"
              onPress={handleFinishStopwatch}
              style={{ flex: 1 }}
            />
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
        <SectionTitle
          title="Timer setup"
          subtitle="Choose a mode, then tune hours, minutes and seconds"
          actionLabel="Preferences"
          onAction={() => router.push('/settings/focus' as Href)}
        />
        <Card>
          <AppText variant="label" color="secondary">
            Focus
          </AppText>
          <View style={styles.modeRow}>
            {focusModes.map((option) => (
              <ModeTile
                key={option.value}
                option={option}
                selected={kind === option.value}
                durationLabel={
                  option.value === 'stopwatch'
                    ? 'Counts up'
                    : formatDuration(durationForKind(option.value, focusSettings), { compact: true })
                }
                onPress={() => handleSelectKind(option.value)}
              />
            ))}
          </View>

          <AppText variant="label" color="secondary" style={{ marginTop: 14 }}>
            Break
          </AppText>
          <View style={styles.modeRow}>
            {breakModes.map((option) => (
              <ModeTile
                key={option.value}
                option={option}
                selected={kind === option.value}
                durationLabel={formatDuration(durationForKind(option.value, focusSettings), { compact: true })}
                onPress={() => handleSelectKind(option.value)}
              />
            ))}
          </View>

          <View style={[styles.setupDivider, { backgroundColor: colors.divider }]} />

          {isStopwatch ? (
            <View style={styles.infoRow}>
              <View style={[styles.infoIcon, { backgroundColor: colors.infoSoft, borderRadius: theme.radii.sm }]}>
                <Ionicons name="stopwatch-outline" size={17} color={colors.info} />
              </View>
              <AppText variant="caption" color="secondary" style={styles.flex}>
                Stopwatch counts up in hours, minutes and seconds. Finish and save it when your session ends.
              </AppText>
            </View>
          ) : (
            <>
              <View style={styles.setupHeader}>
                <View style={styles.flex}>
                  <AppText variant="body" weight="600">
                    {TIMER_KIND_LABEL[kind]} duration
                  </AppText>
                  <AppText variant="caption" color="secondary">
                    {selectedMode.description}
                  </AppText>
                </View>
                <AppText variant="label" color="primary">
                  {formatCountdown(currentDurationSeconds)}
                </AppText>
              </View>

              <View style={{ marginTop: 12 }}>
                <DurationPicker
                  value={currentDurationSeconds}
                  min={durationBounds.min}
                  max={durationBounds.max}
                  disabled={active}
                  onChange={(seconds) => updateFocusSettings(durationPatchFor(kind, seconds))}
                />
              </View>

              <View style={styles.presetRow}>
                {durationPresets.map((preset) => (
                  <Chip
                    key={preset.label}
                    label={preset.label}
                    size="sm"
                    selected={currentDurationSeconds === preset.seconds}
                    disabled={active}
                    onPress={() => updateFocusSettings(durationPatchFor(kind, preset.seconds))}
                    accessibilityLabel={`Set ${TIMER_KIND_LABEL[kind]} to ${preset.label}`}
                  />
                ))}
              </View>

              <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
                {active
                  ? 'Reset the current timer before changing its length.'
                  : 'Length changes apply immediately while the timer is idle.'}
              </AppText>
            </>
          )}
        </Card>
      </View>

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
                    ? `Apps in your chosen bag are blocked${shieldRemainingSeconds !== null ? ` · ${formatCountdown(shieldRemainingSeconds)} left` : ' until the session ends'}.`
                    : shieldState.status === 'break'
                      ? `Blocking resumes automatically${shieldRemainingSeconds !== null ? ` in ${formatCountdown(shieldRemainingSeconds)}` : ' when the break ends'}.`
                      : shieldState.status === 'completed'
                        ? 'Open the completion screen to save your session.'
                        : 'Choose a bag, set a duration and slide to start.'}
              </AppText>
            </View>
          </View>
          {shieldRunning ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <Button
                label="Open shield"
                icon="shield-checkmark-outline"
                variant="secondary"
                onPress={() => router.push('/focus-shield/active' as Href)}
                style={{ flex: 1 }}
              />
              <Button
                label="Full screen"
                icon="expand-outline"
                variant="soft"
                onPress={() => router.push('/focus-shield/active?fullscreen=1' as Href)}
                style={{ flex: 1 }}
              />
            </View>
          ) : (
            <View style={{ marginTop: 12 }}>
              <Button
                label={
                  shieldState.status === 'completed'
                    ? 'View completion'
                    : 'Open Focus Shield'
                }
                icon="shield-checkmark-outline"
                variant="soft"
                onPress={() =>
                  router.push(
                    (shieldState.status === 'completed' ? '/focus-shield/complete' : '/focus-shield') as Href,
                  )
                }
                fullWidth
              />
            </View>
          )}
        </Card>
      </View>

      {loading && !data ? (
        <FadeInView>
          <AppText variant="caption" color="muted" align="center">
            Loading your focus context…
          </AppText>
        </FadeInView>
      ) : null}

      <FocusFullScreenTimer
        visible={fullScreenOpen}
        onClose={() => setFullScreenOpen(false)}
        ready={ready}
        kind={kind}
        status={status}
        remainingSeconds={remainingSeconds}
        elapsedSeconds={elapsedSeconds}
        plannedSeconds={plannedSeconds}
        progress={progress}
        contextLabel={contextSummary}
        cycleCount={cycleCount}
        onStart={handleStart}
        onPause={pause}
        onResume={resume}
        onReset={() => void handleReset()}
        onFinishStopwatch={handleFinishStopwatch}
      />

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

function ModeTile({
  option,
  selected,
  durationLabel,
  onPress,
}: {
  option: TimerModeOption;
  selected: boolean;
  durationLabel: string;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${option.label}, ${durationLabel}`}
      style={({ pressed }) => [
        styles.modeTile,
        {
          backgroundColor: selected ? colors.primarySoft : colors.surfaceSecondary,
          borderColor: selected ? colors.primary : 'transparent',
          borderRadius: theme.radii.md,
          opacity: pressed ? 0.78 : 1,
        },
      ]}>
      <Ionicons name={option.icon} size={18} color={selected ? colors.primary : colors.textSecondary} />
      <AppText variant="small" weight="700" color={selected ? 'primary' : 'text'} numberOfLines={1} style={{ marginTop: 5 }}>
        {option.label}
      </AppText>
      <AppText variant="caption" color="secondary" numberOfLines={1} style={{ marginTop: 1 }}>
        {durationLabel}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  timerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6, flexShrink: 1 },
  fullScreenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    minHeight: 32,
  },
  timerWrap: { alignItems: 'center', marginTop: 16, marginBottom: 10 },
  plannedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 6 },
  controlsRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  modeTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 10,
    borderWidth: 1,
    minHeight: 86,
  },
  setupDivider: { height: StyleSheet.hairlineWidth, marginVertical: 14 },
  setupHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  infoIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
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

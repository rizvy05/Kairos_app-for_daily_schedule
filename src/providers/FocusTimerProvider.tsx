import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { FocusSessionType } from '@/types/models';
import type { FocusSettings } from '@/types/settings';
import { useSettings } from './SettingsProvider';
import { useFeedback } from './FeedbackProvider';
import { STORAGE_KEYS, readJson, writeJson } from '@/services/storage';
import { createFocusSession } from '@/repositories/focusRepository';
import {
  cancelNotification,
  ensureFocusChannel,
  getPermissionInfo,
  scheduleReminderNotification,
} from '@/services/notifications';
import { onRemindersResynced } from '@/services/reminderSync';
import { subscribeSettingsReload } from '@/stores/settingsEvents';
import { notificationSoundForTone, playAlertTone, playTimerCue } from '@/services/sounds';
import { hapticSuccess } from '@/services/feedback';
import { createId } from '@/utils/id';
import { formatDuration } from '@/utils/date';

export type FocusTimerKind = 'pomodoro' | 'short_break' | 'long_break' | 'custom' | 'stopwatch';
export type FocusTimerStatus = 'idle' | 'running' | 'paused';

export interface FocusTimerContextValue {
  ready: boolean;
  kind: FocusTimerKind;
  status: FocusTimerStatus;
  plannedSeconds: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  /** 0..1 progress for countdown timers; null for stopwatch. */
  progress: number | null;
  taskId: number | null;
  projectId: number | null;
  label: string | null;
  cycleCount: number;
  /** Epoch ms when the current running countdown segment finishes. */
  endsAt: number | null;
  isFocusKind: boolean;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  finishStopwatch: () => void;
  selectKind: (kind: FocusTimerKind) => void;
  startKind: (kind: FocusTimerKind) => boolean;
  setContext: (context: { taskId: number | null; projectId: number | null; label: string | null }) => void;
}

interface TimerRecord {
  kind: FocusTimerKind;
  status: FocusTimerStatus;
  plannedSeconds: number;
  segmentStartedAt: number | null;
  remainingAtPauseMs: number | null;
  elapsedMs: number;
  sessionStartedAt: number | null;
  clientId: string | null;
  taskId: number | null;
  projectId: number | null;
  label: string | null;
  cycleCount: number;
  notificationId: string | null;
  /** Distinguishes the persisted snapshot so it can be recognised on reload. */
  schema: 1;
}

const KINDS: FocusTimerKind[] = ['pomodoro', 'short_break', 'long_break', 'custom', 'stopwatch'];
const STATUSES: FocusTimerStatus[] = ['idle', 'running', 'paused'];

export function focusDurationFor(kind: FocusTimerKind, settings: FocusSettings): number {
  switch (kind) {
    case 'pomodoro':
      return settings.pomodoroSeconds;
    case 'short_break':
      return settings.shortBreakSeconds;
    case 'long_break':
      return settings.longBreakSeconds;
    case 'custom':
      return settings.customSeconds;
    default:
      return 0;
  }
}

function sessionTypeFor(kind: FocusTimerKind): FocusSessionType {
  switch (kind) {
    case 'pomodoro':
      return 'pomodoro';
    case 'short_break':
      return 'short_break';
    case 'long_break':
      return 'long_break';
    case 'custom':
      return 'custom';
    default:
      return 'stopwatch';
  }
}

export function isFocusTimerKind(kind: FocusTimerKind): boolean {
  return kind === 'pomodoro' || kind === 'custom' || kind === 'stopwatch';
}

function cleanSeconds(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : fallback;
}

function cleanMs(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

function cleanNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;
}

function cleanStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function sanitizeRecord(raw: unknown): TimerRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  if (data.schema !== 1) return null;
  const kind = KINDS.includes(data.kind as FocusTimerKind) ? (data.kind as FocusTimerKind) : 'pomodoro';
  const status = STATUSES.includes(data.status as FocusTimerStatus) ? (data.status as FocusTimerStatus) : 'idle';
  const plannedSeconds = cleanSeconds(data.plannedSeconds);
  return {
    schema: 1,
    kind,
    status,
    plannedSeconds: kind === 'stopwatch' ? 0 : plannedSeconds,
    segmentStartedAt: cleanNumberOrNull(data.segmentStartedAt),
    remainingAtPauseMs: cleanNumberOrNull(data.remainingAtPauseMs),
    elapsedMs: cleanMs(data.elapsedMs),
    sessionStartedAt: cleanNumberOrNull(data.sessionStartedAt),
    clientId: cleanStringOrNull(data.clientId),
    taskId: cleanNumberOrNull(data.taskId),
    projectId: cleanNumberOrNull(data.projectId),
    label: cleanStringOrNull(data.label),
    cycleCount: cleanSeconds(data.cycleCount),
    notificationId: cleanStringOrNull(data.notificationId),
  };
}

function makeIdleRecord(
  kind: FocusTimerKind,
  plannedSeconds: number,
  carry?: Partial<Pick<TimerRecord, 'cycleCount' | 'taskId' | 'projectId' | 'label'>>,
): TimerRecord {
  return {
    schema: 1,
    kind,
    status: 'idle',
    plannedSeconds: kind === 'stopwatch' ? 0 : Math.max(0, Math.round(plannedSeconds)),
    segmentStartedAt: null,
    remainingAtPauseMs: null,
    elapsedMs: 0,
    sessionStartedAt: null,
    clientId: null,
    taskId: carry?.taskId ?? null,
    projectId: carry?.projectId ?? null,
    label: carry?.label ?? null,
    cycleCount: carry?.cycleCount ?? 0,
    notificationId: null,
  };
}

function elapsedMsAt(rec: TimerRecord, at: number): number {
  if (rec.status === 'running' && rec.segmentStartedAt !== null) {
    return rec.elapsedMs + Math.max(0, at - rec.segmentStartedAt);
  }
  return rec.elapsedMs;
}

function remainingMsAt(rec: TimerRecord, at: number): number {
  if (rec.plannedSeconds <= 0) return 0;
  const plannedMs = rec.plannedSeconds * 1000;
  if (rec.status === 'idle') return plannedMs;
  if (rec.status === 'paused') return rec.remainingAtPauseMs ?? Math.max(0, plannedMs - rec.elapsedMs);
  return Math.max(0, plannedMs - elapsedMsAt(rec, at));
}

const FocusTimerContext = createContext<FocusTimerContextValue | null>(null);

export function FocusTimerProvider({ children }: { children: React.ReactNode }) {
  const { focusSettings, notifications } = useSettings();
  const { toast: showToast } = useFeedback();
  const [record, setRecord] = useState<TimerRecord>(() => makeIdleRecord('pomodoro', 25 * 60));
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const recordRef = useRef<TimerRecord>(record);
  const settingsRef = useRef({ focusSettings, notifications });
  settingsRef.current = { focusSettings, notifications };
  const completingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const commit = useCallback((next: TimerRecord) => {
    recordRef.current = next;
    setRecord(next);
    setNow(Date.now());
    void writeJson(STORAGE_KEYS.focusTimer, next);
  }, []);

  const scheduleCompletion = useCallback(
    async (rec: TimerRecord, allowPrompt: boolean): Promise<void> => {
      if (rec.status !== 'running' || rec.segmentStartedAt === null || rec.plannedSeconds <= 0) return;
      const prefs = settingsRef.current.notifications;
      if (!prefs.enabled || !prefs.focusComplete) return;
      const permission = await getPermissionInfo();
      if (permission.status !== 'granted') {
        if (allowPrompt && permission.canAskAgain && permission.status === 'undetermined') {
          // Permission is requested explicitly from Notification settings, never in a loop.
          return;
        }
        return;
      }
      const focusTone = settingsRef.current.focusSettings.alertTone;
      const channelId = await ensureFocusChannel(focusTone);
      const plannedMs = rec.plannedSeconds * 1000;
      const endsAt = rec.segmentStartedAt + Math.max(0, plannedMs - rec.elapsedMs);
      if (endsAt <= Date.now() + 1500) return;
      const modeLabel =
        rec.kind === 'pomodoro'
          ? 'Pomodoro'
          : rec.kind === 'short_break'
            ? 'Short break'
            : rec.kind === 'long_break'
              ? 'Long break'
              : rec.kind === 'custom'
                ? 'Custom timer'
                : 'Session';
      const title = isFocusTimerKind(rec.kind)
        ? 'Focus session complete'
        : 'Break finished';
      const body = `${rec.label ?? modeLabel} · ${formatDuration(rec.plannedSeconds, { compact: true })}`;
      const id = await scheduleReminderNotification(
        { title, body, data: { source: 'focus' }, sound: notificationSoundForTone(focusTone) },
        { kind: 'date', at: endsAt },
        channelId,
      );
      if (!id) return;
      const latest = recordRef.current;
      if (latest.status === 'running' && latest.clientId === rec.clientId) {
        commit({ ...latest, notificationId: id });
      } else {
        void cancelNotification(id);
      }
    },
    [commit],
  );

  const finishCountdown = useCallback(
    async (invalidated: TimerRecord) => {
      if (completingRef.current) return;
      if (recordRef.current.status !== 'running' || recordRef.current.clientId !== invalidated.clientId) return;
      completingRef.current = true;
      try {
        const at = Date.now();
        const rec = recordRef.current;
        const settings = settingsRef.current.focusSettings;
        const planned = rec.plannedSeconds;
        const remainingMs = remainingMsAt(rec, at);
        const endedAt = Math.min(at, rec.segmentStartedAt !== null ? rec.segmentStartedAt + remainingMs : at);
        const startedAt = rec.sessionStartedAt ?? endedAt - planned * 1000;
        const completedNotificationId = rec.notificationId;

        let nextKind: FocusTimerKind = rec.kind;
        let nextCycle = rec.cycleCount;
        if (rec.kind === 'pomodoro') {
          nextCycle = rec.cycleCount + 1;
          const every = Math.max(2, settings.longBreakEvery);
          nextKind = nextCycle % every === 0 ? 'long_break' : 'short_break';
        } else if (rec.kind === 'short_break' || rec.kind === 'long_break') {
          nextKind = 'pomodoro';
        }
        const carry = { taskId: rec.taskId, projectId: rec.projectId, label: rec.label };
        const next = makeIdleRecord(nextKind, focusDurationFor(nextKind, settings), { ...carry, cycleCount: nextCycle });
        commit(next);
        if (completedNotificationId) void cancelNotification(completedNotificationId);

        if (rec.clientId) {
          try {
            await createFocusSession({
              clientId: rec.clientId,
              sessionType: sessionTypeFor(rec.kind),
              plannedSeconds: planned,
              actualSeconds: planned,
              startedAt,
              endedAt,
              taskId: rec.taskId,
              projectId: rec.projectId,
              label: rec.label,
            });
          } catch {
            showToast('The session finished but could not be saved to history.', 'error');
          }
        }

        if (settings.vibrationEnabled) hapticSuccess();
        if (settings.soundEnabled) playAlertTone(settings.alertTone);
        if (isFocusTimerKind(rec.kind)) {
          showToast(
            rec.kind === 'pomodoro'
              ? `Pomodoro complete · ${formatDuration(planned, { compact: true })}. ${
                  nextKind === 'long_break' ? 'Time for a long break.' : 'Take a short break.'
                }`
              : `Session complete · ${formatDuration(planned, { compact: true })}`,
            'success',
          );
        } else {
          showToast('Break finished. Ready when you are.', 'success');
        }
      } finally {
        completingRef.current = false;
      }
    },
    [commit, showToast],
  );

  const checkDue = useCallback(() => {
    const rec = recordRef.current;
    if (rec.status !== 'running' || rec.plannedSeconds <= 0) return;
    if (remainingMsAt(rec, Date.now()) <= 0) {
      void finishCountdown(rec);
    }
  }, [finishCountdown]);

  // Initial load + recovery of a timer that kept running while the app was closed.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await readJson<TimerRecord | null>(STORAGE_KEYS.focusTimer, null, sanitizeRecord);
      if (cancelled) return;
      const settings = settingsRef.current.focusSettings;
      let rec: TimerRecord;
      if (stored) {
        rec = stored;
        if (rec.status === 'idle') {
          rec = makeIdleRecord(rec.kind, focusDurationFor(rec.kind, settings), rec);
        }
      } else {
        rec = makeIdleRecord('pomodoro', focusDurationFor('pomodoro', settings));
      }
      recordRef.current = rec;
      setRecord(rec);
      setNow(Date.now());
      setReady(true);
      if (rec.status === 'running') {
        if (rec.plannedSeconds > 0 && remainingMsAt(rec, Date.now()) <= 0) {
          void finishCountdown(rec);
        } else if (rec.plannedSeconds > 0) {
          void scheduleCompletion(rec, false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // Intentional: only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep idle countdown durations in sync with the focus settings.
  useEffect(() => {
    if (!ready) return;
    const rec = recordRef.current;
    if (rec.status !== 'idle') return;
    const planned = focusDurationFor(rec.kind, focusSettings);
    if (planned !== rec.plannedSeconds) {
      commit({ ...rec, plannedSeconds: planned, elapsedMs: 0, remainingAtPauseMs: null });
    }
  }, [focusSettings, ready, commit]);

  // Ticking and foreground recovery.
  useEffect(() => {
    if (!ready || record.status !== 'running') return;
    setNow(Date.now());
    const interval = setInterval(() => {
      setNow(Date.now());
      checkDue();
    }, 500);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNow(Date.now());
        checkDue();
      }
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [ready, record.status, checkDue]);

  // Reminder reschedules cancel every scheduled notification, so re-register ours afterwards.
  useEffect(() => onRemindersResynced(() => {
    const rec = recordRef.current;
    if (rec.status === 'running') void scheduleCompletion(rec, false);
  }), [scheduleCompletion]);

  // After backup restore / full reset the persisted timer should start fresh.
  useEffect(
    () =>
      subscribeSettingsReload(() => {
        const old = recordRef.current;
        if (old.notificationId) void cancelNotification(old.notificationId);
        const settings = settingsRef.current.focusSettings;
        commit(
          makeIdleRecord('pomodoro', focusDurationFor('pomodoro', settings), {
            taskId: old.taskId,
            projectId: old.projectId,
            label: old.label,
            cycleCount: 0,
          }),
        );
      }),
    [commit],
  );

  const start = useCallback(() => {
    const rec = recordRef.current;
    if (rec.status !== 'idle') return;
    const settings = settingsRef.current.focusSettings;
    const planned = rec.kind === 'stopwatch' ? 0 : rec.plannedSeconds > 0 ? rec.plannedSeconds : focusDurationFor(rec.kind, settings);
    const at = Date.now();
    const next: TimerRecord = {
      ...rec,
      status: 'running',
      plannedSeconds: planned,
      segmentStartedAt: at,
      remainingAtPauseMs: null,
      elapsedMs: 0,
      sessionStartedAt: at,
      clientId: createId('focus'),
      notificationId: null,
    };
    commit(next);
    if (settings.cueSoundsEnabled) playTimerCue('start');
    if (planned > 0) void scheduleCompletion(next, true);
  }, [commit, scheduleCompletion]);

  const pause = useCallback(() => {
    const rec = recordRef.current;
    if (rec.status !== 'running') return;
    const at = Date.now();
    const elapsed = elapsedMsAt(rec, at);
    const plannedMs = rec.plannedSeconds * 1000;
    const next: TimerRecord = {
      ...rec,
      status: 'paused',
      elapsedMs: rec.plannedSeconds > 0 ? Math.min(plannedMs, elapsed) : elapsed,
      remainingAtPauseMs: rec.plannedSeconds > 0 ? Math.max(0, plannedMs - elapsed) : null,
      segmentStartedAt: null,
      notificationId: null,
    };
    commit(next);
    if (settingsRef.current.focusSettings.cueSoundsEnabled) playTimerCue('pause');
    if (rec.notificationId) void cancelNotification(rec.notificationId);
  }, [commit]);

  const resume = useCallback(() => {
    const rec = recordRef.current;
    if (rec.status !== 'paused') return;
    const at = Date.now();
    const next: TimerRecord = {
      ...rec,
      status: 'running',
      segmentStartedAt: at,
      remainingAtPauseMs: null,
      sessionStartedAt: rec.sessionStartedAt ?? at,
      clientId: rec.clientId ?? createId('focus'),
      notificationId: null,
    };
    commit(next);
    if (settingsRef.current.focusSettings.cueSoundsEnabled) playTimerCue('resume');
    if (rec.plannedSeconds > 0) {
      if (remainingMsAt(next, at) <= 0) void finishCountdown(next);
      else void scheduleCompletion(next, false);
    }
  }, [commit, finishCountdown, scheduleCompletion]);

  const reset = useCallback(() => {
    const rec = recordRef.current;
    if (rec.status === 'idle') return;
    if (rec.notificationId) void cancelNotification(rec.notificationId);
    const settings = settingsRef.current.focusSettings;
    commit(
      makeIdleRecord(rec.kind, focusDurationFor(rec.kind, settings), {
        taskId: rec.taskId,
        projectId: rec.projectId,
        label: rec.label,
        cycleCount: rec.cycleCount,
      }),
    );
    if (settings.cueSoundsEnabled) playTimerCue('reset');
  }, [commit]);

  const finishStopwatch = useCallback(() => {
    const rec = recordRef.current;
    if (rec.kind !== 'stopwatch' || rec.status === 'idle') return;
    const at = Date.now();
    const elapsedMs = elapsedMsAt(rec, at);
    const actualSeconds = Math.floor(elapsedMs / 1000);
    const carry = { taskId: rec.taskId, projectId: rec.projectId, label: rec.label, cycleCount: rec.cycleCount };
    const settings = settingsRef.current.focusSettings;
    if (actualSeconds < 1 || !rec.clientId) {
      commit(makeIdleRecord('stopwatch', 0, carry));
      return;
    }
    const startedAt = rec.sessionStartedAt ?? at - actualSeconds * 1000;
    commit(makeIdleRecord('stopwatch', 0, carry));
    if (rec.notificationId) void cancelNotification(rec.notificationId);
    void createFocusSession({
      clientId: rec.clientId,
      sessionType: 'stopwatch',
      plannedSeconds: 0,
      actualSeconds,
      startedAt,
      endedAt: at,
      taskId: rec.taskId,
      projectId: rec.projectId,
      label: rec.label,
    })
      .then(() => {
        if (settings.vibrationEnabled) hapticSuccess();
        if (settings.soundEnabled) playAlertTone(settings.alertTone);
        showToast(`Stopwatch saved · ${formatDuration(actualSeconds, { compact: true })}`, 'success');
      })
      .catch(() => {
        showToast('Could not save the stopwatch session.', 'error');
      });
  }, [commit, showToast]);

  const selectKind = useCallback(
    (kind: FocusTimerKind) => {
      const rec = recordRef.current;
      if (rec.status !== 'idle') return;
      const settings = settingsRef.current.focusSettings;
      commit(
        makeIdleRecord(kind, focusDurationFor(kind, settings), {
          taskId: rec.taskId,
          projectId: rec.projectId,
          label: rec.label,
          cycleCount: rec.cycleCount,
        }),
      );
    },
    [commit],
  );

  const startKind = useCallback(
    (kind: FocusTimerKind): boolean => {
      const rec = recordRef.current;
      if (rec.status !== 'idle') return false;
      const settings = settingsRef.current.focusSettings;
      const base = makeIdleRecord(kind, focusDurationFor(kind, settings), {
        taskId: rec.taskId,
        projectId: rec.projectId,
        label: rec.label,
        cycleCount: rec.cycleCount,
      });
      const planned = kind === 'stopwatch' ? 0 : base.plannedSeconds;
      const at = Date.now();
      const next: TimerRecord = {
        ...base,
        status: 'running',
        plannedSeconds: planned,
        segmentStartedAt: at,
        sessionStartedAt: at,
        clientId: createId('focus'),
      };
      commit(next);
      if (settings.cueSoundsEnabled) playTimerCue('start');
      if (planned > 0) void scheduleCompletion(next, true);
      return true;
    },
    [commit, scheduleCompletion],
  );

  const setContext = useCallback(
    (context: { taskId: number | null; projectId: number | null; label: string | null }) => {
      const rec = recordRef.current;
      commit({ ...rec, taskId: context.taskId, projectId: context.projectId, label: context.label });
    },
    [commit],
  );

  const snapshot = useMemo(() => {
    const elapsedMs = record.status === 'idle' ? 0 : elapsedMsAt(record, now);
    const plannedMs = record.plannedSeconds * 1000;
    const remainingSeconds =
      record.kind === 'stopwatch'
        ? 0
        : record.status === 'idle'
          ? record.plannedSeconds
          : Math.ceil(Math.max(0, plannedMs - elapsedMs) / 1000);
    const elapsedSeconds =
      record.kind === 'stopwatch'
        ? Math.floor(elapsedMs / 1000)
        : record.status === 'idle'
          ? 0
          : Math.floor(Math.min(plannedMs, elapsedMs) / 1000);
    const progress = record.plannedSeconds > 0 ? Math.max(0, Math.min(1, elapsedMs / plannedMs)) : null;
    const endsAt =
      record.status === 'running' && record.plannedSeconds > 0 && record.segmentStartedAt !== null
        ? record.segmentStartedAt + Math.max(0, plannedMs - record.elapsedMs)
        : null;
    return {
      remainingSeconds,
      elapsedSeconds,
      progress,
      endsAt,
    };
  }, [record, now]);

  // Re-register the scheduled completion alert when the user picks a different tone.
  useEffect(() => {
    const rec = recordRef.current;
    if (rec.status !== 'running' || rec.plannedSeconds <= 0) return;
    if (rec.notificationId) void cancelNotification(rec.notificationId);
    const next = { ...rec, notificationId: null };
    commit(next);
    void scheduleCompletion(next, false);
  }, [focusSettings.alertTone, commit, scheduleCompletion]);

  // Subtle tick during the final three seconds of a countdown.
  const lastTickRef = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || record.status !== 'running' || record.plannedSeconds <= 0) {
      lastTickRef.current = null;
      return;
    }
    const remaining = snapshot.remainingSeconds;
    if (remaining < 1 || remaining > 3) return;
    const key = `${record.clientId ?? ''}:${record.segmentStartedAt ?? 0}:${remaining}`;
    if (lastTickRef.current === key) return;
    lastTickRef.current = key;
    if (settingsRef.current.focusSettings.cueSoundsEnabled) playTimerCue('tick');
  }, [ready, record, snapshot.remainingSeconds]);

  const value = useMemo<FocusTimerContextValue>(
    () => ({
      ready,
      kind: record.kind,
      status: record.status,
      plannedSeconds: record.plannedSeconds,
      remainingSeconds: snapshot.remainingSeconds,
      elapsedSeconds: snapshot.elapsedSeconds,
      progress: snapshot.progress,
      taskId: record.taskId,
      projectId: record.projectId,
      label: record.label,
      cycleCount: record.cycleCount,
      endsAt: snapshot.endsAt,
      isFocusKind: isFocusTimerKind(record.kind),
      start,
      pause,
      resume,
      reset,
      finishStopwatch,
      selectKind,
      startKind,
      setContext,
    }),
    [ready, record, snapshot, start, pause, resume, reset, finishStopwatch, selectKind, startKind, setContext],
  );

  return <FocusTimerContext.Provider value={value}>{children}</FocusTimerContext.Provider>;
}

export function useFocusTimer(): FocusTimerContextValue {
  const ctx = useContext(FocusTimerContext);
  if (!ctx) throw new Error('useFocusTimer must be used inside FocusTimerProvider');
  return ctx;
}

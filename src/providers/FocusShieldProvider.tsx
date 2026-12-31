import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import type { ShieldBag } from '@/types/models';
import { IDLE_SHIELD_STATE, MAX_BREAKS_PER_DAY, type NativeShieldState } from '@/types/shield';
import {
  cancelStaleShieldSessions,
  completeShieldSession,
  recordBreakUsage,
  startShieldSession,
} from '@/repositories/shieldRepository';
import {
  clearPendingShieldCompletions,
  dismissNativeCompletion,
  getNativeShieldState,
  getPendingShieldCompletions,
  hasAccessibilityPermission,
  hasOverlayPermission,
  isFocusShieldSupported,
  startNativeShieldBreak,
  startNativeShieldSession,
  type PendingShieldCompletion,
} from '@/services/focusShieldNative';
import { createId } from '@/utils/id';
import { toDateKey } from '@/utils/date';

interface FocusShieldContextValue {
  supported: boolean;
  ready: boolean;
  state: NativeShieldState;
  /** Refreshed frequently while a session is active so countdowns stay live. */
  now: number;
  refresh: () => Promise<void>;
  startSession: (bag: ShieldBag, minutes: number) => Promise<void>;
  startBreak: (minutes: number) => Promise<void>;
  acknowledgeCompletion: () => Promise<number>;
}

const FocusShieldContext = createContext<FocusShieldContextValue | null>(null);

function isRunningStatus(status: NativeShieldState['status']): boolean {
  return status === 'active' || status === 'break';
}

export function FocusShieldProvider({ children }: { children: React.ReactNode }) {
  const [supported] = useState(() => isFocusShieldSupported());
  const [state, setState] = useState<NativeShieldState>({ ...IDLE_SHIELD_STATE });
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const stateRef = useRef(state);
  const idleCleanupDone = useRef(false);

  const applyState = useCallback((next: NativeShieldState) => {
    stateRef.current = next;
    setState(next);
    setNow(Date.now());
  }, []);

  const refresh = useCallback(async () => {
    const next = getNativeShieldState();
    applyState(next);
    if (next.status === 'idle' && !idleCleanupDone.current) {
      idleCleanupDone.current = true;
      // Mark any database rows left "active" from a force-stopped session as cancelled.
      await cancelStaleShieldSessions().catch(() => {});
    }
    if (next.status !== 'idle') idleCleanupDone.current = false;
  }, [applyState]);

  useEffect(() => {
    let cancelled = false;
    void refresh().finally(() => {
      if (!cancelled) setReady(true);
    });
    const sub = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') void refresh();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [refresh]);

  useEffect(() => {
    if (!ready) return;
    const interval = isRunningStatus(state.status) ? 500 : 2000;
    const id = setInterval(() => {
      void refresh();
    }, interval);
    return () => clearInterval(id);
  }, [ready, state.status, refresh]);

  const startSession = useCallback(
    async (bag: ShieldBag, minutes: number) => {
      if (!supported) {
        throw new Error('Focus Shield needs the KAIROS Android development build. It is not available in Expo Go.');
      }
      if (bag.apps.length === 0) {
        throw new Error(`${bag.name} is empty. Add at least one app before starting.`);
      }
      if (!hasAccessibilityPermission()) {
        throw new Error('Enable “KAIROS Focus Shield” in Accessibility settings before starting.');
      }
      if (!hasOverlayPermission()) {
        throw new Error('Allow KAIROS to display over other apps before starting.');
      }
      const plannedSeconds = Math.round(minutes * 60);
      if (!Number.isFinite(plannedSeconds) || plannedSeconds < 60) {
        throw new Error('Choose a session duration of at least one minute.');
      }
      const sessionId = createId('shield');
      const startedAt = Date.now();
      await startShieldSession({
        clientId: sessionId,
        bagId: bag.id,
        bagName: bag.name,
        plannedSeconds,
        startedAt,
      });
      try {
        const next = await startNativeShieldSession({
          sessionId,
          bagId: bag.id,
          bagName: bag.name,
          packages: bag.apps.map((app) => app.packageName),
          plannedSeconds,
        });
        applyState(next);
      } catch (error) {
        await cancelStaleShieldSessions().catch(() => {});
        throw error instanceof Error ? error : new Error('Focus Shield could not start.');
      }
    },
    [supported, applyState],
  );

  const startBreak = useCallback(
    async (minutes: number) => {
      if (!supported) throw new Error('Focus Shield is not available in this build.');
      const current = getNativeShieldState();
      if (current.status !== 'active') {
        throw new Error('Breaks can only be taken while a Focus Shield session is active.');
      }
      if (current.breaksToday >= MAX_BREAKS_PER_DAY) {
        throw new Error('You have used all 3 breaks for today. Breaks reset at midnight.');
      }
      const next = await startNativeShieldBreak(minutes);
      applyState(next);
      await recordBreakUsage(toDateKey(new Date()), next.breaksToday).catch(() => {});
    },
    [supported, applyState],
  );

  /** Persists the completed session, clears the native completion and returns the saved session time in seconds. */
  const acknowledgeCompletion = useCallback(async (): Promise<number> => {
    const current = getNativeShieldState();
    const pending = getPendingShieldCompletions();
    const entries: PendingShieldCompletion[] = [...pending];
    if (entries.length === 0 && current.status === 'completed' && current.sessionId) {
      const endedAt = current.completedAt ?? Date.now();
      const planned = current.plannedSeconds;
      entries.push({
        sessionId: current.sessionId,
        bagId: current.bagId,
        bagName: current.bagName || 'Focus Shield',
        plannedSeconds: planned,
        actualSeconds: planned,
        startedAt: current.startedAt ?? endedAt - planned * 1000,
        endedAt,
        breaksUsed: current.breaksUsed,
        breakSeconds: current.breakSeconds,
      });
    }
    let savedSeconds = 0;
    for (const entry of entries) {
      await completeShieldSession({
        clientId: entry.sessionId,
        bagId: entry.bagId,
        bagName: entry.bagName,
        plannedSeconds: entry.plannedSeconds,
        actualSeconds: entry.actualSeconds,
        startedAt: entry.startedAt,
        endedAt: entry.endedAt,
        breaksUsed: entry.breaksUsed,
        breakSeconds: entry.breakSeconds,
      });
      savedSeconds += entry.actualSeconds;
    }
    clearPendingShieldCompletions(entries.map((entry) => entry.sessionId));
    dismissNativeCompletion();
    idleCleanupDone.current = false;
    await refresh();
    return savedSeconds;
  }, [refresh]);

  const value = useMemo<FocusShieldContextValue>(
    () => ({ supported, ready, state, now, refresh, startSession, startBreak, acknowledgeCompletion }),
    [supported, ready, state, now, refresh, startSession, startBreak, acknowledgeCompletion],
  );

  return <FocusShieldContext.Provider value={value}>{children}</FocusShieldContext.Provider>;
}

export function useFocusShield(): FocusShieldContextValue {
  const ctx = useContext(FocusShieldContext);
  if (!ctx) throw new Error('useFocusShield must be used inside FocusShieldProvider');
  return ctx;
}

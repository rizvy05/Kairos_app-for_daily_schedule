import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { COMPLETION_COLORS } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFocusShield } from '@/providers/FocusShieldProvider';
import { listShieldSessions } from '@/repositories/shieldRepository';
import { getPendingShieldCompletions } from '@/services/focusShieldNative';
import { dayEndMs, dayStartMs, formatDuration, toDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/id';

/**
 * Theme-independent completion screen in the exact Focus Shield visual language:
 * light grey canvas, white rounded panel, huge bold DONE, dark grey type, a small orange accent,
 * the SESSION TIME / TODAY TOTAL TIME stats box and a large CONTINUE button.
 * It stays on screen until CONTINUE is pressed (hardware back is intercepted).
 */
export function CompletionScreen() {
  const router = useRouter();
  const { supported, ready, state, acknowledgeCompletion } = useFocusShield();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCompleted = state.status === 'completed';

  // Never let a stray back gesture dismiss the completion before CONTINUE.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => isCompleted);
      return () => sub.remove();
    }, [isCompleted]),
  );

  useEffect(() => {
    if (ready && supported && state.status !== 'completed') {
      router.replace('/focus-shield' as Href);
    }
  }, [ready, supported, state.status, router]);

  const todayKey = toDateKey(Date.now());

  const { data: today } = useQuery(async () => {
    const sessions = await listShieldSessions(500);
    const startMs = dayStartMs(new Date());
    const endMs = dayEndMs(new Date());
    let savedSeconds = 0;
    const savedIds = new Set<string>();
    for (const session of sessions) {
      if (session.status !== 'completed') continue;
      const ended = session.endedAt ?? session.startedAt;
      if (ended < startMs || ended > endMs) continue;
      savedSeconds += session.actualSeconds;
      savedIds.add(session.clientId);
    }
    return { savedSeconds, savedIds, todayKey };
  }, [state.status, state.completedAt, state.sessionId, todayKey]);

  const stats = useMemo(() => {
    const pending = getPendingShieldCompletions().filter((entry) => toDateKey(entry.endedAt) === todayKey);
    const currentPending = state.sessionId ? pending.find((entry) => entry.sessionId === state.sessionId) : undefined;
    const sessionSeconds = Math.max(
      0,
      currentPending?.actualSeconds ?? state.plannedSeconds ?? (state.startedAt && state.completedAt ? Math.round((state.completedAt - state.startedAt) / 1000) : 0),
    );
    let todayTotal = sessionSeconds;
    if (today) {
      todayTotal += today.savedSeconds;
      for (const entry of pending) {
        if (entry.sessionId === state.sessionId) continue;
        if (!today.savedIds.has(entry.sessionId)) todayTotal += entry.actualSeconds;
      }
    }
    return { sessionSeconds, todayTotal };
  }, [today, todayKey, state.sessionId, state.plannedSeconds, state.startedAt, state.completedAt]);

  const handleContinue = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await acknowledgeCompletion();
      router.replace('/focus-shield' as Href);
    } catch (e) {
      setError(errorMessage(e, 'Could not save this session. Please try again.'));
      setBusy(false);
    }
  };

  if (!isCompleted) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={[styles.root, { backgroundColor: COMPLETION_COLORS.background }]}>
        <StatusBar style="dark" />
        <View style={styles.centered}>
          <View style={[styles.panel, { backgroundColor: COMPLETION_COLORS.panel }]}>
            <Text style={[styles.overline, { color: COMPLETION_COLORS.muted }]}>FOCUS SHIELD</Text>
            <Text style={[styles.done, { color: COMPLETION_COLORS.text }]}>ALL CLEAR</Text>
            <Text style={[styles.subtitle, { color: COMPLETION_COLORS.muted }]}>
              There is no completed session waiting to be reviewed.
            </Text>
            <Pressable
              onPress={() => router.replace('/focus-shield' as Href)}
              accessibilityRole="button"
              accessibilityLabel="Back to Focus Shield"
              style={({ pressed }) => [
                styles.continueButton,
                { backgroundColor: COMPLETION_COLORS.text, opacity: pressed ? 0.86 : 1 },
              ]}>
              <Text style={[styles.continueLabel, { color: COMPLETION_COLORS.panel }]}>BACK TO SHIELD</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.root, { backgroundColor: COMPLETION_COLORS.background }]}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.panel, { backgroundColor: COMPLETION_COLORS.panel }]}>
          <View style={[styles.accentBar, { backgroundColor: COMPLETION_COLORS.accent }]} />
          <Text style={[styles.overline, { color: COMPLETION_COLORS.muted }]}>FOCUS SHIELD COMPLETE</Text>

          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            accessibilityRole="header"
            style={[styles.done, { color: COMPLETION_COLORS.text }]}>
            DONE
          </Text>

          <Text style={[styles.subtitle, { color: COMPLETION_COLORS.muted }]}>
            {state.bagName ? `${state.bagName} · ` : ''}
            Your attention stayed protected{state.breaksUsed > 0 ? ` · ${state.breaksUsed} break${state.breaksUsed === 1 ? '' : 's'}` : ''}.
          </Text>

          <View style={[styles.statsBox, { backgroundColor: COMPLETION_COLORS.background }]}>
            <View style={styles.statCell}>
              <Text style={[styles.statLabel, { color: COMPLETION_COLORS.muted }]}>SESSION TIME</Text>
              <Text style={[styles.statValue, { color: COMPLETION_COLORS.text }]} numberOfLines={1}>
                {formatDuration(stats.sessionSeconds, { compact: true })}
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: COMPLETION_COLORS.divider }]} />
            <View style={styles.statCell}>
              <Text style={[styles.statLabel, { color: COMPLETION_COLORS.muted }]}>TODAY TOTAL TIME</Text>
              <Text style={[styles.statValue, { color: COMPLETION_COLORS.text }]} numberOfLines={1}>
                {formatDuration(stats.todayTotal, { compact: true })}
              </Text>
            </View>
          </View>

          {error ? (
            <Text style={[styles.error, { color: COMPLETION_COLORS.text }]} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}

          <Pressable
            onPress={() => void handleContinue()}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Continue"
            accessibilityState={{ disabled: busy, busy }}
            style={({ pressed }) => [
              styles.continueButton,
              { backgroundColor: COMPLETION_COLORS.text, opacity: pressed ? 0.86 : busy ? 0.7 : 1 },
            ]}>
            {busy ? (
              <ActivityIndicator color={COMPLETION_COLORS.panel} />
            ) : (
              <>
                <Text style={[styles.continueLabel, { color: COMPLETION_COLORS.panel }]}>CONTINUE</Text>
                <Ionicons name="chevron-forward" size={20} color={COMPLETION_COLORS.accent} />
              </>
            )}
          </Pressable>
        </View>

        <Text style={[styles.footnote, { color: COMPLETION_COLORS.muted }]}>
          Blocking has ended. Your session is saved when you tap Continue.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 28 },
  centered: { flex: 1, justifyContent: 'center', paddingHorizontal: 22 },
  panel: {
    borderRadius: 36,
    paddingHorizontal: 24,
    paddingTop: 30,
    paddingBottom: 26,
    alignItems: 'center',
    shadowColor: COMPLETION_COLORS.text,
    shadowOpacity: 0.08,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  accentBar: { width: 34, height: 5, borderRadius: 3, marginBottom: 14 },
  overline: { fontSize: 11, lineHeight: 15, fontWeight: '700', letterSpacing: 1.6, textAlign: 'center' },
  done: {
    fontSize: 88,
    lineHeight: 96,
    fontWeight: '900',
    letterSpacing: -1,
    textAlign: 'center',
    marginTop: 2,
    includeFontPadding: false,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 6,
  },
  statsBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 22,
    paddingVertical: 18,
    paddingHorizontal: 8,
    marginTop: 26,
  },
  statCell: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 6 },
  statDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  statLabel: { fontSize: 10, lineHeight: 14, fontWeight: '700', letterSpacing: 1.2, textAlign: 'center' },
  statValue: { fontSize: 24, lineHeight: 29, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center' },
  error: { fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 14, fontWeight: '600' },
  continueButton: {
    marginTop: 24,
    width: '100%',
    height: 64,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  continueLabel: { fontSize: 17, lineHeight: 22, fontWeight: '800', letterSpacing: 1.6 },
  footnote: { fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 18, paddingHorizontal: 12 },
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { useFocusShield } from '@/providers/FocusShieldProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { RingProgress } from '@/components/Progress';
import { SectionTitle } from '@/components/SectionTitle';
import { LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { listBags } from '@/repositories/shieldRepository';
import { resumeNativeMonitoring } from '@/services/focusShieldNative';
import { BREAK_MINUTES, MAX_BREAKS_PER_DAY } from '@/types/shield';
import { formatClock, formatDuration, formatTimestamp } from '@/utils/date';
import { errorMessage } from '@/utils/id';

export function ActiveShieldScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const { supported, ready, state, now, refresh, startBreak } = useFocusShield();
  const { data: bags } = useQuery(() => listBags(), []);
  const [breakBusy, setBreakBusy] = useState<number | null>(null);
  const [resuming, setResuming] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [showSeconds, setShowSeconds] = useState(true);
  const modalOpacity = useRef(new Animated.Value(0)).current;
  const modalOffset = useRef(new Animated.Value(28)).current;

  useEffect(() => {
    if (!fullScreen) return;
    modalOpacity.setValue(0);
    modalOffset.setValue(28);
    Animated.parallel([
      Animated.timing(modalOpacity, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(modalOffset, { toValue: 0, damping: 20, stiffness: 150, mass: 0.8, useNativeDriver: true }),
    ]).start();
  }, [fullScreen, modalOpacity, modalOffset]);

  const closeFullScreen = () => {
    Animated.parallel([
      Animated.timing(modalOpacity, { toValue: 0, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(modalOffset, { toValue: 18, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) setFullScreen(false); });
  };

  const redirectTo = state.status === 'completed' ? '/focus-shield/complete' : state.status === 'idle' ? '/focus-shield' : null;
  useEffect(() => {
    if (!ready) return;
    if (state.status === 'completed') router.replace('/focus-shield/complete' as Href);
    else if (state.status === 'idle') router.replace('/focus-shield' as Href);
  }, [ready, state.status, router]);

  const bag = useMemo(
    () => (bags ?? []).find((item) => item.id === state.bagId) ?? null,
    [bags, state.bagId],
  );

  const blockedApps = useMemo(() => {
    const byPackage = new Map<string, { packageName: string; appName: string; iconUri: string | null }>();
    for (const app of bag?.apps ?? []) {
      byPackage.set(app.packageName, { packageName: app.packageName, appName: app.appName, iconUri: app.iconUri });
    }
    return state.blockedPackages.map((packageName) => {
      const known = byPackage.get(packageName);
      return known ?? { packageName, appName: packageName, iconUri: null };
    });
  }, [bag, state.blockedPackages]);

  if (!supported) {
    return (
      <StackScreen title="Focus Shield" subtitle="Active session">
        <Card>
          <View style={styles.center}>
            <Ionicons name="shield-outline" size={34} color={colors.muted} />
            <AppText variant="subheading" align="center">
              Focus Shield is not available in this build
            </AppText>
            <AppText variant="body" color="secondary" align="center">
              App blocking needs the KAIROS Android development build with Accessibility and overlay permissions.
            </AppText>
            <Button label="Back" variant="secondary" onPress={() => router.replace('/(tabs)/focus' as Href)} style={{ marginTop: 8 }} />
          </View>
        </Card>
      </StackScreen>
    );
  }

  if (!ready || redirectTo || state.status === 'idle' || state.status === 'completed') {
    return (
      <StackScreen title="Focus Shield" subtitle="Active session">
        <Card>
          <LoadingState label={ready ? 'Opening…' : 'Checking your shield…'} />
        </Card>
      </StackScreen>
    );
  }

  const onBreak = state.status === 'break';
  const plannedMs = Math.max(1, state.plannedSeconds * 1000);
  const endsAt = state.endsAt ?? now;
  const remainingMs = Math.max(0, endsAt - now);
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const progress = Math.max(0, Math.min(1, 1 - remainingMs / plannedMs));
  const breakRemaining = Math.max(0, Math.ceil(((state.breakEndsAt ?? now) - now) / 1000));
  const breaksLeft = Math.max(0, MAX_BREAKS_PER_DAY - state.breaksToday);
  // During a break, show the break countdown rather than the overall session end time.
  const displaySeconds = onBreak ? breakRemaining : remainingSeconds;
  const largeClock = showSeconds
    ? formatClock(displaySeconds)
    : displaySeconds >= 3600
      ? `${Math.floor(displaySeconds / 3600)}:${String(Math.floor((displaySeconds % 3600) / 60)).padStart(2, '0')}`
      : `${String(Math.floor(displaySeconds / 60)).padStart(2, '0')}`;

  const handleBreak = async (minutes: number) => {
    if (breakBusy !== null) return;
    if (state.breaksToday >= MAX_BREAKS_PER_DAY) {
      toast('You have used all 3 breaks for today. Breaks reset at midnight.', 'error');
      return;
    }
    const ok = await confirm({
      title: `Take a ${minutes}-minute break?`,
      message: `Blocking pauses for ${minutes} minute${minutes === 1 ? '' : 's'} and resumes automatically when the break ends. You have ${breaksLeft} break${breaksLeft === 1 ? '' : 's'} left today.`,
      confirmLabel: 'Start break',
    });
    if (!ok) return;
    setBreakBusy(minutes);
    try {
      await startBreak(minutes);
      toast(`Break started · blocking resumes in ${minutes} min.`, 'success');
    } catch (e) {
      toast(errorMessage(e, 'Could not start a break.'), 'error');
    } finally {
      setBreakBusy(null);
    }
  };

  const handleResume = async () => {
    if (resuming) return;
    setResuming(true);
    try {
      resumeNativeMonitoring();
      await refresh();
      toast('Protection re-asserted. Blocked apps will show the pause screen again.', 'success');
    } finally {
      setResuming(false);
    }
  };

  return (
    <StackScreen
      title="Focus Shield"
      subtitle={onBreak ? 'On a short break' : 'Shield active'}
      refreshing={false}
      onRefresh={refresh}>
      <Card>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusPill,
              { backgroundColor: onBreak ? colors.warningSoft : colors.successSoft, borderRadius: theme.radii.full },
            ]}>
            <Ionicons
              name={onBreak ? 'cafe-outline' : 'shield-checkmark-outline'}
              size={14}
              color={onBreak ? colors.warning : colors.success}
            />
            <AppText variant="caption" weight="700" color={onBreak ? 'warning' : 'success'}>
              {onBreak ? 'Break in progress' : 'Blocking is on'}
            </AppText>
          </View>
          <AppText variant="caption" color="secondary" style={styles.flex} numberOfLines={1}>
            {state.bagName || bag?.name || 'Focus Shield'}
          </AppText>
        </View>

        <View style={styles.ringWrap}>
          <RingProgress
            progress={progress}
            size={236}
            strokeWidth={13}
            color={onBreak ? colors.warning : colors.primary}
            trackColor={colors.surfaceSecondary}>
            <View style={{ alignItems: 'center', gap: 2 }}>
              <AppText variant="number" style={{ fontSize: 46, lineHeight: 52, letterSpacing: -1 }}>
                {formatClock(displaySeconds)}
              </AppText>
              <AppText variant="caption" color="secondary">
                {onBreak ? 'break remaining' : 'remaining'}
              </AppText>
              <AppText variant="caption" color="muted">
                of {formatDuration(state.plannedSeconds, { compact: true })}
              </AppText>
            </View>
          </RingProgress>
        </View>

        <Pressable
          onPress={() => setFullScreen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open full-screen focus timer"
          style={({ pressed }) => [styles.fullScreenButton, { backgroundColor: colors.surfaceSecondary, opacity: pressed ? 0.72 : 1 }]}>
          <Ionicons name="expand-outline" size={17} color={colors.primary} />
          <AppText variant="small" weight="700" color="primary">Full-screen timer</AppText>
        </Pressable>

        {onBreak ? (
          <View style={[styles.breakBanner, { backgroundColor: colors.warningSoft, borderRadius: theme.radii.md }]}>
            <Ionicons name="cafe-outline" size={18} color={colors.warning} />
            <View style={styles.flex}>
              <AppText variant="body" weight="700" color="warning">
                Break ends in {formatClock(breakRemaining)}
              </AppText>
              <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
                Apps are available until the break ends.
              </AppText>
            </View>
          </View>
        ) : null}

        <View style={[styles.metaRow, { borderTopColor: colors.divider }]}>
          <View style={styles.metaCell}>
            <AppText variant="overline" color="muted">
              Started
            </AppText>
            <AppText variant="small" weight="600" style={{ marginTop: 2 }}>
              {state.startedAt ? formatTimestamp(state.startedAt) : '—'}
            </AppText>
          </View>
          <View style={[styles.metaDivider, { backgroundColor: colors.divider }]} />
          <View style={styles.metaCell}>
            <AppText variant="overline" color="muted">
              Ends
            </AppText>
            <AppText variant="small" weight="600" style={{ marginTop: 2 }}>
              {state.endsAt ? formatTimestamp(state.endsAt) : '—'}
            </AppText>
          </View>
          <View style={[styles.metaDivider, { backgroundColor: colors.divider }]} />
          <View style={styles.metaCell}>
            <AppText variant="overline" color="muted">
              Breaks
            </AppText>
            <AppText variant="small" weight="600" style={{ marginTop: 2 }}>
              {state.breaksUsed} used
            </AppText>
          </View>
        </View>
      </Card>

      {blockedApps.length > 0 ? (
        <View style={{ gap: 10 }}>
          <SectionTitle
            title="Apps being blocked"
            subtitle={`${blockedApps.length} app${blockedApps.length === 1 ? '' : 's'} in ${state.bagName || bag?.name || 'this bag'}`}
          />
          <Card padding={theme.layout.compact ? 12 : 14}>
            {blockedApps.map((app, index) => (
              <View key={app.packageName}>
                <View style={styles.appRow}>
                  {app.iconUri ? (
                    <Image source={{ uri: app.iconUri }} style={[styles.appIcon, { backgroundColor: colors.surfaceSecondary }]} />
                  ) : (
                    <View style={[styles.appIcon, styles.appIconFallback, { backgroundColor: colors.surfaceSecondary }]}>
                      <Ionicons name="apps-outline" size={17} color={colors.textSecondary} />
                    </View>
                  )}
                  <View style={styles.flex}>
                    <AppText variant="small" weight="600" numberOfLines={1}>
                      {app.appName}
                    </AppText>
                    
                  </View>
                  <Ionicons name="ban-outline" size={16} color={colors.danger} />
                </View>
                {index < blockedApps.length - 1 ? (
                  <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                ) : null}
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        <SectionTitle
          title="Take a break"
          subtitle={`${breaksLeft} of ${MAX_BREAKS_PER_DAY} break${breaksLeft === 1 ? '' : 's'} left today`}
        />
        <Card>
          <View style={styles.breakDotsRow}>
            <View style={styles.breakDots}>
              {Array.from({ length: MAX_BREAKS_PER_DAY }, (_, index) => {
                const used = index < state.breaksToday;
                return (
                  <View
                    key={index}
                    style={[
                      styles.breakDot,
                      {
                        backgroundColor: used ? colors.warning : colors.surfaceSecondary,
                        borderColor: used ? colors.warning : colors.border,
                      },
                    ]}>
                    <Ionicons name={used ? 'checkmark' : 'cafe-outline'} size={12} color={used ? colors.onAccent : colors.muted} />
                  </View>
                );
              })}
            </View>
            <AppText variant="caption" color="secondary" style={styles.flex}>
              {breaksLeft} left today
            </AppText>
          </View>

          {onBreak ? (
            <AppText variant="caption" color="muted" style={{ marginTop: 12 }}>
              Your next break is available when this one ends.
            </AppText>
          ) : state.breaksToday >= MAX_BREAKS_PER_DAY ? (
            <AppText variant="caption" color="secondary" style={{ marginTop: 12 }}>
              All breaks used for today. Your shield stays active until the session ends.
            </AppText>
          ) : (
            <>
              <View style={styles.breakButtons}>
                {BREAK_MINUTES.map((minutes) => (
                  <Button
                    key={minutes}
                    label={`${minutes} min`}
                    icon="cafe-outline"
                    variant="soft"
                    size="md"
                    loading={breakBusy === minutes}
                    disabled={breakBusy !== null}
                    onPress={() => void handleBreak(minutes)}
                    style={{ flex: 1 }}
                  />
                ))}
              </View>
              <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
                Protection resumes automatically when your break ends.
              </AppText>
            </>
          )}
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="While the shield is on" />
        <Card>
          <View style={{ gap: 12 }}>
            <InfoLine
              icon="phone-portrait-outline"
              text="Your timer keeps running when you lock your phone or leave KAIROS."
            />
            <InfoLine
              icon="eye-off-outline"
              text="Selected apps show a pause screen until your session ends."
            />
            <InfoLine
              icon="refresh-outline"
              text="If protection pauses, reopen KAIROS and resume it here."
            />
          </View>
          <Button
            label="Resume protection"
            icon="refresh-outline"
            variant="secondary"
            onPress={() => void handleResume()}
            loading={resuming}
            disabled={resuming}
            fullWidth
            style={{ marginTop: 14 }}
          />
        </Card>
      </View>

      <Modal
        visible={fullScreen}
        animationType="none"
        presentationStyle="fullScreen"
        onRequestClose={closeFullScreen}>
        <StatusBar hidden />
        <Animated.View style={[styles.fullScreenAnimated, { opacity: modalOpacity, transform: [{ translateY: modalOffset }] }]}>
          <SafeAreaView edges={['top', 'bottom']} style={[styles.fullScreenRoot, { backgroundColor: colors.background }]}>
          <View style={styles.fullScreenTop}>
            <View style={[styles.statusPill, { backgroundColor: onBreak ? colors.warningSoft : colors.successSoft, borderRadius: theme.radii.full }]}>
              <Ionicons name={onBreak ? 'cafe-outline' : 'shield-checkmark-outline'} size={14} color={onBreak ? colors.warning : colors.success} />
              <AppText variant="caption" weight="700" color={onBreak ? 'warning' : 'success'}>
                {onBreak ? 'Break in progress' : 'Shield active'}
              </AppText>
            </View>
            <Pressable
              onPress={closeFullScreen}
              accessibilityRole="button"
              accessibilityLabel="Close full-screen timer"
              hitSlop={12}
              style={[styles.closeFullScreen, { backgroundColor: colors.surfaceSecondary }]}>
              <Ionicons name="contract-outline" size={22} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.fullScreenCenter}>
            <AppText variant="overline" color="secondary" align="center">
              {state.bagName || bag?.name || 'FOCUS SHIELD'}
            </AppText>
            <AppText
              variant="number"
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.fullScreenClock, { color: onBreak ? colors.warning : colors.primary }]}>
              {largeClock}
            </AppText>
            <AppText variant="body" color="secondary" align="center">
              {onBreak ? 'Break time remaining' : 'Time remaining'}
            </AppText>
            <View style={[styles.fullScreenProgressTrack, { backgroundColor: colors.surfaceSecondary }]}>
              <View style={[styles.fullScreenProgressFill, { width: `${progress * 100}%`, backgroundColor: onBreak ? colors.warning : colors.primary }]} />
            </View>
            <AppText variant="caption" color="muted" align="center">
              {onBreak ? 'Protection resumes automatically after your break' : `${Math.round(progress * 100)}% complete`}
            </AppText>
          </View>

          <View style={[styles.fullScreenBottom, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Pressable
              onPress={() => setShowSeconds((value) => !value)}
              accessibilityRole="switch"
              accessibilityState={{ checked: showSeconds }}
              accessibilityLabel="Show seconds on the large timer"
              style={[styles.secondsToggle, { backgroundColor: colors.surfaceSecondary }]}>
              <Ionicons name={showSeconds ? 'timer-outline' : 'time-outline'} size={20} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <AppText variant="body" weight="700">Count seconds</AppText>
              </View>
              <View style={[styles.toggleTrack, { backgroundColor: showSeconds ? colors.primary : colors.border }]}>
                <View style={[styles.toggleThumb, { alignSelf: showSeconds ? 'flex-end' : 'flex-start', backgroundColor: colors.onAccent }]} />
              </View>
            </Pressable>
            <Pressable
              onPress={closeFullScreen}
              accessibilityRole="button"
              style={[styles.exitFullScreenButton, { backgroundColor: colors.primary }]}>
              <AppText variant="body" weight="700" color="onAccent">Done</AppText>
            </Pressable>
          </View>
          </SafeAreaView>
        </Animated.View>
      </Modal>
    </StackScreen>
  );
}

function InfoLine({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <View style={styles.infoRow}>
      <View style={[styles.infoIcon, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.sm }]}>
        <Ionicons name={icon} size={16} color={colors.textSecondary} />
      </View>
      <AppText variant="small" color="secondary" style={styles.flex}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', gap: 10, paddingVertical: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5 },
  ringWrap: { alignItems: 'center', marginTop: 16, marginBottom: 14 },
  fullScreenButton: { minHeight: 44, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 14 },
  fullScreenAnimated: { flex: 1 },
  fullScreenRoot: { flex: 1, paddingHorizontal: 22, justifyContent: 'space-between' },
  fullScreenTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 },
  closeFullScreen: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  fullScreenCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingVertical: 24 },
  fullScreenClock: { fontSize: 104, lineHeight: 116, letterSpacing: -4, textAlign: 'center', width: '100%', fontVariant: ['tabular-nums'] },
  fullScreenProgressTrack: { width: '100%', height: 8, borderRadius: 8, overflow: 'hidden', marginTop: 14 },
  fullScreenProgressFill: { height: '100%', borderRadius: 8 },
  fullScreenBottom: { borderWidth: 1, borderRadius: 22, padding: 14, gap: 12, marginBottom: 10 },
  secondsToggle: { minHeight: 64, borderRadius: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggleTrack: { width: 44, height: 26, borderRadius: 13, padding: 3, justifyContent: 'center' },
  toggleThumb: { width: 20, height: 20, borderRadius: 10 },
  exitFullScreenButton: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  breakBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12 },
  metaRow: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  metaCell: { flex: 1, alignItems: 'center' },
  metaDivider: { width: StyleSheet.hairlineWidth },
  appRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  appIcon: { width: 34, height: 34, borderRadius: 9 },
  appIconFallback: { alignItems: 'center', justifyContent: 'center' },
  breakDotsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  breakDots: { flexDirection: 'row', gap: 6 },
  breakDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  breakButtons: { flexDirection: 'row', gap: 8, marginTop: 14 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  infoIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { clockColorLabel, resolveClockColor, useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useKeepAwakeWhile } from '@/hooks/useKeepAwakeWhile';
import { useFeedback } from '@/providers/FeedbackProvider';
import { useFocusShield } from '@/providers/FocusShieldProvider';
import { useSettings } from '@/providers/SettingsProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { RingProgress } from '@/components/Progress';
import { SectionTitle } from '@/components/SectionTitle';
import { LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { HmsClock } from '@/components/HmsClock';
import { ClockColorPicker } from '@/components/ClockColorPicker';
import { listBags } from '@/repositories/shieldRepository';
import { resumeNativeMonitoring } from '@/services/focusShieldNative';
import { BREAK_MINUTES, MAX_BREAKS_PER_DAY } from '@/types/shield';
import { formatCountdown, formatDuration, formatTimestamp } from '@/utils/date';
import { errorMessage } from '@/utils/id';

export function ActiveShieldScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const params = useLocalSearchParams<{ fullscreen?: string }>();
  const { width, height } = useWindowDimensions();
  const { toast, confirm } = useFeedback();
  const { focusSettings, updateFocusSettings } = useSettings();
  const { supported, ready, state, now, refresh, startBreak } = useFocusShield();
  const { data: bags } = useQuery(() => listBags(), []);
  const [breakBusy, setBreakBusy] = useState<number | null>(null);
  const [resuming, setResuming] = useState(false);
  const [fullScreen, setFullScreen] = useState(() => params.fullscreen === '1' || params.fullscreen === 'true');
  const modalOpacity = useRef(new Animated.Value(0)).current;
  const modalOffset = useRef(new Animated.Value(28)).current;
  const halo = useRef(new Animated.Value(0)).current;

  useKeepAwakeWhile(fullScreen && focusSettings.fullScreenKeepAwake, 'kairos-shield-fullscreen');

  useEffect(() => {
    if (params.fullscreen === '1' || params.fullscreen === 'true') setFullScreen(true);
  }, [params.fullscreen]);

  useEffect(() => {
    if (!fullScreen) return;
    if (!theme.motion) {
      modalOpacity.setValue(1);
      modalOffset.setValue(0);
      return;
    }
    modalOpacity.setValue(0);
    modalOffset.setValue(28);
    Animated.parallel([
      Animated.timing(modalOpacity, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(modalOffset, { toValue: 0, damping: 20, stiffness: 150, mass: 0.8, useNativeDriver: true }),
    ]).start();
  }, [fullScreen, theme.motion, modalOpacity, modalOffset]);

  // Slow breathing halo behind the full-screen ring while the shield is running.
  useEffect(() => {
    if (!fullScreen || !theme.motion) {
      halo.stopAnimation();
      halo.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(halo, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [fullScreen, theme.motion, halo]);

  const clearFullscreenParam = () => {
    if (params.fullscreen) {
      try {
        router.setParams({ fullscreen: '' });
      } catch {
        // The route may not accept params in every navigation state; the local state still closes.
      }
    }
  };

  const closeFullScreen = () => {
    if (!theme.motion) {
      setFullScreen(false);
      clearFullscreenParam();
      return;
    }
    Animated.parallel([
      Animated.timing(modalOpacity, { toValue: 0, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(modalOffset, { toValue: 18, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) {
        setFullScreen(false);
        clearFullscreenParam();
      }
    });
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
  const accentColor = onBreak ? colors.warning : colors.primary;
  const accentSoft = onBreak ? colors.warningSoft : colors.successSoft;
  const accentToken = onBreak ? 'warning' : 'success';
  const fullScreenRingSize = Math.max(196, Math.min(width - 56, height * 0.34, 320));
  const fullScreenNumberSize = Math.max(30, Math.min(48, Math.round(fullScreenRingSize / 6.4)));
  const fullScreenClockColor = resolveClockColor(focusSettings.fullScreenClockColor, theme.isDark) ?? accentColor;
  const haloOpacity = halo.interpolate({ inputRange: [0, 1], outputRange: [0.32, 0.07] });
  const haloScale = halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });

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
              { backgroundColor: accentSoft, borderRadius: theme.radii.full },
            ]}>
            <Ionicons
              name={onBreak ? 'cafe-outline' : 'shield-checkmark-outline'}
              size={14}
              color={accentColor}
            />
            <AppText variant="caption" weight="700" color={accentToken}>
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
            color={accentColor}
            trackColor={colors.surfaceSecondary}>
            <View style={{ alignItems: 'center', gap: 2 }}>
              <HmsClock totalSeconds={displaySeconds} numberSize={28} color={accentColor} accentColor={accentColor} />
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
                Break ends in {formatCountdown(breakRemaining)}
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
            <ScrollView
              style={styles.flex}
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentContainerStyle={styles.fullScreenScroll}>
              <View style={styles.fullScreenTop}>
                <View style={[styles.statusPill, { backgroundColor: accentSoft, borderRadius: theme.radii.full }]}>
                  <Ionicons name={onBreak ? 'cafe-outline' : 'shield-checkmark-outline'} size={14} color={accentColor} />
                  <AppText variant="caption" weight="700" color={accentToken} numberOfLines={1}>
                    {onBreak ? 'On break' : 'Shield active'}
                  </AppText>
                </View>
                <View style={styles.fullScreenActions}>
                  <Pressable
                    onPress={() => updateFocusSettings({ fullScreenKeepAwake: !focusSettings.fullScreenKeepAwake })}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: focusSettings.fullScreenKeepAwake }}
                    accessibilityLabel="Keep screen awake"
                    hitSlop={6}
                    style={[
                      styles.awakePill,
                      {
                        backgroundColor: focusSettings.fullScreenKeepAwake ? accentSoft : colors.surfaceSecondary,
                        borderColor: focusSettings.fullScreenKeepAwake ? fullScreenClockColor : colors.border,
                        borderRadius: theme.radii.full,
                      },
                    ]}>
                    <Ionicons
                      name={focusSettings.fullScreenKeepAwake ? 'sunny' : 'sunny-outline'}
                      size={15}
                      color={focusSettings.fullScreenKeepAwake ? fullScreenClockColor : colors.textSecondary}
                    />
                    <AppText variant="caption" weight="700" color={focusSettings.fullScreenKeepAwake ? 'text' : 'secondary'}>
                      Keep awake
                    </AppText>
                  </Pressable>
                  <Pressable
                    onPress={closeFullScreen}
                    accessibilityRole="button"
                    accessibilityLabel="Close full-screen timer"
                    hitSlop={12}
                    style={[styles.closeFullScreen, { backgroundColor: colors.surfaceSecondary }]}>
                    <Ionicons name="contract-outline" size={22} color={colors.text} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.fullScreenCenter}>
                <AppText variant="overline" color="secondary" align="center">
                  {state.bagName || bag?.name || 'FOCUS SHIELD'}
                </AppText>
                <View style={[styles.fullScreenRingStage, { width: fullScreenRingSize, height: fullScreenRingSize }]}>
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.fullScreenHalo,
                      {
                        borderRadius: (fullScreenRingSize + 32) / 2,
                        borderColor: fullScreenClockColor,
                        opacity: haloOpacity,
                        transform: [{ scale: haloScale }],
                      },
                    ]}
                  />
                  <RingProgress
                    progress={progress}
                    size={fullScreenRingSize}
                    strokeWidth={Math.max(12, Math.round(fullScreenRingSize * 0.05))}
                    color={fullScreenClockColor}
                    trackColor={colors.surfaceSecondary}>
                    <HmsClock
                      totalSeconds={displaySeconds}
                      numberSize={fullScreenNumberSize}
                      color={fullScreenClockColor}
                      accentColor={fullScreenClockColor}
                    />
                  </RingProgress>
                </View>
                <AppText variant="body" color="secondary" align="center">
                  {onBreak ? 'Break time remaining' : 'Time remaining'}
                </AppText>
                <AppText variant="caption" color="muted" align="center">
                  {onBreak
                    ? 'Protection resumes automatically after your break'
                    : `${Math.round(progress * 100)}% of ${formatDuration(state.plannedSeconds, { compact: true })} complete`}
                </AppText>
              </View>

              <View style={[styles.fullScreenBottom, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.fullScreenColorBlock}>
                  <AppText variant="caption" color="muted" align="center">
                    Clock color · {clockColorLabel(focusSettings.fullScreenClockColor)}
                  </AppText>
                  <ClockColorPicker
                    value={focusSettings.fullScreenClockColor}
                    onChange={(id) => updateFocusSettings({ fullScreenClockColor: id })}
                  />
                </View>
                <View style={styles.fullScreenMetaRow}>
                  <View style={styles.fullScreenMetaCell}>
                    <AppText variant="overline" color="muted">
                      Ends
                    </AppText>
                    <AppText variant="small" weight="700" style={{ marginTop: 2 }}>
                      {state.endsAt ? formatTimestamp(state.endsAt) : '—'}
                    </AppText>
                  </View>
                  <View style={[styles.fullScreenMetaDivider, { backgroundColor: colors.divider }]} />
                  <View style={styles.fullScreenMetaCell}>
                    <AppText variant="overline" color="muted">
                      Breaks left
                    </AppText>
                    <AppText variant="small" weight="700" style={{ marginTop: 2 }}>
                      {breaksLeft} of {MAX_BREAKS_PER_DAY}
                    </AppText>
                  </View>
                </View>
                <Pressable
                  onPress={closeFullScreen}
                  accessibilityRole="button"
                  style={[styles.exitFullScreenButton, { backgroundColor: colors.primary }]}>
                  <Ionicons name="contract-outline" size={18} color={colors.onPrimary} />
                  <AppText variant="body" weight="700" color="onPrimary">Exit full screen</AppText>
                </Pressable>
              </View>
            </ScrollView>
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
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexShrink: 1,
  },
  ringWrap: { alignItems: 'center', marginTop: 16, marginBottom: 14 },
  fullScreenButton: { minHeight: 44, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 14 },
  fullScreenAnimated: { flex: 1 },
  fullScreenRoot: { flex: 1, paddingHorizontal: 20 },
  fullScreenScroll: { flexGrow: 1 },
  fullScreenTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, gap: 8 },
  fullScreenActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  awakePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 36,
    borderWidth: 1,
  },
  closeFullScreen: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  fullScreenCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingVertical: 12 },
  fullScreenRingStage: { alignItems: 'center', justifyContent: 'center' },
  fullScreenHalo: { position: 'absolute', top: -16, left: -16, right: -16, bottom: -16, borderWidth: 2 },
  fullScreenColorBlock: { alignItems: 'center', gap: 4 },
  fullScreenBottom: { borderWidth: 1, borderRadius: 22, padding: 14, gap: 12, marginBottom: 10 },
  fullScreenMetaRow: { flexDirection: 'row', alignItems: 'stretch' },
  fullScreenMetaCell: { flex: 1, alignItems: 'center' },
  fullScreenMetaDivider: { width: StyleSheet.hairlineWidth },
  exitFullScreenButton: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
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

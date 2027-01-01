import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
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
import Svg, { Circle } from 'react-native-svg';
import { clockColorLabel, resolveClockColor, useTheme } from '@/theme';
import { useSettings } from '@/providers/SettingsProvider';
import { useKeepAwakeWhile } from '@/hooks/useKeepAwakeWhile';
import type { FocusTimerKind, FocusTimerStatus } from '@/providers/FocusTimerProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { RingProgress } from '@/components/Progress';
import { HmsClock } from '@/components/HmsClock';
import { ClockColorPicker } from '@/components/ClockColorPicker';
import { formatDuration } from '@/utils/date';
import { isBreakKind, TIMER_KIND_ICON, TIMER_KIND_LABEL } from './timerConfig';

export interface FocusFullScreenTimerProps {
  visible: boolean;
  onClose: () => void;
  ready: boolean;
  kind: FocusTimerKind;
  status: FocusTimerStatus;
  remainingSeconds: number;
  elapsedSeconds: number;
  plannedSeconds: number;
  progress: number | null;
  contextLabel: string;
  cycleCount: number;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onFinishStopwatch: () => void;
}

const KEEP_AWAKE_TAG = 'kairos-fullscreen-timer';

/**
 * Immersive full-screen focus timer. Shows the countdown (or stopwatch) as structured
 * hours / minutes / seconds columns inside a large animated progress ring. Clock colour and
 * screen-awake preferences can be changed directly from the full-screen toolbar.
 */
export function FocusFullScreenTimer({
  visible,
  onClose,
  ready,
  kind,
  status,
  remainingSeconds,
  elapsedSeconds,
  plannedSeconds,
  progress,
  contextLabel,
  cycleCount,
  onStart,
  onPause,
  onResume,
  onReset,
  onFinishStopwatch,
}: FocusFullScreenTimerProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const { focusSettings, updateFocusSettings } = useSettings();
  const { width, height } = useWindowDimensions();
  const { motion } = theme;
  const keepAwake = focusSettings.fullScreenKeepAwake;

  useKeepAwakeWhile(visible && keepAwake, KEEP_AWAKE_TAG);

  const isStopwatch = kind === 'stopwatch';
  const isBreak = isBreakKind(kind);
  const running = status === 'running';
  const paused = status === 'paused';
  const active = running || paused;
  const displaySeconds = isStopwatch ? elapsedSeconds : remainingSeconds;
  const ringProgress = isStopwatch
    ? active
      ? (elapsedSeconds % 60) / 60
      : 0
    : progress ?? 0;

  const modeAccent = isBreak ? colors.warning : isStopwatch ? colors.info : colors.primary;
  const accentSoft = isBreak ? colors.warningSoft : isStopwatch ? colors.infoSoft : colors.primarySoft;
  const accentToken = isBreak ? 'warning' : isStopwatch ? 'info' : 'primary';
  const clockColor = resolveClockColor(focusSettings.fullScreenClockColor, theme.isDark) ?? modeAccent;
  const statusWord = status === 'idle' ? 'ready' : running ? 'running' : 'paused';

  const ringSize = Math.max(196, Math.min(width - 52, height * 0.36, 336));
  const dialSize = ringSize - 18;
  const numberSize = Math.max(30, Math.min(52, Math.round(dialSize / 6.3)));
  const ringStroke = Math.max(12, Math.round(ringSize * 0.05));

  const tickRadius = ringSize / 2 - 2;
  const tickCount = 60;
  const tickSpacing = (2 * Math.PI * tickRadius) / tickCount;
  const tickDash = tickSpacing * 0.3;

  const entrance = useRef(new Animated.Value(motion ? 0 : 1)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;

  // Soft entrance when the full-screen view opens.
  useEffect(() => {
    if (!visible) return;
    if (!motion) {
      entrance.setValue(1);
      return;
    }
    entrance.setValue(0);
    Animated.timing(entrance, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, motion, entrance]);

  // Slow breathing halo while the timer is counting.
  useEffect(() => {
    if (!visible || !running || !motion) {
      halo.stopAnimation();
      halo.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, {
          toValue: 1,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(halo, {
          toValue: 0,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, running, motion, halo]);

  // Orbiting accent dot while the timer is running.
  useEffect(() => {
    if (!visible || !running || !motion) {
      orbit.stopAnimation();
      orbit.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(orbit, {
        toValue: 1,
        duration: 14000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, running, motion, orbit]);

  const entranceOpacity = entrance.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const entranceScale = entrance.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const haloOpacity = halo.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.06] });
  const haloScale = halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const orbitRotate = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const progressLine = isStopwatch
    ? status === 'idle'
      ? 'Counts up · saves on finish'
      : `Elapsed · ${status === 'running' ? 'counting up' : 'paused'}`
    : status === 'idle'
      ? `Planned ${formatDuration(plannedSeconds, { compact: true })}`
      : `${formatDuration(Math.max(0, plannedSeconds - remainingSeconds), { compact: true })} elapsed of ${formatDuration(
          plannedSeconds,
          { compact: true },
        )}`;

  return (
    <Modal
      visible={visible}
      animationType={motion ? 'fade' : 'none'}
      presentationStyle="fullScreen"
      onRequestClose={onClose}>
      <StatusBar hidden />
      <SafeAreaView edges={['top', 'bottom']} style={[styles.root, { backgroundColor: colors.background }]}>
        <ScrollView
          style={styles.flex}
          showsVerticalScrollIndicator={false}
          bounces={false}
          contentContainerStyle={styles.scrollContent}>
          <View style={styles.topBar}>
            <View
              style={[
                styles.statusPill,
                { backgroundColor: accentSoft, borderRadius: theme.radii.full },
              ]}>
              <Ionicons name={TIMER_KIND_ICON[kind]} size={14} color={modeAccent} />
              <AppText variant="caption" weight="700" color={accentToken} numberOfLines={1}>
                {TIMER_KIND_LABEL[kind]} · {statusWord}
              </AppText>
            </View>

            <View style={styles.topActions}>
              <Pressable
                onPress={() => updateFocusSettings({ fullScreenKeepAwake: !keepAwake })}
                accessibilityRole="switch"
                accessibilityState={{ checked: keepAwake }}
                accessibilityLabel="Keep screen awake"
                hitSlop={6}
                style={[
                  styles.awakePill,
                  {
                    backgroundColor: keepAwake ? accentSoft : colors.surfaceSecondary,
                    borderColor: keepAwake ? clockColor : colors.border,
                    borderRadius: theme.radii.full,
                  },
                ]}>
                <Ionicons
                  name={keepAwake ? 'sunny' : 'sunny-outline'}
                  size={15}
                  color={keepAwake ? clockColor : colors.textSecondary}
                />
                <AppText variant="caption" weight="700" color={keepAwake ? 'text' : 'secondary'}>
                  Keep awake
                </AppText>
              </Pressable>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Exit full screen"
                hitSlop={12}
                style={[styles.closeButton, { backgroundColor: colors.surfaceSecondary }]}>
                <Ionicons name="contract-outline" size={22} color={colors.text} />
              </Pressable>
            </View>
          </View>

          <Animated.View
            style={[
              styles.center,
              { opacity: entranceOpacity, transform: [{ scale: entranceScale }] },
            ]}>
            <View style={styles.contextBlock}>
              <AppText variant="overline" color="muted" align="center">
                {isBreak ? 'On a break from' : isStopwatch ? 'Tracking' : 'Focusing on'}
              </AppText>
              <AppText variant="body" weight="600" align="center" numberOfLines={1}>
                {contextLabel}
              </AppText>
            </View>

            <View style={[styles.ringStage, { width: ringSize, height: ringSize }]}>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.halo,
                  {
                    borderRadius: (ringSize + 34) / 2,
                    borderColor: clockColor,
                    opacity: haloOpacity,
                    transform: [{ scale: haloScale }],
                  },
                ]}
              />
              <Svg width={ringSize} height={ringSize} style={StyleSheet.absoluteFill} pointerEvents="none">
                <Circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={tickRadius}
                  stroke={colors.border}
                  strokeWidth={4}
                  strokeLinecap="round"
                  strokeDasharray={`${tickDash} ${tickSpacing - tickDash}`}
                  fill="none"
                />
              </Svg>
              <RingProgress
                progress={Math.max(0, Math.min(1, ringProgress))}
                size={dialSize}
                strokeWidth={ringStroke}
                color={clockColor}
                trackColor={colors.surfaceSecondary}>
                <HmsClock
                  totalSeconds={displaySeconds}
                  numberSize={numberSize}
                  color={clockColor}
                  accentColor={clockColor}
                />
              </RingProgress>
              {running && motion ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    StyleSheet.absoluteFill,
                    styles.orbitLayer,
                    { transform: [{ rotate: orbitRotate }] },
                  ]}>
                  <View style={[styles.orbitDot, { backgroundColor: clockColor }]} />
                </Animated.View>
              ) : null}
            </View>

            <View style={styles.metaBlock}>
              <AppText variant="small" color="secondary" align="center">
                {progressLine}
              </AppText>
              {kind === 'pomodoro' && cycleCount > 0 ? (
                <AppText variant="caption" color="muted" align="center">
                  {cycleCount} pomodoro{cycleCount === 1 ? '' : 's'} completed
                </AppText>
              ) : null}
              {kind === 'pomodoro' && cycleCount === 0 ? (
                <AppText variant="caption" color="muted" align="center">
                  A break starts automatically when the timer ends
                </AppText>
              ) : null}
            </View>
          </Animated.View>

          <View style={styles.bottom}>
            <View style={styles.colorBlock}>
              <AppText variant="caption" color="muted" align="center">
                Clock color · {clockColorLabel(focusSettings.fullScreenClockColor)}
              </AppText>
              <ClockColorPicker
                value={focusSettings.fullScreenClockColor}
                onChange={(id) => updateFocusSettings({ fullScreenClockColor: id })}
              />
            </View>

            <View style={styles.controlsRow}>
              {status === 'idle' ? (
                <Button
                  label={isStopwatch ? 'Start stopwatch' : isBreak ? 'Start break' : 'Start focus'}
                  icon="play"
                  size="lg"
                  onPress={onStart}
                  disabled={!ready}
                  style={styles.flex}
                />
              ) : null}
              {running ? (
                <Button label="Pause" icon="pause" variant="secondary" size="lg" onPress={onPause} style={styles.flex} />
              ) : null}
              {paused ? (
                <Button label="Resume" icon="play" variant="primary" size="lg" onPress={onResume} style={styles.flex} />
              ) : null}
              {active && isStopwatch ? (
                <Button
                  label="Finish & save"
                  icon="checkmark-outline"
                  variant="success"
                  size="lg"
                  onPress={onFinishStopwatch}
                  style={styles.flex}
                />
              ) : null}
            </View>

            <View style={styles.footerRow}>
              {active ? (
                <Button
                  label={isStopwatch ? 'Discard' : 'Reset'}
                  icon="refresh-outline"
                  variant="ghost"
                  size="sm"
                  onPress={onReset}
                />
              ) : null}
              <Button
                label="Exit full screen"
                icon="contract-outline"
                variant="ghost"
                size="sm"
                onPress={onClose}
              />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 20 },
  scrollContent: { flexGrow: 1 },
  flex: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, gap: 8 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexShrink: 1,
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  awakePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 36,
    borderWidth: 1,
  },
  closeButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 10 },
  contextBlock: { alignItems: 'center', gap: 2, maxWidth: '90%' },
  ringStage: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', top: -17, left: -17, right: -17, bottom: -17, borderWidth: 2 },
  orbitLayer: { alignItems: 'center' },
  orbitDot: { width: 10, height: 10, borderRadius: 5, marginTop: -5 },
  metaBlock: { alignItems: 'center', gap: 4 },
  bottom: { gap: 10, paddingBottom: 6 },
  colorBlock: { alignItems: 'center', gap: 4 },
  controlsRow: { flexDirection: 'row', gap: 10 },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' },
});

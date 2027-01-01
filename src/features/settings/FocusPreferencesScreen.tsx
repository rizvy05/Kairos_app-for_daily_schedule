import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { clockColorLabel, useTheme } from '@/theme';
import { useSettings } from '@/providers/SettingsProvider';
import { useFocusTimer } from '@/providers/FocusTimerProvider';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Stepper } from '@/components/Stepper';
import { SwitchRow } from '@/components/SwitchRow';
import { SectionTitle } from '@/components/SectionTitle';
import { DurationPicker } from '@/components/DurationPicker';
import { ClockColorPicker } from '@/components/ClockColorPicker';
import { TonePicker } from '@/components/TonePicker';
import { FOCUS_TONE_OPTIONS, playAlertTone } from '@/services/sounds';
import {
  durationBoundsFor,
  durationForKind,
  durationPatchFor,
  TIMER_DURATION_PRESETS,
  TIMER_KIND_ICON,
  TIMER_KIND_LABEL,
  TIMER_MODE_OPTIONS,
} from '@/features/focus/timerConfig';
import type { FocusTimerKind } from '@/providers/FocusTimerProvider';
import { DEFAULT_FOCUS_SETTINGS } from '@/types/settings';
import { formatCountdown, formatDuration } from '@/utils/date';

const CONFIGURABLE_KINDS: FocusTimerKind[] = ['pomodoro', 'short_break', 'long_break', 'custom'];

export function FocusPreferencesScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const { focusSettings, updateFocusSettings } = useSettings();
  const { status } = useFocusTimer();
  const { confirm, toast } = useFeedback();
  const [selectedKind, setSelectedKind] = useState<FocusTimerKind>('pomodoro');

  const timerActive = status !== 'idle';
  const mode = useMemo(
    () => TIMER_MODE_OPTIONS.find((option) => option.value === selectedKind) ?? TIMER_MODE_OPTIONS[0],
    [selectedKind],
  );
  const bounds = durationBoundsFor(selectedKind);
  const durationSeconds = durationForKind(selectedKind, focusSettings);
  const presets = useMemo(
    () => TIMER_DURATION_PRESETS.filter((preset) => preset.seconds >= bounds.min && preset.seconds <= bounds.max),
    [bounds.min, bounds.max],
  );

  const handleReset = async () => {
    const ok = await confirm({
      title: 'Reset focus preferences?',
      message: 'Session lengths, break rhythm, alert tones and full-screen appearance return to their defaults.',
      confirmLabel: 'Reset',
      destructive: true,
    });
    if (!ok) return;
    updateFocusSettings({ ...DEFAULT_FOCUS_SETTINGS });
    toast('Focus preferences reset.', 'success');
  };

  return (
    <StackScreen title="Focus preferences" subtitle="Session lengths, breaks and alerts">
      <View style={{ gap: 10 }}>
        <SectionTitle
          title="Session lengths"
          subtitle="Pick a timer, then set its hours, minutes and seconds."
        />
        <Card>
          <View style={styles.modeGrid}>
            {CONFIGURABLE_KINDS.map((kind) => {
              const selected = kind === selectedKind;
              const label = TIMER_KIND_LABEL[kind];
              return (
                <Pressable
                  key={kind}
                  onPress={() => setSelectedKind(kind)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label} length`}
                  style={({ pressed }) => [
                    styles.modeTile,
                    {
                      backgroundColor: selected ? colors.primarySoft : colors.surfaceSecondary,
                      borderColor: selected ? colors.primary : 'transparent',
                      borderRadius: theme.radii.md,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}>
                  <Ionicons
                    name={TIMER_KIND_ICON[kind]}
                    size={16}
                    color={selected ? colors.primary : colors.textSecondary}
                  />
                  <View style={styles.flex}>
                    <AppText variant="small" weight="700" color={selected ? 'primary' : 'text'} numberOfLines={1}>
                      {label}
                    </AppText>
                    <AppText variant="caption" color="secondary" numberOfLines={1}>
                      {formatCountdown(durationForKind(kind, focusSettings))}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.editorHeader, { borderTopColor: colors.divider, marginTop: 14, paddingTop: 14 }]}>
            <View style={[styles.editorIcon, { backgroundColor: colors.primarySoft, borderRadius: theme.radii.md }]}>
              <Ionicons name={mode.icon} size={18} color={colors.primary} />
            </View>
            <View style={styles.flex}>
              <AppText variant="body" weight="600">
                {TIMER_KIND_LABEL[selectedKind]} length
              </AppText>
              <AppText variant="caption" color="secondary">
                {mode.description}
              </AppText>
            </View>
          </View>

          <View style={{ marginTop: 12 }}>
            <DurationPicker
              value={durationSeconds}
              min={bounds.min}
              max={bounds.max}
              onChange={(seconds) => updateFocusSettings(durationPatchFor(selectedKind, seconds))}
            />
          </View>

          <View style={styles.presetRow}>
            {presets.map((preset) => (
              <Chip
                key={preset.label}
                label={preset.label}
                size="sm"
                selected={durationSeconds === preset.seconds}
                onPress={() => updateFocusSettings(durationPatchFor(selectedKind, preset.seconds))}
                accessibilityLabel={`Set ${TIMER_KIND_LABEL[selectedKind]} to ${preset.label}`}
              />
            ))}
          </View>

          <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
            {timerActive
              ? `A timer is active. Length changes apply after it is reset or finishes (currently ${formatCountdown(durationSeconds)}).`
              : `Currently ${formatDuration(durationSeconds, { compact: true })}. Changes apply as soon as you return to Focus.`}
          </AppText>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Break rhythm" subtitle="How pomodoros lead into longer rest." />
        <Card>
          <Stepper
            label="Long break every"
            value={focusSettings.longBreakEvery}
            onChange={(value) => updateFocusSettings({ longBreakEvery: value })}
            min={2}
            max={8}
            step={1}
            suffix="pomodoros"
          />
          <View style={[styles.rhythmRow, { borderTopColor: colors.divider }]}>
            <Ionicons name="repeat-outline" size={15} color={colors.primary} />
            <AppText variant="caption" color="secondary" style={styles.flex}>
              Every {focusSettings.longBreakEvery} pomodoros you get a{' '}
              {formatDuration(focusSettings.longBreakSeconds, { compact: true })} long break; other breaks are{' '}
              {formatDuration(focusSettings.shortBreakSeconds, { compact: true })}.
            </AppText>
          </View>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Alerts" subtitle="Completion tones, sound effects and vibration." />
        <Card>
          <SwitchRow
            title="Completion sound"
            description="Play the chosen tone when a timer or break finishes"
            icon="musical-notes-outline"
            value={focusSettings.soundEnabled}
            onValueChange={(value) => updateFocusSettings({ soundEnabled: value })}
          />
          <View style={[styles.sectionBlock, { borderTopColor: colors.divider }]}>
            <AppText variant="label" color="secondary">
              Completion tone
            </AppText>
            <View style={{ marginTop: 8 }}>
              <TonePicker
                value={focusSettings.alertTone}
                options={FOCUS_TONE_OPTIONS}
                onChange={(tone) => updateFocusSettings({ alertTone: tone })}
                onPreview={playAlertTone}
              />
            </View>
          </View>
          <SwitchRow
            title="Cue sounds"
            description="Soft effects on start, pause, reset and the final 3 seconds"
            icon="volume-medium-outline"
            value={focusSettings.cueSoundsEnabled}
            onValueChange={(value) => updateFocusSettings({ cueSoundsEnabled: value })}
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

      <View style={{ gap: 10 }}>
        <SectionTitle title="Full-screen timer" subtitle="Clock color and display behavior in full-screen mode." />
        <Card>
          <View>
            <AppText variant="body" weight="600">
              Clock color
            </AppText>
            <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
              Pick a countdown accent, or let it follow the active timer mode.
            </AppText>
          </View>
          <View style={{ marginTop: 12, alignItems: 'center', gap: 6 }}>
            <ClockColorPicker
              value={focusSettings.fullScreenClockColor}
              onChange={(id) => updateFocusSettings({ fullScreenClockColor: id })}
            />
            <AppText variant="caption" color="muted">
              {clockColorLabel(focusSettings.fullScreenClockColor)}
            </AppText>
          </View>
          <View style={[styles.sectionBlock, { borderTopColor: colors.divider }]}>
            <SwitchRow
              title="Keep display on"
              description="Prevent screen sleep while the full-screen timer or Focus Shield is open"
              icon="sunny-outline"
              value={focusSettings.fullScreenKeepAwake}
              onValueChange={(value) => updateFocusSettings({ fullScreenKeepAwake: value })}
            />
          </View>
        </Card>
      </View>

      <Button
        label="Restore focus defaults"
        icon="refresh-outline"
        variant="secondary"
        onPress={() => void handleReset()}
        fullWidth
      />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeTile: {
    flexGrow: 1,
    flexBasis: '46%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderWidth: 1,
  },
  editorHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
  editorIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  sectionBlock: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 10, paddingTop: 12 },
  rhythmRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, COLOR_THEMES, THEME_MODES, RADIUS_OPTIONS, THEME_PALETTES } from '@/theme';
import type { CardStyle, ColorThemeId, Density, FontFamilyOption, FontScale } from '@/theme/tokens';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { SectionTitle } from '@/components/SectionTitle';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SwitchRow } from '@/components/SwitchRow';
import { TimeField } from '@/components/FormPickers';
import { ErrorBanner } from '@/components/EmptyState';
import { DEFAULT_WIDGETS, widgetMeta } from '@/constants/widgets';
import { listWidgetPreferences, saveWidgetPreferences } from '@/repositories/dashboardRepository';
import type { WidgetId, WidgetPreference } from '@/types/models';
import { formatTimeString } from '@/utils/date';
import { errorMessage } from '@/utils/id';

const DENSITY_OPTIONS: { value: Density; label: string }[] = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
];

const CARD_STYLE_OPTIONS: { value: CardStyle; label: string }[] = [
  { value: 'soft', label: 'Soft' },
  { value: 'flat', label: 'Flat' },
  { value: 'outlined', label: 'Outlined' },
];

const FONT_SCALE_OPTIONS: { value: FontScale; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
];

const FONT_FAMILY_OPTIONS: { value: FontFamilyOption; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'serif', label: 'Serif' },
];

export function AppearanceScreen() {
  const { theme, updateAppearance, resetAppearance } = useTheme();
  const { colors } = theme;
  const prefs = theme.preferences;
  const { toast, confirm } = useFeedback();

  const { data: storedWidgets, error: widgetError, refresh: refreshWidgets } = useQuery(() => listWidgetPreferences(), []);
  const [widgets, setWidgets] = useState<WidgetPreference[] | null>(null);
  useEffect(() => {
    if (storedWidgets) setWidgets(storedWidgets);
  }, [storedWidgets]);
  const orderedWidgets = widgets ?? DEFAULT_WIDGETS;

  const persistWidgets = async (next: WidgetPreference[]) => {
    const normalized = next.map((pref, index) => ({ ...pref, position: index }));
    setWidgets(normalized);
    try {
      await saveWidgetPreferences(normalized);
    } catch (e) {
      toast(errorMessage(e, 'Could not save your widget layout.'), 'error');
      void refreshWidgets();
    }
  };

  const toggleWidget = (id: WidgetId, visible: boolean) => {
    void persistWidgets(orderedWidgets.map((pref) => (pref.widgetId === id ? { ...pref, visible } : pref)));
  };

  const moveWidget = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= orderedWidgets.length) return;
    const next = [...orderedWidgets];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    void persistWidgets(next);
  };

  const setAutoSwitch = (enabled: boolean) => {
    // Both flags drive the same scheduled light/dark switch; keep them in sync.
    updateAppearance({ autoDayNight: enabled, scheduleEnabled: enabled });
  };

  const timerEnabled = prefs.autoDayNight || prefs.scheduleEnabled;
  const visibleCount = orderedWidgets.filter((pref) => pref.visible).length;

  const handleReset = async () => {
    const ok = await confirm({
      title: 'Reset appearance?',
      message: 'Colour theme, mode, layout, typography, motion, navigation and home widget layout return to the KAIROS defaults. Your data is not affected.',
      confirmLabel: 'Reset appearance',
      destructive: true,
    });
    if (!ok) return;
    resetAppearance();
    await persistWidgets(DEFAULT_WIDGETS);
    toast('Appearance reset to defaults.', 'success');
  };

  return (
    <StackScreen title="Appearance Studio" subtitle="Make KAIROS feel like yours">
      <Card>
        <AppText variant="overline" color="primary">
          Live preview
        </AppText>
        <AppText variant="heading" style={{ marginTop: 6 }}>
          {theme.themeName} · {theme.resolvedMode === 'dark' ? 'Dark' : 'Light'}
        </AppText>
        <AppText variant="small" color="secondary" style={{ marginTop: 4 }}>
          Every change applies instantly across the app and is saved on this device.
        </AppText>
        <View style={styles.previewRow}>
          <View style={[styles.previewChip, { backgroundColor: colors.primary }]}>
            <AppText variant="caption" weight="700" color="onPrimary">
              Accent
            </AppText>
          </View>
          <View style={[styles.previewChip, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border, borderWidth: 1 }]}>
            <AppText variant="caption" weight="600" color="secondary">
              Surface
            </AppText>
          </View>
          <View style={[styles.previewDot, { backgroundColor: colors.success }]} />
          <View style={[styles.previewDot, { backgroundColor: colors.warning }]} />
          <View style={[styles.previewDot, { backgroundColor: colors.info }]} />
        </View>
      </Card>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Colour theme" subtitle="Four curated palettes, each with a light and dark side" />
        <View style={styles.themeGrid}>
          {COLOR_THEMES.map((meta) => {
            const selected = prefs.colorTheme === meta.id;
            const light = THEME_PALETTES[meta.id].light;
            const dark = THEME_PALETTES[meta.id].dark;
            return (
              <ThemeCard
                key={meta.id}
                name={meta.name}
                tagline={meta.tagline}
                selected={selected}
                light={light}
                dark={dark}
                onPress={() => updateAppearance({ colorTheme: meta.id as ColorThemeId })}
              />
            );
          })}
        </View>
        <Card padding={theme.layout.compact ? 12 : 14}>
          <AppText variant="caption" color="secondary">
            {COLOR_THEMES.find((item) => item.id === prefs.colorTheme)?.description}
          </AppText>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Mode" subtitle="Light, dark, or follow your device" />
        <Card>
          <SegmentedControl
            options={THEME_MODES.map((mode) => ({ value: mode.value, label: mode.label }))}
            value={prefs.mode}
            onChange={(value) => updateAppearance({ mode: value })}
            accessibilityLabel="Colour mode"
          />
          <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
            {timerEnabled
              ? `Scheduled switching is on, so the ${prefs.mode} choice is overridden between ${formatTimeString(prefs.dayStart)} and ${formatTimeString(prefs.nightStart)}.`
              : `${THEME_MODES.find((mode) => mode.value === prefs.mode)?.description ?? ''}. Currently showing the ${theme.resolvedMode} palette.`}
          </AppText>
        </Card>

        <Card padding={theme.layout.compact ? 12 : 16}>
          <SwitchRow
            title="Auto day / night switch"
            description="Use the light palette during the day and the dark palette at night"
            icon="contrast-outline"
            value={timerEnabled}
            onValueChange={setAutoSwitch}
          />
          {timerEnabled ? (
            <View style={{ marginTop: 10, gap: 12 }}>
              <TimeField
                label="Day starts"
                value={prefs.dayStart}
                onChange={(value) => {
                  if (value) updateAppearance({ dayStart: value });
                }}
                placeholder="07:00"
                hint="From this time the light palette is used."
              />
              <TimeField
                label="Night starts"
                value={prefs.nightStart}
                onChange={(value) => {
                  if (value) updateAppearance({ nightStart: value });
                }}
                placeholder="21:00"
                hint="From this time the dark palette is used until the day starts again."
              />
              <AppText variant="caption" color="muted">
                Light from {formatTimeString(prefs.dayStart)} to {formatTimeString(prefs.nightStart)}
                {prefs.dayStart === prefs.nightStart ? ' (day is treated as always on when the times match)' : prefs.dayStart > prefs.nightStart ? ', wrapping past midnight' : ''}. The switch happens automatically while the app is open.
              </AppText>
            </View>
          ) : null}
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Layout & shape" subtitle="Density, card style and corner radius" />
        <Card>
          <FieldLabel label="Density" />
          <SegmentedControl
            options={DENSITY_OPTIONS}
            value={prefs.density}
            onChange={(value) => updateAppearance({ density: value })}
            accessibilityLabel="Layout density"
          />
          <AppText variant="caption" color="muted" style={{ marginTop: 8 }}>
            {prefs.density === 'compact'
              ? 'Tighter spacing and padding — more content fits on screen.'
              : 'Roomy spacing and padding — calmer, easier to scan.'}
          </AppText>

          <FieldLabel label="Card style" style={{ marginTop: 16 }} />
          <SegmentedControl
            options={CARD_STYLE_OPTIONS}
            value={prefs.cardStyle}
            onChange={(value) => updateAppearance({ cardStyle: value })}
            accessibilityLabel="Card style"
          />

          <FieldLabel label="Corner radius" style={{ marginTop: 16 }} />
          <View style={styles.radiusRow}>
            {RADIUS_OPTIONS.map((option) => {
              const selected = prefs.radius === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => updateAppearance({ radius: option })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Corner radius ${option}`}
                  style={({ pressed }) => [
                    styles.radiusOption,
                    {
                      backgroundColor: selected ? colors.primarySoft : colors.surfaceSecondary,
                      borderColor: selected ? colors.primary : colors.border,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}>
                  <View
                    style={[
                      styles.radiusSample,
                      {
                        borderTopLeftRadius: option,
                        borderColor: selected ? colors.primary : colors.muted,
                      },
                    ]}
                  />
                  <AppText variant="caption" weight={selected ? '700' : '500'} color={selected ? 'primary' : 'secondary'}>
                    {option}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card>
          <FieldLabel label="Text size" />
          <SegmentedControl
            options={FONT_SCALE_OPTIONS}
            value={prefs.fontScale}
            onChange={(value) => updateAppearance({ fontScale: value })}
            accessibilityLabel="Text size"
          />
          <FieldLabel label="Typeface" style={{ marginTop: 16 }} />
          <SegmentedControl
            options={FONT_FAMILY_OPTIONS}
            value={prefs.fontFamily}
            onChange={(value) => updateAppearance({ fontFamily: value })}
            accessibilityLabel="Typeface"
          />
          <AppText variant="caption" color="muted" style={{ marginTop: 8 }}>
            {prefs.fontFamily === 'serif'
              ? 'Uses the system serif typeface for a more editorial feel.'
              : 'Uses your device’s system typeface.'}{' '}
            Text size scales the whole app between 93% and 109%.
          </AppText>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Motion" subtitle="Control transitions and animations" />
        <Card padding={theme.layout.compact ? 12 : 16}>
          <SwitchRow
            title="Animations"
            description="Screen transitions, fades and chart reveals"
            icon="sparkles-outline"
            value={prefs.animations}
            onValueChange={(value) => updateAppearance({ animations: value })}
          />
          <SwitchRow
            title="Reduced motion"
            description="Turn off motion everywhere, regardless of the animation switch"
            icon="eye-off-outline"
            value={prefs.reducedMotion}
            onValueChange={(value) => updateAppearance({ reducedMotion: value })}
          />
          <AppText variant="caption" color="muted" style={{ marginTop: 4 }}>
            Motion is currently {theme.motion ? 'on' : 'off'}.
          </AppText>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Navigation" subtitle="How the bottom tab bar looks" />
        <Card padding={theme.layout.compact ? 12 : 16}>
          <SwitchRow
            title="Floating tab bar"
            description="A rounded bar that floats above the content"
            icon="albums-outline"
            value={prefs.navFloating}
            onValueChange={(value) => updateAppearance({ navFloating: value })}
          />
          <SwitchRow
            title="Show tab labels"
            description="Display names under the tab icons"
            icon="text-outline"
            value={prefs.navLabels}
            onValueChange={(value) => updateAppearance({ navLabels: value })}
          />
          <AppText variant="caption" color="muted" style={{ marginTop: 4 }}>
            Changes apply to the tab bar immediately.
          </AppText>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle
          title="Home widgets"
          subtitle={`${visibleCount} of ${orderedWidgets.length} visible · reorder with the arrows`}
        />
        {widgetError ? <ErrorBanner message={widgetError} onRetry={() => void refreshWidgets()} /> : null}
        <Card padding={theme.layout.compact ? 10 : 14}>
          {orderedWidgets.map((pref, index) => {
            const meta = widgetMeta(pref.widgetId);
            return (
              <View key={pref.widgetId}>
                <View style={[styles.widgetRow, { paddingVertical: theme.layout.compact ? 7 : 9 }]}>
                  <View style={[styles.widgetIcon, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.sm }]}>
                    <Ionicons name={meta.icon} size={17} color={pref.visible ? colors.text : colors.muted} />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="small" weight="600" color={pref.visible ? 'text' : 'secondary'}>
                      {meta.label}
                    </AppText>
                    <AppText variant="caption" color="muted" numberOfLines={1}>
                      {meta.description}
                    </AppText>
                  </View>
                  <IconButton
                    icon="chevron-up"
                    accessibilityLabel={`Move ${meta.label} up`}
                    size={30}
                    iconSize={16}
                    color={colors.textSecondary}
                    backgroundColor={colors.surfaceSecondary}
                    disabled={index === 0}
                    onPress={() => moveWidget(index, -1)}
                  />
                  <IconButton
                    icon="chevron-down"
                    accessibilityLabel={`Move ${meta.label} down`}
                    size={30}
                    iconSize={16}
                    color={colors.textSecondary}
                    backgroundColor={colors.surfaceSecondary}
                    disabled={index === orderedWidgets.length - 1}
                    onPress={() => moveWidget(index, 1)}
                  />
                  <Pressable
                    onPress={() => toggleWidget(pref.widgetId, !pref.visible)}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: pref.visible }}
                    accessibilityLabel={`${pref.visible ? 'Hide' : 'Show'} ${meta.label} on Home`}
                    hitSlop={6}
                    style={[
                      styles.eyeButton,
                      {
                        backgroundColor: pref.visible ? colors.primarySoft : colors.surfaceSecondary,
                        borderColor: pref.visible ? colors.primaryBorder : colors.border,
                      },
                    ]}>
                    <Ionicons
                      name={pref.visible ? 'eye-outline' : 'eye-off-outline'}
                      size={17}
                      color={pref.visible ? colors.primary : colors.muted}
                    />
                  </Pressable>
                </View>
                {index < orderedWidgets.length - 1 ? (
                  <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                ) : null}
              </View>
            );
          })}
        </Card>
        <AppText variant="caption" color="muted">
          Hidden widgets stay configured — flip the eye to bring them back. The order here is the order on your Home tab.
        </AppText>
      </View>

      <Button label="Reset appearance to defaults" icon="refresh-outline" variant="secondary" onPress={() => void handleReset()} fullWidth />
    </StackScreen>
  );
}

function FieldLabel({ label, style }: { label: string; style?: object }) {
  return (
    <AppText variant="label" color="secondary" style={[{ marginBottom: 8 }, style]}>
      {label}
    </AppText>
  );
}

function ThemeCard({
  name,
  tagline,
  selected,
  light,
  dark,
  onPress,
}: {
  name: string;
  tagline: string;
  selected: boolean;
  light: { background: string; card: string; border: string; text: string; accent: string; onAccent: string };
  dark: { background: string; card: string; border: string; text: string; accent: string; onAccent: string };
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${name} theme${selected ? ', selected' : ''}`}
      style={({ pressed }) => [
        styles.themeCard,
        {
          backgroundColor: colors.card,
          borderColor: selected ? colors.primary : colors.border,
          borderRadius: theme.radii.lg,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      <View style={styles.themePreview}>
        {[light, dark].map((palette, index) => (
          <View
            key={index}
            style={[
              styles.themeHalf,
              {
                backgroundColor: palette.background,
                borderTopLeftRadius: index === 0 ? Math.max(8, theme.radii.lg - 5) : 0,
                borderBottomLeftRadius: index === 0 ? Math.max(8, theme.radii.lg - 5) : 0,
                borderTopRightRadius: index === 1 ? Math.max(8, theme.radii.lg - 5) : 0,
                borderBottomRightRadius: index === 1 ? Math.max(8, theme.radii.lg - 5) : 0,
              },
            ]}>
            <View style={{ width: '62%', height: 7, borderRadius: 4, backgroundColor: palette.text, opacity: 0.85 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 }}>
              <View style={[styles.themeAccent, { backgroundColor: palette.accent }]}>
                <View style={[styles.themeAccentDot, { backgroundColor: palette.onAccent }]} />
              </View>
              <View style={{ flex: 1, height: 20, borderRadius: 6, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border }} />
            </View>
          </View>
        ))}
      </View>
      <View style={styles.themeFooter}>
        <View style={styles.flex}>
          <AppText variant="label" color={selected ? 'primary' : 'text'} numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="caption" color="muted" numberOfLines={1}>
            {tagline}
          </AppText>
        </View>
        <View
          style={[
            styles.radio,
            {
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.primary : 'transparent',
            },
          ]}>
          {selected ? <Ionicons name="checkmark" size={13} color={colors.onPrimary} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  previewChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  previewDot: { width: 18, height: 18, borderRadius: 9 },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  themeCard: { flexGrow: 1, flexBasis: '46%', borderWidth: 1.5, padding: 8, gap: 9 },
  themePreview: { flexDirection: 'row', height: 74 },
  themeHalf: { flex: 1, padding: 8, justifyContent: 'center' },
  themeAccent: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  themeAccentDot: { width: 8, height: 8, borderRadius: 4 },
  themeFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2, paddingBottom: 2 },
  radio: { width: 21, height: 21, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radiusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  radiusOption: { width: 68, alignItems: 'center', gap: 5, paddingVertical: 9, borderRadius: 12, borderWidth: 1.5 },
  radiusSample: { width: 26, height: 26, borderWidth: 2.5, borderRightWidth: 0, borderBottomWidth: 0 },
  widgetRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  widgetIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  eyeButton: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

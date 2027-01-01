import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { useFocusShield } from '@/providers/FocusShieldProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Chip } from '@/components/Chip';
import { DurationPicker } from '@/components/DurationPicker';
import { HmsClock } from '@/components/HmsClock';
import { SectionTitle } from '@/components/SectionTitle';
import { ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { listBags, listShieldSessions } from '@/repositories/shieldRepository';
import {
  hasAccessibilityPermission,
  hasOverlayPermission,
  openAccessibilitySettings,
  openOverlaySettings,
} from '@/services/focusShieldNative';
import { STORAGE_KEYS, readJson, writeJson } from '@/services/storage';
import {
  MAX_BAG_APPS,
  SHIELD_MAX_CUSTOM_MINUTES,
  SHIELD_MIN_CUSTOM_MINUTES,
  SHIELD_PRESETS,
} from '@/types/shield';
import type { ShieldApp, ShieldBag, ShieldSession } from '@/types/models';
import { formatDuration, formatTimestamp } from '@/utils/date';
import { errorMessage } from '@/utils/id';
import { SlideToStart } from './SlideToStart';

interface PermissionSnapshot {
  accessibility: boolean;
  overlay: boolean;
}

interface ShieldOverviewData {
  bags: ShieldBag[];
  recent: ShieldSession[];
}

function readPermissions(): PermissionSnapshot {
  return { accessibility: hasAccessibilityPermission(), overlay: hasOverlayPermission() };
}

function AppIcon({ app, size }: { app: Pick<ShieldApp, 'appName' | 'iconUri'>; size: number }) {
  const { theme } = useTheme();
  const { colors } = theme;
  const [failed, setFailed] = useState(false);
  const uri = app.iconUri;
  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        onError={() => setFailed(true)}
        style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: colors.surfaceSecondary }}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.24,
        backgroundColor: colors.surfaceSecondary,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <AppText variant="label" color="secondary" style={{ fontSize: Math.max(10, size * 0.42), lineHeight: size * 0.56 }}>
        {(app.appName.trim().charAt(0) || '?').toUpperCase()}
      </AppText>
    </View>
  );
}

export function FocusShieldScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast } = useFeedback();
  const { supported, ready, state, refresh, startSession } = useFocusShield();

  const { data, loading, refreshing, error, refresh: reload } = useQuery<ShieldOverviewData>(async () => {
    const [bags, sessions] = await Promise.all([listBags(), listShieldSessions(20)]);
    return {
      bags,
      recent: sessions.filter((session) => session.status === 'completed').slice(0, 3),
    };
  }, []);

  const [permissions, setPermissions] = useState<PermissionSnapshot>(() =>
    supported ? readPermissions() : { accessibility: false, overlay: false },
  );
  const refreshPermissions = useCallback(() => {
    if (!supported) return;
    setPermissions(readPermissions());
  }, [supported]);

  useFocusEffect(
    useCallback(() => {
      refreshPermissions();
    }, [refreshPermissions]),
  );

  useEffect(() => {
    if (!supported) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') refreshPermissions();
    });
    return () => sub.remove();
  }, [supported, refreshPermissions]);

  // Continue an in-progress or finished session where it left off.
  useEffect(() => {
    if (!ready) return;
    if (state.status === 'active' || state.status === 'break') {
      router.replace('/focus-shield/active' as Href);
    } else if (state.status === 'completed') {
      router.replace('/focus-shield/complete' as Href);
    }
  }, [ready, state.status, router]);

  const bags = data?.bags ?? [];
  const recent = data?.recent ?? [];

  // ----- selected bag (persisted) -----
  const [selectedBagId, setSelectedBagId] = useState<number | null>(null);
  const [selectionLoaded, setSelectionLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void readJson<number | null>(STORAGE_KEYS.shieldSelectedBag, null).then((stored) => {
      if (cancelled) return;
      if (typeof stored === 'number' && Number.isFinite(stored)) setSelectedBagId(stored);
      setSelectionLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectionLoaded || bags.length === 0) return;
    if (selectedBagId !== null && bags.some((bag) => bag.id === selectedBagId)) return;
    setSelectedBagId(bags[0].id);
  }, [selectionLoaded, bags, selectedBagId]);

  const selectBag = (bag: ShieldBag) => {
    setSelectedBagId(bag.id);
    void writeJson(STORAGE_KEYS.shieldSelectedBag, bag.id);
  };

  const selectedBag = useMemo(
    () => bags.find((bag) => bag.id === selectedBagId) ?? null,
    [bags, selectedBagId],
  );

  // ----- duration -----
  const [durationKey, setDurationKey] = useState<string>('45');
  const [customSeconds, setCustomSeconds] = useState<number>(60 * 60);
  const durationSeconds = durationKey === 'custom'
    ? customSeconds
    : (SHIELD_PRESETS.find((preset) => preset.key === durationKey)?.minutes ?? 45) * 60;
  const minutes = durationSeconds / 60;

  const [busy, setBusy] = useState(false);

  const permissionsGranted = permissions.accessibility && permissions.overlay;
  const bagReady = selectedBag !== null && selectedBag.apps.length > 0;
  const lockedReason = !ready
    ? 'Preparing Focus Shield…'
    : !permissions.accessibility
      ? 'Allow Accessibility access for KAIROS Focus Shield to unlock.'
      : !permissions.overlay
        ? 'Allow KAIROS to display over other apps to unlock.'
        : !selectedBag
          ? 'Choose a bag to block.'
          : selectedBag.apps.length === 0
            ? `Add at least one app to ${selectedBag.name}.`
            : null;

  const handleStart = async () => {
    if (busy) return;
    if (!selectedBag) {
      toast('Choose a bag first.', 'error');
      return;
    }
    if (selectedBag.apps.length === 0) {
      toast(`${selectedBag.name} is empty. Add at least one app before starting.`, 'error');
      return;
    }
    const freshPermissions = supported ? readPermissions() : { accessibility: false, overlay: false };
    setPermissions(freshPermissions);
    if (!freshPermissions.accessibility || !freshPermissions.overlay) {
      toast('Grant both permissions above before starting.', 'error');
      return;
    }
    setBusy(true);
    try {
      await startSession(selectedBag, minutes);
      // The provider state becomes active and the effect above opens the active screen.
    } catch (e) {
      toast(errorMessage(e, 'Focus Shield could not start.'), 'error');
      refreshPermissions();
      void refresh();
    } finally {
      setBusy(false);
    }
  };

  const openPermission = (kind: 'accessibility' | 'overlay') => {
    const opened = kind === 'accessibility' ? openAccessibilitySettings() : openOverlaySettings();
    if (!opened) toast('Could not open Android settings on this device.', 'error');
  };

  const handleRefresh = () => {
    refreshPermissions();
    void refresh();
    return reload();
  };

  const endTimePreview = useMemo(() => {
    const end = new Date(Date.now() + minutes * 60 * 1000);
    return end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }, [minutes]);

  if (!supported) {
    return (
      <StackScreen title="Focus Shield" subtitle="Native app blocking for Android">
        <Card>
          <View style={styles.center}>
            <View style={[styles.bigIcon, { backgroundColor: colors.primarySoft, borderRadius: theme.radii.xl }]}>
              <Ionicons name="shield-checkmark-outline" size={34} color={colors.primary} />
            </View>
            <AppText variant="heading" align="center">
              Android development build required
            </AppText>
            <AppText variant="body" color="secondary" align="center">
              Focus Shield blocks the apps you choose while a focus session is running. It is a native Android feature, so it is not
              available in Expo Go, on iOS, or in this build.
            </AppText>
          </View>
          <View style={{ marginTop: 18, gap: 12 }}>
            <FeatureLine
              icon="albums-outline"
              title="Three bags, up to five apps each"
              body="Group the apps that pull you away — social, video, games — and pick real installed apps with their icons."
            />
            <FeatureLine
              icon="timer-outline"
              title="15 minutes to 10 hours"
              body="Start with 15 min, 45 min or 3 hours, or set a custom length between 30 minutes and 10 hours."
            />
            <FeatureLine
              icon="hand-left-outline"
              title="Real blocking screen"
              body="Opening a blocked app shows a full-screen reminder with the remaining time, so the pause is conscious."
            />
            <FeatureLine
              icon="cafe-outline"
              title="Three short breaks a day"
              body="Take 2, 5 or 10 minute breaks when you need them. They reset at midnight."
            />
          </View>
        </Card>
        <Card padding={theme.layout.compact ? 12 : 14}>
          <View style={styles.tipRow}>
            <Ionicons name="information-circle-outline" size={18} color={colors.muted} />
            <AppText variant="caption" color="secondary" style={styles.flex}>
              To use Focus Shield, install the KAIROS Android development build or release APK on an Android device. Everything else in
              KAIROS works in this build.
            </AppText>
          </View>
        </Card>
        <Button label="Back" icon="arrow-back-outline" variant="secondary" onPress={() => router.back()} fullWidth />
      </StackScreen>
    );
  }

  return (
    <StackScreen
      title="Focus Shield"
      subtitle="Lock distracting apps until your session ends"
      refreshing={refreshing}
      onRefresh={handleRefresh}>
      {error ? <ErrorBanner message={error} onRetry={() => void reload()} /> : null}

      {/* Permissions */}
      <Card>
        <AppText variant="subheading">Permissions</AppText>
        <AppText variant="caption" color="secondary" style={{ marginTop: 2, marginBottom: 8 }}>
          Allow these two permissions so Focus Shield can pause selected apps.
        </AppText>
        <PermissionRow
          granted={permissions.accessibility}
          icon="accessibility-outline"
          title="Accessibility access"
          description="Detects when you open an app in your selected bag."
          onOpen={() => openPermission('accessibility')}
        />
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginVertical: 6 }} />
        <PermissionRow
          granted={permissions.overlay}
          icon="layers-outline"
          title="Display over other apps"
          description="Displays the pause screen over selected apps."
          onOpen={() => openPermission('overlay')}
        />
        <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
          Return here after changing a permission.
        </AppText>
      </Card>

      {/* Bags */}
      <View style={{ gap: 10 }}>
        <SectionTitle
          title="Choose a bag"
          subtitle="Select the group of apps you want to pause."
        />
        {loading && !data ? (
          <Card>
            <LoadingState label="Loading your bags…" />
          </Card>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bagRow}>
            {bags.map((bag) => {
              const selected = bag.id === selectedBagId;
              return (
                <Pressable
                  key={bag.id}
                  onPress={() => selectBag(bag)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${bag.name}, ${bag.apps.length} app${bag.apps.length === 1 ? '' : 's'}${selected ? ', selected' : ''}`}
                  style={({ pressed }) => [
                    styles.bagCard,
                    {
                      backgroundColor: colors.card,
                      borderRadius: theme.radii.lg,
                      borderColor: selected ? colors.primary : colors.border,
                      borderWidth: selected ? 2 : 1,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}>
                  <View style={styles.bagHeader}>
                    <View style={styles.bagTitleWrap}>
                      <AppText variant="body" weight="700" numberOfLines={1}>
                        {bag.name}
                      </AppText>
                      <AppText variant="caption" color="secondary">
                        {bag.apps.length}/{MAX_BAG_APPS} apps
                      </AppText>
                    </View>
                    <IconButton
                      icon="create-outline"
                      accessibilityLabel={`Edit ${bag.name}`}
                      size={32}
                      iconSize={16}
                      color={colors.textSecondary}
                      backgroundColor={colors.surfaceSecondary}
                      onPress={() => router.push(`/focus-shield/bag/${bag.id}` as Href)}
                    />
                  </View>
                  <View style={styles.bagIcons}>
                    {bag.apps.length === 0 ? (
                      <AppText variant="caption" color="muted">
                        Empty bag
                      </AppText>
                    ) : (
                      bag.apps.map((app) => <AppIcon key={app.packageName} app={app} size={28} />)
                    )}
                  </View>
                  {selected ? (
                    <View style={styles.selectedMark}>
                      <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
                      <AppText variant="caption" weight="700" color="primary">
                        Selected
                      </AppText>
                    </View>
                  ) : (
                    <AppText variant="caption" color="muted">
                      Tap to select
                    </AppText>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        {selectedBag ? (
          <Card padding={theme.layout.compact ? 12 : 14}>
            <View style={styles.selectedRow}>
              <View style={styles.flex}>
                <AppText variant="small" weight="600">
                  {selectedBag.name}
                </AppText>
                <AppText variant="caption" color="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
                  {selectedBag.apps.length === 0
                    ? 'No apps yet. Edit this bag to add up to 5 apps.'
                    : selectedBag.apps.map((app) => app.appName).join(', ')}
                </AppText>
              </View>
              <Button
                label={selectedBag.apps.length === 0 ? 'Add apps' : 'Edit apps'}
                size="sm"
                variant="soft"
                icon="add-circle-outline"
                onPress={() => router.push(`/focus-shield/bag/${selectedBag.id}` as Href)}
              />
            </View>
          </Card>
        ) : null}
      </View>

      {/* Duration */}
      <View style={{ gap: 10 }}>
        <SectionTitle title="Session length" subtitle="Choose how long to stay focused." />
        <Card>
          <View style={styles.chipWrap}>
            {SHIELD_PRESETS.map((preset) => (
              <Chip
                key={preset.key}
                label={preset.label}
                selected={durationKey === preset.key}
                onPress={() => setDurationKey(preset.key)}
                accessibilityLabel={`Duration ${preset.label}`}
              />
            ))}
            <Chip
              label="Custom"
              selected={durationKey === 'custom'}
              onPress={() => setDurationKey('custom')}
              accessibilityLabel="Custom duration"
            />
          </View>
          {durationKey === 'custom' ? (
            <View style={{ marginTop: 14, gap: 8 }}>
              <DurationPicker
                value={customSeconds}
                onChange={setCustomSeconds}
                min={SHIELD_MIN_CUSTOM_MINUTES * 60}
                max={SHIELD_MAX_CUSTOM_MINUTES * 60}
              />
              <AppText variant="caption" color="muted">
                Choose {SHIELD_MIN_CUSTOM_MINUTES} minutes to 10 hours in hours, minutes and seconds.
              </AppText>
            </View>
          ) : null}
          <View style={[styles.endRow, { borderTopColor: colors.divider, marginTop: 14, paddingTop: 12 }]}>
            <HmsClock
              totalSeconds={durationSeconds}
              numberSize={26}
              color={colors.primary}
              accentColor={colors.muted}
            />
            <View style={[styles.flex, styles.endMeta]}>
              <AppText variant="overline" color="muted">
                Ends around
              </AppText>
              <AppText variant="body" weight="700">
                {endTimePreview}
              </AppText>
            </View>
          </View>
        </Card>
      </View>

      {/* Start */}
      <Card>
        {lockedReason ? (
          <View style={styles.lockNotice}>
            <Ionicons name="lock-closed-outline" size={15} color={colors.warning} />
            <AppText variant="caption" color="secondary" style={styles.flex}>
              {lockedReason}
            </AppText>
          </View>
        ) : (
          <View style={styles.lockNotice}>
            <Ionicons name="shield-checkmark-outline" size={15} color={colors.success} />
            <AppText variant="caption" color="secondary" style={styles.flex}>
              Ready to block {selectedBag?.apps.length ?? 0} app{selectedBag?.apps.length === 1 ? '' : 's'}.
            </AppText>
          </View>
        )}
        <SlideToStart
          label={busy ? 'Starting…' : `Slide to start · ${formatDuration(minutes * 60, { compact: true })}`}
          onComplete={handleStart}
          disabled={lockedReason !== null}
          busy={busy}
        />
        <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
          {permissionsGranted && bagReady
            ? 'You can leave KAIROS while protection stays active.'
            : 'Finish the setup above to start.'}
        </AppText>
      </Card>

      {/* Recent sessions */}
      {recent.length > 0 ? (
        <View style={{ gap: 10 }}>
          <SectionTitle title="Recent completed sessions" />
          <Card padding={theme.layout.compact ? 10 : 14}>
            {recent.map((session, index) => (
              <View key={session.id}>
                <View style={[styles.recentRow, { paddingVertical: theme.layout.compact ? 8 : 10 }]}>
                  <View style={[styles.recentIcon, { backgroundColor: colors.successSoft, borderRadius: theme.radii.md }]}>
                    <Ionicons name="shield-checkmark-outline" size={17} color={colors.success} />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="small" weight="600" numberOfLines={1}>
                      {session.bagName}
                    </AppText>
                    <AppText variant="caption" color="secondary">
                      {formatTimestamp(session.endedAt ?? session.startedAt, true)}
                      {session.breaksUsed > 0 ? ` · ${session.breaksUsed} break${session.breaksUsed === 1 ? '' : 's'}` : ''}
                    </AppText>
                  </View>
                  <AppText variant="small" weight="700" color="secondary">
                    {formatDuration(session.actualSeconds, { compact: true })}
                  </AppText>
                </View>
                {index < recent.length - 1 ? (
                  <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                ) : null}
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </StackScreen>
  );
}

function PermissionRow({
  granted,
  icon,
  title,
  description,
  onOpen,
}: {
  granted: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  onOpen: () => void;
}) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <View style={styles.permissionRow}>
      <View
        style={[
          styles.permissionIcon,
          { backgroundColor: granted ? colors.successSoft : colors.warningSoft, borderRadius: theme.radii.md },
        ]}>
        <Ionicons name={icon} size={19} color={granted ? colors.success : colors.warning} />
      </View>
      <View style={styles.flex}>
        <View style={styles.permissionTitleRow}>
          <AppText variant="body" weight="600" style={styles.flex}>
            {title}
          </AppText>
          <View
            style={[
              styles.statusPill,
              { backgroundColor: granted ? colors.successSoft : colors.warningSoft, borderRadius: theme.radii.full },
            ]}>
            <Ionicons name={granted ? 'checkmark-circle' : 'alert-circle'} size={12} color={granted ? colors.success : colors.warning} />
            <AppText variant="caption" weight="700" color={granted ? 'success' : 'warning'}>
              {granted ? 'Granted' : 'Needed'}
            </AppText>
          </View>
        </View>
        <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
          {description}
        </AppText>
        {!granted ? (
          <Button
            label="Open Android settings"
            icon="open-outline"
            size="sm"
            variant="soft"
            onPress={onOpen}
            style={{ marginTop: 8, alignSelf: 'flex-start' }}
          />
        ) : null}
      </View>
    </View>
  );
}

function FeatureLine({
  icon,
  title,
  body,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
}) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <View style={styles.featureRow}>
      <View style={[styles.featureIcon, { backgroundColor: colors.primarySoft, borderRadius: theme.radii.md }]}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <View style={styles.flex}>
        <AppText variant="small" weight="700">
          {title}
        </AppText>
        <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
          {body}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', gap: 10, paddingVertical: 6 },
  bigIcon: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  permissionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingVertical: 6 },
  permissionIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  permissionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3 },
  bagRow: { gap: 10, paddingVertical: 2, paddingRight: 4 },
  bagCard: { width: 190, padding: 13, gap: 10 },
  bagHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bagTitleWrap: { flex: 1 },
  bagIcons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, minHeight: 28, alignItems: 'center' },
  selectedMark: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  selectedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  endRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  endMeta: { alignItems: 'flex-end' },
  lockNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 12 },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  featureIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recentIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
});

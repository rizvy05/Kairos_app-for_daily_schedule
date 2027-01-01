import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTheme, readableOn } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { useFocusShield } from '@/providers/FocusShieldProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { getBag, saveBag } from '@/repositories/shieldRepository';
import { getInstalledApps } from '@/services/focusShieldNative';
import { MAX_BAG_APPS, type InstalledApp } from '@/types/shield';
import type { ShieldBag } from '@/types/models';
import { errorMessage } from '@/utils/id';

interface SelectedApp {
  packageName: string;
  appName: string;
  iconUri: string | null;
}

interface EditorData {
  bag: ShieldBag | null;
  apps: InstalledApp[];
  appsError: string | null;
}

const SELF_PACKAGE = 'com.rizvy.kairos';

function toDataUri(base64: string | null): string | null {
  if (!base64) return null;
  if (base64.startsWith('data:')) return base64;
  return `data:image/png;base64,${base64}`;
}

export function BagEditorScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast } = useFeedback();
  const { supported } = useFocusShield();
  const params = useLocalSearchParams<{ id?: string }>();
  const bagId = params.id ? Number(params.id) : NaN;
  const validId = Number.isFinite(bagId) && bagId > 0;

  const { data, loading, error, refresh } = useQuery<EditorData>(async () => {
    if (!validId) return { bag: null, apps: [], appsError: null };
    const bag = await getBag(bagId);
    if (!supported) return { bag, apps: [], appsError: null };
    try {
      const apps = await getInstalledApps();
      return {
        bag,
        apps: apps.filter((app) => app.packageName !== SELF_PACKAGE),
        appsError: null,
      };
    } catch (e) {
      return {
        bag,
        apps: [],
        appsError: errorMessage(e, 'Could not read the apps installed on this device.'),
      };
    }
  }, [bagId, validId, supported]);

  const [initialized, setInitialized] = useState(false);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<SelectedApp[]>([]);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    if (data.bag) {
      setName(data.bag.name);
      setSelected(
        data.bag.apps.map((app) => ({
          packageName: app.packageName,
          appName: app.appName,
          iconUri: app.iconUri,
        })),
      );
    }
    setInitialized(true);
  }, [data, initialized]);

  const selectedSet = useMemo(() => new Set(selected.map((app) => app.packageName)), [selected]);

  const filteredApps = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const sorted = [...(data?.apps ?? [])].sort((a, b) => a.appName.localeCompare(b.appName));
    if (!needle) return sorted;
    return sorted.filter(
      (app) => app.appName.toLowerCase().includes(needle) || app.packageName.toLowerCase().includes(needle),
    );
  }, [data?.apps, search]);

  const toggleApp = (app: InstalledApp) => {
    setFormError(null);
    if (selectedSet.has(app.packageName)) {
      setSelected((prev) => prev.filter((item) => item.packageName !== app.packageName));
      return;
    }
    if (selected.length >= MAX_BAG_APPS) {
      toast(`A bag can hold up to ${MAX_BAG_APPS} apps. Remove one before adding another.`, 'error');
      return;
    }
    setSelected((prev) => [
      ...prev,
      { packageName: app.packageName, appName: app.appName, iconUri: toDataUri(app.iconBase64) },
    ]);
  };

  const removeApp = (packageName: string) => {
    setSelected((prev) => prev.filter((item) => item.packageName !== packageName));
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/focus-shield' as Href);
  };

  const handleSave = async () => {
    if (saving || !validId) return;
    setFormError(null);
    if (!name.trim()) {
      setFormError('Give this bag a name.');
      return;
    }
    setSaving(true);
    try {
      await saveBag(bagId, {
        name: name.trim(),
        apps: selected.map((app) => ({
          packageName: app.packageName,
          appName: app.appName,
          iconUri: app.iconUri,
        })),
      });
      toast(`${name.trim()} saved with ${selected.length} app${selected.length === 1 ? '' : 's'}.`, 'success');
      goBack();
    } catch (e) {
      setFormError(errorMessage(e, 'Could not save this bag.'));
      setSaving(false);
    }
  };

  const header = (
    <View style={[styles.header, { paddingHorizontal: theme.layout.pagePadding }]}>
      <Pressable
        onPress={goBack}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        hitSlop={8}
        style={({ pressed }) => [
          styles.backButton,
          { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
        ]}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>
      <View style={styles.flex}>
        <AppText variant="heading" numberOfLines={1}>
          Edit bag
        </AppText>
        <AppText variant="caption" color="secondary" numberOfLines={1}>
          {selected.length} of {MAX_BAG_APPS} apps selected
        </AppText>
      </View>
    </View>
  );

  if (!validId) {
    return (
      <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
        {header}
        <View style={{ paddingHorizontal: theme.layout.pagePadding }}>
          <Card>
            <EmptyState
              icon="albums-outline"
              title="Bag not found"
              message="This bag does not exist. Return to Focus Shield to choose another one."
              actionLabel="Back to Focus Shield"
              onAction={() => router.replace('/focus-shield' as Href)}
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  if (loading && !data) {
    return (
      <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
        {header}
        <View style={{ paddingHorizontal: theme.layout.pagePadding }}>
          <Card>
            <LoadingState label="Loading bag and installed apps…" />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
        {header}
        <View style={{ paddingHorizontal: theme.layout.pagePadding, gap: 12 }}>
          <ErrorBanner message={error} onRetry={() => void refresh()} />
          <Button label="Back" variant="secondary" onPress={goBack} fullWidth />
        </View>
      </SafeAreaView>
    );
  }

  if (!data?.bag) {
    return (
      <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
        {header}
        <View style={{ paddingHorizontal: theme.layout.pagePadding }}>
          <Card>
            <EmptyState
              icon="albums-outline"
              title="Bag not found"
              message="This bag does not exist. Return to Focus Shield to choose another one."
              actionLabel="Back to Focus Shield"
              onAction={() => router.replace('/focus-shield' as Href)}
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  if (!supported) {
    return (
      <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
        {header}
        <View style={{ paddingHorizontal: theme.layout.pagePadding }}>
          <Card>
            <EmptyState
              icon="phone-portrait-outline"
              title="Installed app picker needs Android"
              message="Choosing apps from your device is available in the KAIROS Android development build. Your bag names and previous selections are kept."
              actionLabel="Back"
              onAction={goBack}
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  const listHeader = (
    <View style={{ gap: theme.layout.gap, paddingBottom: 4 }}>
      {formError ? <ErrorBanner message={formError} /> : null}

      <Card>
        <TextField
          label="Bag name"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setFormError(null);
          }}
          placeholder="e.g. Social media"
          maxLength={30}
          required
          hint="A short name you will recognise when you start a session."
        />
      </Card>

      <View style={{ gap: 8 }}>
        <View style={styles.sectionRow}>
          <AppText variant="subheading">Apps in this bag</AppText>
          <AppText variant="caption" color="secondary">
            {selected.length}/{MAX_BAG_APPS}
          </AppText>
        </View>
        <Card padding={theme.layout.compact ? 12 : 14}>
          {selected.length === 0 ? (
            <AppText variant="small" color="muted">
              No apps yet. Pick up to {MAX_BAG_APPS} apps from the list below — these will be blocked during a session.
            </AppText>
          ) : (
            selected.map((app, index) => (
              <View key={app.packageName}>
                <View style={styles.selectedRow}>
                  {app.iconUri ? (
                    <Image source={{ uri: app.iconUri }} style={[styles.appIcon, { backgroundColor: colors.surfaceSecondary }]} />
                  ) : (
                    <View style={[styles.appIcon, styles.iconFallback, { backgroundColor: colors.surfaceSecondary }]}>
                      <AppText variant="label" color="secondary">
                        {(app.appName.trim().charAt(0) || '?').toUpperCase()}
                      </AppText>
                    </View>
                  )}
                  <View style={styles.flex}>
                    <AppText variant="small" weight="600" numberOfLines={1}>
                      {app.appName}
                    </AppText>
                    <AppText variant="caption" color="muted" numberOfLines={1}>
                      {app.packageName}
                    </AppText>
                  </View>
                  <Pressable
                    onPress={() => removeApp(app.packageName)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${app.appName}`}
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.removeButton,
                      { backgroundColor: colors.dangerSoft, opacity: pressed ? 0.7 : 1 },
                    ]}>
                    <Ionicons name="close" size={16} color={colors.danger} />
                  </Pressable>
                </View>
                {index < selected.length - 1 ? (
                  <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                ) : null}
              </View>
            ))
          )}
        </Card>
      </View>

      <View style={{ gap: 8 }}>
        <View style={styles.sectionRow}>
          <AppText variant="subheading">Installed apps</AppText>
          <AppText variant="caption" color="secondary">
            {data.apps.length} available
          </AppText>
        </View>
        {data.appsError ? <ErrorBanner message={data.appsError} onRetry={() => void refresh()} /> : null}
        <TextField
          value={search}
          onChangeText={setSearch}
          placeholder="Search installed apps"
          icon="search-outline"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Search installed apps"
        />
      </View>
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      {header}
      <FlatList
        data={filteredApps}
        keyExtractor={(item) => item.packageName}
        ListHeaderComponent={listHeader}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.layout.pagePadding,
          paddingTop: 6,
          paddingBottom: 24,
          gap: 8,
        }}
        initialNumToRender={18}
        maxToRenderPerBatch={24}
        windowSize={9}
        ListEmptyComponent={
          data.appsError ? undefined : (
            <Card padding={theme.layout.compact ? 12 : 14}>
              <EmptyState
                compact
                icon="apps-outline"
                title={search.trim() ? 'No matching apps' : 'No installed apps found'}
                message={
                  search.trim()
                    ? 'Try a different name or package.'
                    : 'KAIROS could not find any launchable apps on this device yet.'
                }
              />
            </Card>
          )
        }
        renderItem={({ item }) => {
          const isSelected = selectedSet.has(item.packageName);
          const atLimit = !isSelected && selected.length >= MAX_BAG_APPS;
          const uri = toDataUri(item.iconBase64);
          return (
            <Pressable
              onPress={() => toggleApp(item)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected, disabled: atLimit }}
              accessibilityLabel={`${item.appName}${isSelected ? ', selected' : ''}`}
              style={({ pressed }) => [
                styles.appRow,
                {
                  backgroundColor: isSelected ? colors.primarySoft : colors.card,
                  borderColor: isSelected ? colors.primaryBorder : colors.border,
                  borderRadius: theme.radii.md,
                  opacity: pressed ? 0.8 : atLimit ? 0.55 : 1,
                },
              ]}>
              {uri ? (
                <Image source={{ uri }} style={[styles.appIconLg, { backgroundColor: colors.surfaceSecondary }]} />
              ) : (
                <View style={[styles.appIconLg, styles.iconFallback, { backgroundColor: colors.surfaceSecondary }]}>
                  <AppText variant="label" color="secondary">
                    {(item.appName.trim().charAt(0) || '?').toUpperCase()}
                  </AppText>
                </View>
              )}
              <View style={styles.flex}>
                <AppText variant="body" weight="600" numberOfLines={1}>
                  {item.appName}
                </AppText>
                <AppText variant="caption" color="muted" numberOfLines={1}>
                  {item.packageName}
                </AppText>
              </View>
              <View
                style={[
                  styles.check,
                  {
                    backgroundColor: isSelected ? colors.primary : 'transparent',
                    borderColor: isSelected ? colors.primary : colors.border,
                  },
                ]}>
                {isSelected ? <Ionicons name="checkmark" size={15} color={readableOn(colors.primary)} /> : null}
              </View>
            </Pressable>
          );
        }}
      />
      <View
        style={{
          paddingHorizontal: theme.layout.pagePadding,
          paddingTop: 10,
          paddingBottom: 14,
          backgroundColor: colors.background,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.divider,
        }}>
        <Button
          label={`Save ${name.trim() || 'bag'}`}
          icon="checkmark-outline"
          size="lg"
          fullWidth
          loading={saving}
          disabled={saving}
          onPress={() => void handleSave()}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 10,
    paddingBottom: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  appIcon: { width: 34, height: 34, borderRadius: 9 },
  appIconLg: { width: 40, height: 40, borderRadius: 11 },
  iconFallback: { alignItems: 'center', justifyContent: 'center' },
  removeButton: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});

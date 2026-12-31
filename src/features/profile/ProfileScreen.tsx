import React, { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useSettings } from '@/providers/SettingsProvider';
import { useFeedback } from '@/providers/FeedbackProvider';
import { DEFAULT_PROFILE } from '@/types/settings';
import { StackScreen } from '@/components/Screen';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { ListRow } from '@/components/ListRow';
import { SectionTitle } from '@/components/SectionTitle';
import { Stepper } from '@/components/Stepper';
import { TextField } from '@/components/TextField';
import { ErrorBanner } from '@/components/EmptyState';
import { errorMessage } from '@/utils/id';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function deleteAvatarFile(uri: string | null): void {
  if (!uri) return;
  try {
    if (!uri.startsWith(Paths.document.uri)) return;
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // A leftover cached avatar is harmless; ignore cleanup failures.
  }
}

export function ProfileScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { profile, ready, updateProfile } = useSettings();
  const { toast } = useFeedback();

  const [initialized, setInitialized] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [focusGoal, setFocusGoal] = useState<number>(DEFAULT_PROFILE.dailyFocusGoalMin);
  const [taskGoal, setTaskGoal] = useState<number>(DEFAULT_PROFILE.dailyTaskGoal);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || initialized) return;
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setFocusGoal(profile.dailyFocusGoalMin);
    setTaskGoal(profile.dailyTaskGoal);
    setInitialized(true);
  }, [ready, initialized, profile]);

  const dirty =
    displayName.trim() !== profile.displayName ||
    bio.trim() !== profile.bio ||
    focusGoal !== profile.dailyFocusGoalMin ||
    taskGoal !== profile.dailyTaskGoal;

  const initials = useMemo(() => initialsOf(displayName || profile.displayName), [displayName, profile.displayName]);

  const handleSave = () => {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      updateProfile({
        displayName: displayName.trim(),
        bio: bio.trim(),
        dailyFocusGoalMin: focusGoal,
        dailyTaskGoal: taskGoal,
      });
      toast('Profile saved.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Could not save your profile.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePickImage = async () => {
    if (picking) return;
    setPhotoError(null);
    setPicking(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setPhotoError('Photo library access is not allowed. Enable it in system settings to choose a profile picture.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) return;
      const asset = result.assets[0];
      const rawExt = asset.fileName && asset.fileName.includes('.')
        ? asset.fileName.split('.').pop() ?? 'jpg'
        : asset.mimeType?.split('/').pop() ?? 'jpg';
      const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const destination = new File(Paths.document, `kairos-avatar-${Date.now()}.${ext}`);
      const source = new File(asset.uri);
      await source.copy(destination, { overwrite: true });
      const previous = profile.avatarUri;
      updateProfile({ avatarUri: destination.uri });
      if (previous !== destination.uri) deleteAvatarFile(previous);
      toast('Profile photo updated.', 'success');
    } catch (e) {
      setPhotoError(errorMessage(e, 'Could not update your profile photo.'));
    } finally {
      setPicking(false);
    }
  };

  const handleRemoveImage = () => {
    const previous = profile.avatarUri;
    if (!previous) return;
    updateProfile({ avatarUri: null });
    deleteAvatarFile(previous);
    toast('Profile photo removed.', 'success');
  };

  return (
    <StackScreen
      title="Profile"
      subtitle="Your space on this device"
      footer={
        <Button
          label={dirty ? 'Save changes' : 'Saved'}
          icon={dirty ? 'checkmark-outline' : 'checkmark-circle-outline'}
          size="lg"
          fullWidth
          disabled={!dirty}
          loading={saving}
          onPress={handleSave}
        />
      }>
      {photoError ? <ErrorBanner message={photoError} /> : null}

      <Card>
        <View style={styles.avatarSection}>
          <View style={[styles.avatar, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
            {profile.avatarUri ? (
              <Image source={{ uri: profile.avatarUri }} style={styles.avatarImage} resizeMode="cover" />
            ) : initials ? (
              <AppText variant="display" color="primary">
                {initials}
              </AppText>
            ) : (
              <Ionicons name="person-outline" size={38} color={colors.primary} />
            )}
          </View>
          <View style={{ alignItems: 'center', gap: 3 }}>
            <AppText variant="subheading" numberOfLines={1}>
              {profile.displayName || 'Your profile'}
            </AppText>
            <AppText variant="caption" color="secondary" align="center" numberOfLines={2}>
              {profile.bio || 'No account needed — everything stays on this device.'}
            </AppText>
          </View>
          <View style={styles.photoButtons}>
            <Button
              label={profile.avatarUri ? 'Change photo' : 'Choose photo'}
              icon="image-outline"
              variant="secondary"
              size="sm"
              loading={picking}
              disabled={picking}
              onPress={() => void handlePickImage()}
            />
            {profile.avatarUri ? (
              <Button label="Remove" icon="trash-outline" variant="ghost" size="sm" onPress={handleRemoveImage} />
            ) : null}
          </View>
        </View>
      </Card>

      <Card>
        <View style={{ gap: 14 }}>
          <TextField
            label="Display name"
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="How should KAIROS greet you?"
            maxLength={40}
            hint="Optional. Used for greetings on your Home tab and your avatar initials."
            autoCapitalize="words"
          />
          <TextField
            label="Bio"
            value={bio}
            onChangeText={setBio}
            placeholder="A line about what you are working toward"
            maxLength={140}
            multiline
            numberOfLines={2}
            hint="Optional. Stored only on this device."
          />
        </View>
      </Card>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Daily goals" subtitle="Used to score your productivity and 30-day report" />
        <Card>
          <View style={{ gap: 14 }}>
            <Stepper
              label="Focus goal per day"
              value={focusGoal}
              onChange={setFocusGoal}
              min={15}
              max={600}
              step={15}
              suffix="min"
              editable
            />
            <Stepper
              label="Tasks to complete per day"
              value={taskGoal}
              onChange={setTaskGoal}
              min={1}
              max={20}
              step={1}
              suffix="tasks"
              editable
            />
          </View>
          <AppText variant="caption" color="muted" style={{ marginTop: 12 }}>
            Your daily score awards up to 40 points for focus time toward {focusGoal} minutes, 35 points for completing{' '}
            {taskGoal} task{taskGoal === 1 ? '' : 's'}, and 25 points for finishing your scheduled habits. Tap Save changes to
            apply.
          </AppText>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Preferences" subtitle="Appearance, notifications, privacy and your data" />
        <Card padding={theme.layout.compact ? 10 : 14}>
          <ListRow
            icon="color-palette-outline"
            title="Appearance Studio"
            subtitle="Theme, layout, typography, motion and widgets"
            onPress={() => router.push('/appearance' as Href)}
          />
          <ListRow
            icon="notifications-outline"
            title="Notifications"
            subtitle="Reminders, focus completion and permissions"
            onPress={() => router.push('/settings/notifications' as Href)}
          />
          <ListRow
            icon="lock-closed-outline"
            title="Privacy"
            subtitle="What appears on your lock screen"
            onPress={() => router.push('/settings/privacy' as Href)}
          />
          <ListRow
            icon="cloud-download-outline"
            title="Backup & data"
            subtitle="Export, restore, reset"
            onPress={() => router.push('/settings/data' as Href)}
          />
          <ListRow
            icon="information-circle-outline"
            title="About KAIROS"
            subtitle="Version and how your data is handled"
            onPress={() => router.push('/settings/about' as Href)}
          />
        </Card>
      </View>

      <Card padding={theme.layout.compact ? 12 : 14}>
        <View style={styles.accountRow}>
          <Ionicons name="phone-portrait-outline" size={18} color={colors.muted} />
          <AppText variant="caption" color="secondary" style={{ flex: 1 }}>
            KAIROS works fully offline and without an account. There is no sign-in, no cloud sync and no tracking. Backups
            are files you create and choose where to share.
          </AppText>
        </View>
      </Card>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  avatarSection: { alignItems: 'center', gap: 12, paddingVertical: 6 },
  avatar: { width: 96, height: 96, borderRadius: 48, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  photoButtons: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  accountRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
});

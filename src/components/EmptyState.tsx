import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { asIconName, type IconName } from '@/constants/options';
import { AppText } from './AppText';
import { Button, type ButtonVariant } from './Button';

interface EmptyStateProps {
  icon: IconName | string;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionVariant?: ButtonVariant;
  compact?: boolean;
}

/** Friendly empty state used wherever a list has no real records yet. */
export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  actionVariant = 'primary',
  compact = false,
}: EmptyStateProps) {
  const { theme } = useTheme();
  return (
    <View style={[styles.wrap, { paddingVertical: compact ? 20 : 32 }]}>
      <View
        style={{
          width: compact ? 48 : 64,
          height: compact ? 48 : 64,
          borderRadius: compact ? 24 : 32,
          backgroundColor: theme.colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 14,
        }}>
        <Ionicons name={asIconName(icon)} size={compact ? 22 : 28} color={theme.colors.primary} />
      </View>
      <AppText variant="subheading" align="center">
        {title}
      </AppText>
      {message ? (
        <AppText variant="small" color="secondary" align="center" style={{ marginTop: 6, maxWidth: 320 }}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant={actionVariant}
          size="sm"
          style={{ marginTop: 16 }}
        />
      ) : null}
    </View>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: theme.colors.dangerSoft, borderRadius: theme.radii.md, padding: 12 },
      ]}>
      <Ionicons name="alert-circle-outline" size={18} color={theme.colors.danger} />
      <AppText variant="small" color="danger" style={{ flex: 1 }}>
        {message}
      </AppText>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={8}>
          <AppText variant="label" color="danger">
            Retry
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.colors.primary} />
      <AppText variant="small" color="secondary">
        {label}
      </AppText>
    </View>
  );
}

/** Full-tab loading placeholder. */
export function ScreenLoading({ label }: { label?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <LoadingState label={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  loading: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 28 },
});

import React, { type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme';
import { AppText, type TextColorToken } from './AppText';

interface ScrollableProps {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  /** Extra bottom padding (tab screens sit above the floating tab bar). */
  bottomPadding?: number;
}

/** Scroll container for bottom-tab screens. Handles top safe area and tab bar clearance. */
export function TabScreen({
  children,
  refreshing = false,
  onRefresh,
  contentStyle,
  bottomPadding = 116,
}: ScrollableProps) {
  const { theme } = useTheme();
  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          {
            paddingHorizontal: theme.layout.pagePadding,
            paddingTop: theme.layout.compact ? 10 : 14,
            paddingBottom: bottomPadding,
            gap: theme.layout.sectionGap,
          },
          contentStyle,
        ]}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
              progressBackgroundColor={theme.colors.surface}
            />
          ) : undefined
        }>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

interface TabHeaderProps {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  leading?: ReactNode;
}

/** In-page header for tab screens (rendered inside the scroll view for a calm, unified surface). */
export function PageHeader({ title, subtitle, right, leading }: TabHeaderProps) {
  const { theme } = useTheme();
  return (
    <View style={styles.pageHeader}>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.flex}>
        <AppText variant="title" numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="small" color="secondary" style={{ marginTop: 2 }} numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{right}</View> : null}
    </View>
  );
}

interface StackScreenProps extends ScrollableProps {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  /** Hide the default back button (e.g., root-level routes). */
  hideBack?: boolean;
  footer?: ReactNode;
}

/** Standard pushed screen with a custom themed header and Android back handling via the router. */
export function StackScreen({
  title,
  subtitle,
  right,
  hideBack = false,
  children,
  refreshing = false,
  onRefresh,
  contentStyle,
  bottomPadding = 40,
  footer,
}: StackScreenProps) {
  const { theme } = useTheme();
  const router = useRouter();

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingHorizontal: theme.layout.pagePadding,
            paddingTop: theme.layout.compact ? 8 : 10,
            paddingBottom: theme.layout.compact ? 8 : 10,
          },
        ]}>
        {!hideBack ? (
          <Pressable
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            style={({ pressed }) => [
              styles.backButton,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: pressed ? 0.7 : 1 },
            ]}>
            <Ionicons name="chevron-back" size={22} color={theme.colors.text} />
          </Pressable>
        ) : null}
        <View style={styles.flex}>
          <AppText variant="heading" numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="caption" color="secondary" numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{right}</View> : null}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          {
            paddingHorizontal: theme.layout.pagePadding,
            paddingTop: 6,
            paddingBottom: bottomPadding,
            gap: theme.layout.gap,
          },
          contentStyle,
        ]}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
              progressBackgroundColor={theme.colors.surface}
            />
          ) : undefined
        }>
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={{
            paddingHorizontal: theme.layout.pagePadding,
            paddingTop: 10,
            paddingBottom: Math.max(12, Platform.OS === 'ios' ? 20 : 14),
            backgroundColor: theme.colors.background,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.colors.divider,
          }}>
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

/** Small coloured eyebrow label used above sections. */
export function Eyebrow({ children, color = 'primary' }: { children: ReactNode; color?: TextColorToken }) {
  return (
    <AppText variant="overline" color={color}>
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  leading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

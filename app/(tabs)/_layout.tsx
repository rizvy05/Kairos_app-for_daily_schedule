import React from 'react';
import { Platform } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import type { IconName } from '@/constants/options';

interface TabMeta {
  name: string;
  title: string;
  icon: IconName;
  activeIcon: IconName;
}

const TABS: TabMeta[] = [
  { name: 'index', title: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { name: 'calendar', title: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
  { name: 'tasks', title: 'Tasks', icon: 'checkbox-outline', activeIcon: 'checkbox' },
  { name: 'focus', title: 'Focus', icon: 'timer-outline', activeIcon: 'timer' },
  { name: 'habits', title: 'Habits', icon: 'leaf-outline', activeIcon: 'leaf' },
];

export default function TabLayout() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { colors, navigation } = theme;

  const bottomInset = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarShowLabel: navigation.labels,
        tabBarLabelStyle: {
          fontSize: 10.5,
          fontWeight: '600',
          marginTop: 1,
          fontFamily: theme.typography.fontFamily,
        },
        tabBarStyle: navigation.floating
          ? {
              position: 'absolute',
              left: 14,
              right: 14,
              bottom: Math.max(insets.bottom, 10),
              height: 64,
              paddingTop: 7,
              paddingBottom: 7,
              borderRadius: theme.radii.xl,
              borderTopWidth: 0,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              elevation: 10,
              shadowColor: colors.shadow,
              shadowOpacity: theme.isDark ? 0.4 : 0.12,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 6 },
            }
          : {
              height: 58 + bottomInset,
              paddingTop: 6,
              paddingBottom: bottomInset,
              backgroundColor: colors.card,
              borderTopWidth: 1,
              borderTopColor: colors.divider,
              elevation: 0,
              shadowOpacity: 0,
            },
        tabBarItemStyle: {
          paddingVertical: navigation.floating ? 2 : 0,
          paddingBottom: Platform.OS === 'android' && navigation.floating ? 2 : 0,
        },
        tabBarHideOnKeyboard: true,
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarAccessibilityLabel: tab.title,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons
                name={focused ? tab.activeIcon : tab.icon}
                size={22}
                color={typeof color === 'string' ? color : colors.muted}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

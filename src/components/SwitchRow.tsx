import React from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { asIconName, type IconName } from '@/constants/options';
import { AppText } from './AppText';

interface SwitchRowProps {
  title: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  icon?: IconName | string;
  disabled?: boolean;
}

export function SwitchRow({ title, description, value, onValueChange, icon, disabled = false }: SwitchRowProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <Pressable
      onPress={() => {
        if (!disabled) onValueChange(!value);
      }}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={title}
      style={({ pressed }) => [styles.row, { opacity: disabled ? 0.5 : pressed ? 0.75 : 1 }]}>
      {icon ? (
        <View style={[styles.iconWrap, { backgroundColor: colors.primarySoft, borderRadius: theme.radii.md }]}>
          <Ionicons name={asIconName(icon)} size={18} color={colors.primary} />
        </View>
      ) : null}
      <View style={styles.flex}>
        <AppText variant="body" weight="600">
          {title}
        </AppText>
        {description ? (
          <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={colors.card}
        ios_backgroundColor={colors.border}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, minHeight: 48 },
  iconWrap: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});

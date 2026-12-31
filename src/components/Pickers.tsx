import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, DATA_COLORS, readableOn } from '@/theme';
import { asIconName, HABIT_ICONS, PROJECT_ICONS, type IconName } from '@/constants/options';
import { hapticTap } from '@/services/feedback';
import { AppText } from './AppText';
import { Button } from './Button';

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (color: string) => void;
}

/** Pick from the curated data-label palette (user content colours live in theme tokens). */
export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="label" color="secondary">
        {label}
      </AppText>
      <View style={styles.swatchRow}>
        {DATA_COLORS.map((color) => {
          const selected = color.toUpperCase() === value.toUpperCase();
          return (
            <Pressable
              key={color}
              onPress={() => {
                hapticTap();
                onChange(color);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Colour ${color}`}
              accessibilityState={{ selected }}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: selected ? colors.text : 'transparent',
              }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
                {selected ? <Ionicons name="checkmark" size={16} color={readableOn(color)} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface IconFieldProps {
  label: string;
  value: string;
  onChange: (icon: IconName) => void;
  icons?: IconName[];
  color?: string;
}

/** Icon selector displayed in a modal grid. */
export function IconField({ label, value, onChange, icons, color }: IconFieldProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const [open, setOpen] = useState(false);
  const list = icons ?? PROJECT_ICONS;
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label" color="secondary">
        {label}
      </AppText>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        style={({ pressed }) => [
          styles.iconTrigger,
          {
            backgroundColor: colors.surfaceSecondary,
            borderColor: colors.border,
            borderRadius: theme.radii.md,
            opacity: pressed ? 0.7 : 1,
          },
        ]}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: theme.radii.sm,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name={asIconName(value)} size={19} color={color ?? colors.primary} />
        </View>
        <AppText variant="body" style={{ flex: 1 }}>
          {value.replace(/-outline$/, '').replace(/-/g, ' ')}
        </AppText>
        <Ionicons name="chevron-down" size={16} color={colors.muted} />
      </Pressable>

      <Modal visible={open} transparent animationType={theme.motion ? 'fade' : 'none'} onRequestClose={() => setOpen(false)}>
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderRadius: theme.radii.xl }]}>
            <AppText variant="subheading">{label}</AppText>
            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={styles.iconGrid}>
              {list.map((icon) => {
                const selected = icon === value;
                return (
                  <Pressable
                    key={icon}
                    onPress={() => {
                      hapticTap();
                      onChange(icon);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={icon}
                    accessibilityState={{ selected }}
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: theme.radii.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: selected ? colors.primary : colors.surfaceSecondary,
                    }}>
                    <Ionicons name={icon} size={22} color={selected ? colors.onPrimary : colors.text} />
                  </Pressable>
                );
              })}
            </ScrollView>
            <Button label="Close" variant="secondary" onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function HabitIconField({ label, value, onChange }: { label: string; value: string; onChange: (icon: IconName) => void }) {
  return <IconField label={label} value={value} onChange={onChange} icons={HABIT_ICONS} />;
}

const styles = StyleSheet.create({
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  iconTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 10,
    borderWidth: 1,
  },
  backdrop: { flex: 1, justifyContent: 'center', padding: 20 },
  modalCard: { padding: 18, gap: 14, maxWidth: 480, width: '100%', alignSelf: 'center' },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', paddingVertical: 4 },
});

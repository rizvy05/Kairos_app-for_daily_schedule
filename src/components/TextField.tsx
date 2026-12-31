import React, { useState } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { asIconName, type IconName } from '@/constants/options';
import { AppText } from './AppText';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  hint?: string;
  error?: string | null;
  icon?: IconName | string;
  containerStyle?: StyleProp<ViewStyle>;
  required?: boolean;
}

/** Themed single/multiline text input with label, optional icon, hint and error text. */
export function TextField({
  label,
  hint,
  error,
  icon,
  containerStyle,
  required,
  multiline,
  onFocus,
  onBlur,
  editable = true,
  ...rest
}: TextFieldProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.accent : colors.border;

  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      {label ? (
        <View style={styles.labelRow}>
          <AppText variant="label" color="secondary">
            {label}
            {required ? <AppText variant="label" color="danger"> *</AppText> : null}
          </AppText>
        </View>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.surfaceSecondary,
            borderColor,
            borderRadius: theme.radii.md,
            opacity: editable ? 1 : 0.6,
            alignItems: multiline ? 'flex-start' : 'center',
          },
        ]}>
        {icon ? (
          <Ionicons
            name={asIconName(icon)}
            size={18}
            color={colors.muted}
            style={{ marginTop: multiline ? 12 : 0 }}
          />
        ) : null}
        <TextInput
          {...rest}
          editable={editable}
          multiline={multiline}
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.input,
            {
              color: colors.text,
              fontSize: Math.round(15 * theme.typography.scale),
              fontFamily: theme.typography.fontFamily,
              minHeight: multiline ? 96 : 24,
              textAlignVertical: multiline ? 'top' : 'center',
              paddingTop: multiline ? 11 : 0,
            },
          ]}
        />
      </View>
      {error ? (
        <AppText variant="caption" color="danger">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color="muted">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: { flexDirection: 'row', alignItems: 'center' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    paddingHorizontal: 13,
    minHeight: 48,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
  },
});

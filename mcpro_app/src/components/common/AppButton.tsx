import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import {
  colors,
  layout,
  radius,
  spacing,
  typography,
} from '../../theme/tokens';
import { AppIcon } from './AppIcon';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'teal' | 'danger';
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

const textColors = {
  primary: colors.textInverse,
  secondary: colors.brandTeal,
  teal: colors.brandTeal,
  danger: colors.danger,
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  compact = false,
  style,
}: AppButtonProps) {
  const unavailable = disabled || loading;
  const textColor = textColors[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: unavailable, busy: loading }}
      onPress={onPress}
      disabled={unavailable}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        compact && styles.compact,
        pressed && styles.pressed,
        unavailable && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : icon ? (
        <AppIcon name={icon} size={19} color={textColor} />
      ) : null}
      <Text style={[styles.label, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  primary: {
    backgroundColor: colors.brandTeal,
    borderColor: colors.brandTeal,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
  },
  teal: {
    backgroundColor: colors.brandTealSoft,
    borderColor: colors.borderStrong,
  },
  danger: {
    backgroundColor: colors.dangerSoft,
    borderColor: '#E7C3BF',
  },
  compact: {
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  pressed: {
    opacity: 0.78,
  },
  disabled: {
    opacity: 0.56,
  },
  label: {
    ...typography.bodyMedium,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'center',
  },
});

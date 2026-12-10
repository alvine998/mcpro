import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, layout, radius } from '../../theme/tokens';
import { AppIcon } from './AppIcon';

interface IconButtonProps {
  icon: string;
  label: string;
  onPress: () => void;
  badgeCount?: number;
  variant?: 'default' | 'inverse';
}

export function IconButton({
  icon,
  label,
  onPress,
  badgeCount = 0,
  variant = 'default',
}: IconButtonProps) {
  const inverse = variant === 'inverse';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        inverse && styles.inverse,
        pressed && styles.pressed,
      ]}
    >
      <AppIcon
        name={icon}
        size={22}
        color={inverse ? colors.textInverse : colors.brandTeal}
      />
      {badgeCount > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {badgeCount > 99 ? '99+' : badgeCount}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
  },
  inverse: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  pressed: {
    opacity: 0.72,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 19,
    minHeight: 19,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    borderColor: colors.surface,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.textInverse,
  },
});

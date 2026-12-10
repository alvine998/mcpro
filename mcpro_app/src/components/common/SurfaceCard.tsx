import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, spacing } from '../../theme/tokens';

export type SurfaceAccent = 'gold' | 'teal' | 'success' | 'warning' | 'danger';

interface SurfaceCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'default' | 'elevated' | 'accent';
  accentEdge?: SurfaceAccent;
  noPadding?: boolean;
}

const accentColors: Record<SurfaceAccent, string> = {
  gold: colors.brandGoldBorder,
  teal: colors.brandTeal,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
};

export function SurfaceCard({
  children,
  style,
  variant = 'default',
  accentEdge,
  noPadding = false,
}: SurfaceCardProps) {
  return (
    <View
      style={[
        styles.card,
        variant === 'elevated' && styles.elevated,
        variant === 'accent' && styles.accent,
        accentEdge && [
          styles.accentEdge,
          { borderLeftColor: accentColors[accentEdge] },
        ],
        noPadding && styles.noPadding,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    overflow: 'hidden',
  },
  elevated: {
    borderBottomColor: colors.borderStrong,
  },
  accent: {
    backgroundColor: colors.brandGoldSoft,
    borderColor: colors.brandGoldBorder,
  },
  accentEdge: { borderLeftWidth: 3 },
  noPadding: {
    padding: 0,
  },
});

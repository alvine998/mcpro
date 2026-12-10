import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../theme/tokens';
import { moderateScale } from '../../utils/responsive';

export type BadgeTone =
  | 'gold'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

const TONE_STYLES: Record<
  BadgeTone,
  { bg: string; border: string; text: string }
> = {
  gold: {
    bg: colors.brandGoldSoft,
    border: colors.brandGoldBorder,
    text: colors.brandGold,
  },
  success: {
    bg: colors.successSoft,
    border: 'rgba(52, 211, 153, 0.4)',
    text: colors.success,
  },
  warning: {
    bg: colors.warningSoft,
    border: 'rgba(251, 191, 36, 0.45)',
    text: colors.warning,
  },
  danger: {
    bg: colors.dangerSoft,
    border: 'rgba(248, 113, 113, 0.45)',
    text: colors.danger,
  },
  info: {
    bg: colors.infoSoft,
    border: 'rgba(56, 189, 248, 0.45)',
    text: colors.info,
  },
  neutral: {
    bg: colors.surface,
    border: colors.border,
    text: colors.textSecondary,
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'neutral',
}) => {
  const palette = TONE_STYLES[tone];
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.text, { color: palette.text }]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexShrink: 1,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: moderateScale(11),
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});

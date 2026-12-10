import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../../theme/tokens';

interface ProgressBarProps {
  value: number;
  label?: string;
  tone?: 'standard' | 'delayed' | 'inverse';
}

export function ProgressBar({
  value,
  label = 'Progres pembangunan',
  tone = 'standard',
}: ProgressBarProps) {
  const percent = Math.max(0, Math.min(100, value));
  const fill = {
    standard: colors.brandTeal,
    delayed: colors.danger,
    inverse: colors.goldOnDark,
  }[tone];

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={[styles.track, tone === 'inverse' && styles.inverseTrack]}
    >
      <View
        style={[styles.fill, { backgroundColor: fill, width: `${percent}%` }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.brandTealSoft,
    overflow: 'hidden',
  },
  inverseTrack: {
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
  },
});

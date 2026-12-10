import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors, spacing, typography } from '../../theme/tokens';

export function FormError({ message }: { message: string }) {
  if (!message) return null;

  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={styles.error}
    >
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  error: { ...typography.body, color: colors.danger, marginBottom: spacing.sm },
});

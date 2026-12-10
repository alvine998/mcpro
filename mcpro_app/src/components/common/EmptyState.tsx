import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { AppButton } from './AppButton';
import { AppIcon } from './AppIcon';
import { SurfaceCard } from './SurfaceCard';

interface EmptyStateProps {
  icon: string;
  title: string;
  description: string;
  loading?: boolean;
  action?: { label: string; onPress: () => void };
}

export function EmptyState({
  icon,
  title,
  description,
  loading,
  action,
}: EmptyStateProps) {
  return (
    <SurfaceCard style={styles.card}>
      <View style={styles.icon}>
        {loading ? (
          <ActivityIndicator color={colors.brandTeal} />
        ) : (
          <AppIcon name={icon} size={24} color={colors.brandTeal} />
        )}
      </View>
      <Text style={styles.title} accessibilityLiveRegion="polite">
        {loading ? 'Memuat data…' : title}
      </Text>
      {!loading && <Text style={styles.description}>{description}</Text>}
      {!loading && action && (
        <AppButton
          label={action.label}
          onPress={action.onPress}
          variant="secondary"
          compact
        />
      )}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xl,
    marginBottom: spacing.md,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.brandTealSoft,
    marginBottom: spacing.xxs,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  description: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.xxs,
  },
});

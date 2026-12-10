import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme/tokens';
import { PropertyUnit } from '../../types/models';
import { formatShortDateId } from '../../utils/formatters';
import { AppIcon } from '../common/AppIcon';
import { ProgressBar } from '../common/ProgressBar';
import { SurfaceCard } from '../common/SurfaceCard';
import { UnitScheduleBadge } from '../common/UnitScheduleBadge';

interface FieldUnitCardProps {
  unit: PropertyUnit;
  onPress: (unitId: string) => void;
}

export function FieldUnitCard({ unit, onPress }: FieldUnitCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Membuka formulir pembaruan progres"
      onPress={() => onPress(unit.id)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <SurfaceCard>
        <View style={styles.header}>
          <Text style={styles.code}>{unit.code}</Text>
          <UnitScheduleBadge
            scheduleStatus={unit.scheduleStatus}
            delayDays={unit.delayDays}
          />
        </View>
        <Text style={styles.project}>{unit.projectName}</Text>
        <Text style={styles.meta}>
          {unit.clusterName} · {unit.blockName} · {unit.buyerName}
        </Text>
        <View style={styles.progressHeading}>
          <Text style={styles.stage}>
            {unit.currentStageName || 'Progres pembangunan'}
          </Text>
          <Text style={styles.percent}>{unit.overallProgress}%</Text>
        </View>
        <ProgressBar
          value={unit.overallProgress}
          tone={unit.scheduleStatus === 'delayed' ? 'delayed' : 'standard'}
        />
        <View style={styles.footer}>
          <Text style={styles.footerCopy}>
            Target {unit.plannedProgress}% ·{' '}
            {formatShortDateId(unit.lastUpdatedAt)}
          </Text>
          <View style={styles.link}>
            <Text style={styles.linkText}>Perbarui</Text>
            <AppIcon name="chevron-right" size={18} color={colors.brandTeal} />
          </View>
        </View>
      </SurfaceCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.sm },
  pressed: { opacity: 0.75 },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginBottom: spacing.xxs,
  },
  code: {
    ...typography.h2,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  project: { ...typography.bodyMedium, color: colors.textPrimary },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  progressHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  stage: { ...typography.caption, color: colors.textSecondary, flexShrink: 1 },
  percent: { ...typography.h3, color: colors.brandTeal },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  footerCopy: { ...typography.caption, color: colors.textMuted, flexShrink: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  linkText: {
    ...typography.caption,
    color: colors.brandTeal,
    fontWeight: '800',
  },
});

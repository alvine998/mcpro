import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { PropertyUnit } from '../../types/models';
import { formatShortDateId } from '../../utils/formatters';
import { AppIcon } from '../common/AppIcon';
import { PhotoSurface } from '../common/PhotoSurface';
import { ProgressBar } from '../common/ProgressBar';
import { UnitScheduleBadge } from '../common/UnitScheduleBadge';

interface UnitOverviewCardProps {
  unit: PropertyUnit;
  variant: 'buyer' | 'field';
}

export function UnitOverviewCard({ unit, variant }: UnitOverviewCardProps) {
  const isBuyer = variant === 'buyer';
  const showPhoto = isBuyer && Boolean(unit.heroImageUrl);

  return (
    <View style={styles.card}>
      {showPhoto && (
        <View style={styles.photo}>
          <PhotoSurface
            uri={unit.heroImageUrl}
            label={`Foto proyek ${unit.projectName}`}
            icon="home-city-outline"
            inverse
          />
        </View>
      )}

      <View style={styles.body}>
        <View style={styles.identity}>
          <View style={styles.projectCopy}>
            <Text style={styles.project}>{unit.projectName}</Text>
            <Text style={styles.metadata}>
              {[unit.clusterName, unit.blockName].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <UnitScheduleBadge
            scheduleStatus={unit.scheduleStatus}
            delayDays={unit.delayDays}
          />
        </View>

        <View style={styles.progressStats}>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>Progres aktual</Text>
            <Text style={styles.actualPercent}>{unit.overallProgress}%</Text>
          </View>
          <View style={styles.target}>
            <Text style={styles.metricLabel}>Target rencana</Text>
            <Text style={styles.targetPercent}>{unit.plannedProgress}%</Text>
          </View>
        </View>
        <ProgressBar value={unit.overallProgress} tone="inverse" />

        {unit.currentStageName ? (
          <View style={styles.detail}>
            <AppIcon
              name="layers-outline"
              size={18}
              color={colors.goldOnDark}
            />
            <Text style={styles.detailText}>{unit.currentStageName}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.footer}>
        <AppIcon
          name={isBuyer ? 'calendar-outline' : 'clock-outline'}
          size={18}
          color={colors.heroMuted}
        />
        <Text style={styles.footerText}>
          {isBuyer
            ? `Estimasi serah terima · ${formatShortDateId(
                unit.estimatedHandover,
              )}`
            : `Pembaruan terakhir · ${formatShortDateId(unit.lastUpdatedAt)}`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.hero,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  photo: {
    height: 126,
  },
  body: {
    padding: spacing.md,
  },
  identity: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  projectCopy: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: '52%',
  },
  project: {
    ...typography.h2,
    color: colors.textInverse,
  },
  metadata: {
    ...typography.caption,
    color: colors.heroMuted,
    marginTop: spacing.xxs,
  },
  progressStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  metric: {
    flexShrink: 1,
  },
  metricLabel: {
    ...typography.caption,
    color: colors.heroMuted,
  },
  actualPercent: {
    fontSize: 38,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.goldOnDark,
  },
  target: {
    alignItems: 'flex-end',
    flexShrink: 1,
  },
  targetPercent: {
    ...typography.h2,
    fontVariant: ['tabular-nums'],
    color: colors.textInverse,
  },
  detail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  detailText: {
    ...typography.bodyMedium,
    color: colors.textInverse,
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.16)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  footerText: {
    ...typography.caption,
    color: colors.heroMuted,
    flex: 1,
  },
});

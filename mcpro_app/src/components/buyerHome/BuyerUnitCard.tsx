import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { PropertyUnit } from '../../types/models';
import { formatShortDateId } from '../../utils/formatters';
import { AppIcon } from '../common/AppIcon';
import { PhotoSurface } from '../common/PhotoSurface';
import { ProgressBar } from '../common/ProgressBar';
import { SurfaceCard } from '../common/SurfaceCard';
import { UnitScheduleBadge } from '../common/UnitScheduleBadge';

interface BuyerUnitCardProps {
  unit: PropertyUnit;
  onPress: (unitId: string) => void;
}

export function BuyerUnitCard({ unit, onPress }: BuyerUnitCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Membuka linimasa dan informasi unit"
      onPress={() => onPress(unit.id)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <SurfaceCard noPadding>
        <View style={styles.hero}>
          <PhotoSurface uri={unit.heroImageUrl} icon="home-city-outline" />
          <View style={styles.codeBadge}>
            <Text style={styles.code}>{unit.code}</Text>
          </View>
        </View>
        <View style={styles.body}>
          <View style={styles.identity}>
            <View style={styles.copy}>
              <Text style={styles.title}>{unit.projectName}</Text>
              <Text style={styles.meta}>
                {unit.clusterName} · {unit.blockName}
              </Text>
            </View>
            <UnitScheduleBadge
              scheduleStatus={unit.scheduleStatus}
              delayDays={unit.delayDays}
            />
          </View>

          <View style={styles.progressHeading}>
            <Text style={styles.stage}>
              {unit.currentStageName || 'Progres pembangunan'}
            </Text>
            <Text style={styles.percent}>{unit.overallProgress}%</Text>
          </View>
          <ProgressBar value={unit.overallProgress} />

          <View style={styles.footer}>
            <AppIcon
              name="calendar-outline"
              size={17}
              color={colors.brandTeal}
            />
            <Text style={styles.footerCopy}>
              Estimasi serah terima {formatShortDateId(unit.estimatedHandover)}
            </Text>
            <AppIcon name="arrow-right" size={20} color={colors.brandTeal} />
          </View>
        </View>
      </SurfaceCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.md,
  },
  pressed: {
    opacity: 0.78,
  },
  hero: {
    height: 148,
  },
  codeBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    backgroundColor: colors.hero,
    borderRadius: radius.pill,
  },
  code: {
    ...typography.caption,
    color: colors.textInverse,
    fontWeight: '800',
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
  copy: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: '55%',
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  meta: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.xxs,
  },
  progressHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: spacing.xs,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  stage: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  percent: {
    ...typography.h3,
    color: colors.brandTeal,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  footerCopy: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
});

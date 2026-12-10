import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  colors,
  layout,
  radius,
  spacing,
  typography,
} from '../../theme/tokens';
import { MilestoneStage } from '../../types/models';
import { formatShortDateId } from '../../utils/formatters';
import { AppIcon } from '../common/AppIcon';
import { ProgressBar } from '../common/ProgressBar';
import { SectionHeading } from '../common/SectionHeading';
import { StatusBadge } from '../common/StatusBadge';
import { SurfaceCard } from '../common/SurfaceCard';

interface MilestoneTimelineListProps {
  milestones: MilestoneStage[];
}

const stageStatus = {
  completed: { label: 'Selesai', tone: 'success', icon: 'check' },
  in_progress: { label: 'Berjalan', tone: 'gold', icon: 'progress-wrench' },
  pending: { label: 'Belum dimulai', tone: 'neutral', icon: 'clock-outline' },
} as const;

export function MilestoneTimelineList({
  milestones,
}: MilestoneTimelineListProps) {
  const [expandedId, setExpandedId] = useState<string | null>();
  const completedCount = milestones.filter(
    stage => stage.status === 'completed',
  ).length;
  const defaultStage =
    milestones.find(stage => stage.status === 'in_progress') ??
    milestones.find(stage => stage.status === 'pending') ??
    milestones[milestones.length - 1];
  const openId = expandedId === undefined ? defaultStage?.id : expandedId;

  return (
    <View>
      <SectionHeading
        title="Tahapan konstruksi"
        detail={`${completedCount} dari ${milestones.length} selesai`}
      />
      {milestones.map((stage, index) => {
        const status = stageStatus[stage.status];
        const isActive = stage.status === 'in_progress';
        const expanded = openId === stage.id;
        const completedItems = stage.subItems.filter(
          item => item.completed,
        ).length;

        return (
          <View key={stage.id} style={styles.row}>
            <View style={styles.rail}>
              {index > 0 && <View style={styles.lineAbove} />}
              {index < milestones.length - 1 && (
                <View style={styles.lineBelow} />
              )}
              <View style={[styles.node, styles[stage.status]]}>
                <AppIcon
                  name={status.icon}
                  size={15}
                  color={
                    stage.status === 'pending'
                      ? colors.textMuted
                      : colors.textInverse
                  }
                />
              </View>
            </View>

            <SurfaceCard
              noPadding
              style={[styles.stageCard, isActive && styles.activeCard]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setExpandedId(expanded ? null : stage.id)}
                style={({ pressed }) => [
                  styles.stageHeader,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.titleRow}>
                  <Text style={styles.stageName}>
                    {stage.order}. {stage.name}
                  </Text>
                  <AppIcon
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={21}
                    color={colors.brandTeal}
                  />
                </View>
                <View style={styles.metaRow}>
                  <StatusBadge label={status.label} tone={status.tone} />
                  <Text style={styles.stagePercent}>
                    {stage.progressPercent}%
                  </Text>
                </View>
                {isActive && (
                  <ProgressBar
                    value={stage.progressPercent}
                    label={`Progres ${stage.name}`}
                  />
                )}
              </Pressable>

              {expanded && (
                <View style={styles.stageBody}>
                  <View style={styles.schedule}>
                    <AppIcon
                      name="calendar-outline"
                      size={18}
                      color={colors.brandTeal}
                    />
                    <View style={styles.scheduleCopy}>
                      <Text style={styles.bodyStrong}>
                        {formatShortDateId(stage.plannedStart)} –{' '}
                        {formatShortDateId(stage.plannedEnd)}
                      </Text>
                      <Text style={styles.caption}>
                        Jadwal · Bobot {stage.weightPercent}%
                      </Text>
                      {stage.actualEnd ? (
                        <Text style={styles.caption}>
                          Selesai pada {formatShortDateId(stage.actualEnd)}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {stage.notes ? (
                    <Text style={styles.bodyText}>{stage.notes}</Text>
                  ) : null}

                  {stage.subItems.length > 0 && (
                    <View style={styles.checklist}>
                      <Text style={styles.bodyStrong}>
                        Daftar pekerjaan · {completedItems}/
                        {stage.subItems.length}
                      </Text>
                      {stage.subItems.map(item => (
                        <View
                          key={item.id}
                          accessible
                          accessibilityLabel={`${item.title}, ${
                            item.completed ? 'selesai' : 'belum selesai'
                          }`}
                          style={styles.checklistItem}
                        >
                          <AppIcon
                            name={
                              item.completed ? 'check-circle' : 'circle-outline'
                            }
                            size={17}
                            color={
                              item.completed ? colors.success : colors.textMuted
                            }
                          />
                          <Text style={styles.checklistText}>{item.title}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {stage.pmComment ? (
                    <View style={styles.review}>
                      <AppIcon
                        name="comment-text-outline"
                        size={18}
                        color={colors.brandTeal}
                      />
                      <Text style={styles.reviewText}>{stage.pmComment}</Text>
                    </View>
                  ) : null}
                </View>
              )}
            </SurfaceCard>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  rail: {
    width: 26,
    alignItems: 'center',
  },
  lineAbove: {
    position: 'absolute',
    top: 0,
    height: 15,
    width: 2,
    backgroundColor: colors.borderStrong,
  },
  lineBelow: {
    position: 'absolute',
    top: 40,
    bottom: 0,
    width: 2,
    backgroundColor: colors.borderStrong,
  },
  node: {
    width: 26,
    height: 26,
    marginTop: 14,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completed: {
    backgroundColor: colors.success,
  },
  in_progress: {
    backgroundColor: colors.brandGold,
  },
  pending: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  stageCard: {
    flex: 1,
    marginBottom: spacing.xs,
    borderRadius: radius.md,
  },
  activeCard: {
    borderColor: colors.brandGoldBorder,
  },
  stageHeader: {
    minHeight: layout.touchTarget,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  stageName: {
    ...typography.h3,
    color: colors.textPrimary,
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
  },
  stagePercent: {
    ...typography.bodyMedium,
    color: colors.brandTeal,
    fontVariant: ['tabular-nums'],
  },
  stageBody: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  schedule: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  scheduleCopy: {
    flex: 1,
    gap: spacing.xxs,
  },
  bodyStrong: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  caption: {
    ...typography.caption,
    color: colors.textMuted,
  },
  bodyText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  checklist: {
    gap: spacing.xs,
  },
  checklistItem: {
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'flex-start',
  },
  checklistText: {
    ...typography.body,
    color: colors.textSecondary,
    flex: 1,
  },
  review: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.brandTealSoft,
  },
  reviewText: {
    ...typography.body,
    color: colors.brandTeal,
    flex: 1,
  },
});

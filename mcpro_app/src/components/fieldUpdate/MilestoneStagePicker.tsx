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
import { AppIcon } from '../common/AppIcon';
import { FormSheet } from '../common/FormSheet';
import { SurfaceCard } from '../common/SurfaceCard';

interface MilestoneStagePickerProps {
  milestones: MilestoneStage[];
  selectedStage: MilestoneStage;
  onSelect: (stageId: string) => void;
}

export function MilestoneStagePicker({
  milestones,
  selectedStage,
  onSelect,
}: MilestoneStagePickerProps) {
  const [visible, setVisible] = useState(false);

  return (
    <>
      <SurfaceCard noPadding>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Membuka daftar tahap konstruksi"
          accessibilityState={{ expanded: visible }}
          onPress={() => setVisible(true)}
          style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
        >
          <View style={styles.iconBox}>
            <AppIcon name="layers-outline" color={colors.brandTeal} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.label}>Tahap yang akan diperbarui</Text>
            <Text style={styles.name}>
              {selectedStage.order}. {selectedStage.name}
            </Text>
          </View>
          <AppIcon name="chevron-down" size={22} color={colors.brandTeal} />
        </Pressable>
      </SurfaceCard>

      <FormSheet
        title="Pilih tahap konstruksi"
        visible={visible}
        onClose={() => setVisible(false)}
      >
        <View style={styles.options} accessibilityRole="radiogroup">
          {milestones.map(stage => {
            const selected = stage.id === selectedStage.id;
            return (
              <Pressable
                key={stage.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  onSelect(stage.id);
                  setVisible(false);
                }}
                style={({ pressed }) => [
                  styles.option,
                  selected && styles.selected,
                  pressed && styles.pressed,
                ]}
              >
                <AppIcon
                  name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                  color={selected ? colors.brandTeal : colors.textMuted}
                />
                <Text style={[styles.name, styles.copy]}>
                  {stage.order}. {stage.name}
                </Text>
                <Text style={styles.percent}>{stage.progressPercent}%</Text>
              </Pressable>
            );
          })}
        </View>
      </FormSheet>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
  },
  iconBox: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    backgroundColor: colors.brandTealSoft,
  },
  copy: {
    flex: 1,
  },
  label: {
    ...typography.caption,
    color: colors.textMuted,
  },
  name: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  options: {
    gap: spacing.xs,
  },
  option: {
    minHeight: layout.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
  },
  selected: {
    backgroundColor: colors.brandTealSoft,
    borderColor: colors.brandTeal,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  percent: {
    ...typography.bodyMedium,
    color: colors.brandTeal,
    fontVariant: ['tabular-nums'],
  },
});

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { AppButton } from '../common/AppButton';
import { AppIcon } from '../common/AppIcon';

interface FieldStatusBannerProps {
  supervisorName: string;
  isOfflineMode: boolean;
  pendingSyncCount: number;
  assignedCount: number;
  onOpenSync: () => void;
  onOpenBulkModal: () => void;
}

export function FieldStatusBanner({
  supervisorName,
  isOfflineMode,
  pendingSyncCount,
  assignedCount,
  onOpenSync,
  onOpenBulkModal,
}: FieldStatusBannerProps) {
  return (
    <View style={styles.banner}>
      <View style={styles.hero}>
        <View style={styles.intro}>
          <Text style={styles.role}>TIM LAPANGAN</Text>
          <Text style={styles.name}>{supervisorName}</Text>
          <Text style={styles.meta}>{assignedCount} unit ditugaskan</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${
            isOfflineMode ? 'Mode offline' : 'Mode online'
          }, ${pendingSyncCount} menunggu sinkronisasi`}
          onPress={onOpenSync}
          style={({ pressed }) => [styles.status, pressed && styles.pressed]}
        >
          <View style={styles.statusRow}>
            <AppIcon
              name={isOfflineMode ? 'wifi-off' : 'wifi'}
              size={15}
              color={colors.goldOnDark}
            />
            <Text style={styles.mode}>
              {isOfflineMode ? 'Offline' : 'Online'}
            </Text>
          </View>
          <Text style={styles.meta}>{pendingSyncCount} menunggu</Text>
        </Pressable>
      </View>
      {assignedCount > 0 && (
        <AppButton
          label="Perbarui satu blok"
          icon="layers-triple-outline"
          variant="secondary"
          onPress={onOpenBulkModal}
          compact
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { gap: spacing.sm, marginBottom: spacing.lg },
  hero: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderRadius: radius.lg,
    padding: spacing.lg,
    backgroundColor: colors.hero,
  },
  intro: { flexGrow: 1, flexShrink: 1, minWidth: '50%', gap: spacing.xxs },
  role: {
    ...typography.micro,
    color: colors.goldOnDark,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  name: { ...typography.h2, color: colors.textInverse },
  meta: { ...typography.caption, color: colors.heroMuted },
  status: {
    minHeight: 48,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    gap: 2,
    flexShrink: 1,
  },
  pressed: { opacity: 0.7 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  mode: { ...typography.caption, color: colors.textInverse, fontWeight: '800' },
});

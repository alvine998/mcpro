import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { OfflineSyncItem } from '../../types/models';
import { formatDateId } from '../../utils/formatters';
import { moderateScale, scale } from '../../utils/responsive';
import { AppButton } from '../common/AppButton';
import { AppIcon } from '../common/AppIcon';
import { SurfaceCard } from '../common/SurfaceCard';
import { StatusBadge } from '../common/StatusBadge';

interface OfflineQueueCardProps {
  item: OfflineSyncItem;
  onDiscard?: () => void;
}

const ACTION_ICON: Record<OfflineSyncItem['actionType'], string> = {
  progress_update: 'chart-line',
  geotag_photo: 'camera-marker-outline',
  daily_report: 'clipboard-text-clock-outline',
  defect_log: 'alert-decagram-outline',
  defect_status: 'clipboard-check-outline',
  bulk_progress: 'chart-line',
};

export const OfflineQueueCard: React.FC<OfflineQueueCardProps> = ({
  item,
  onDiscard,
}) => {
  const statuses = {
    queued: { label: 'Menunggu', tone: 'warning' },
    syncing: { label: 'Sedang dikirim', tone: 'info' },
    synced: { label: 'Tersinkron', tone: 'success' },
    failed: { label: 'Gagal', tone: 'danger' },
  } as const;

  return (
    <SurfaceCard
      variant="elevated"
      accentEdge={item.status === 'synced' ? 'success' : 'warning'}
      style={styles.card}
    >
      <View style={styles.row}>
        <View style={styles.iconBox}>
          <AppIcon
            name={ACTION_ICON[item.actionType]}
            size={20}
            color={item.status === 'synced' ? colors.success : colors.warning}
          />
        </View>
        <View style={styles.col}>
          <View style={styles.topRow}>
            <StatusBadge label={item.unitCode} tone="gold" />
            <StatusBadge {...statuses[item.status]} />
          </View>
          <Text style={styles.summary}>{item.summary}</Text>
          <Text style={styles.meta}>{formatDateId(item.createdAt)}</Text>
          {item.error && <Text style={styles.meta}>{item.error}</Text>}
          {onDiscard && (
            <AppButton
              label="Hapus dari antrean"
              compact
              variant="secondary"
              onPress={() =>
                Alert.alert('Hapus dari antrean?', item.summary, [
                  { text: 'Batal', style: 'cancel' },
                  { text: 'Hapus', style: 'destructive', onPress: onDiscard },
                ])
              }
            />
          )}
        </View>
      </View>
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  iconBox: {
    width: scale(40),
    height: scale(40),
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  col: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xxs,
    marginBottom: 5,
  },
  summary: {
    ...typography.h3,
    fontSize: moderateScale(13.5),
    color: colors.textPrimary,
  },
  meta: {
    fontSize: moderateScale(11.5),
    color: colors.textMuted,
    marginTop: 3,
  },
});

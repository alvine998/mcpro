import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { USE_DUMMY_API } from '../../services/apiClient';
import { colors, spacing, typography } from '../../theme/tokens';
import { DefectItem } from '../../types/models';
import { formatDateId } from '../../utils/formatters';
import { moderateScale } from '../../utils/responsive';
import { AppButton } from '../common/AppButton';
import { SurfaceCard } from '../common/SurfaceCard';
import { PhotoSurface } from '../common/PhotoSurface';
import { StatusBadge } from '../common/StatusBadge';

interface DefectCardProps {
  defect: DefectItem;
  statusPending: boolean;
  onCycleStatus: (id: string) => Promise<void>;
}

export const DefectCard: React.FC<DefectCardProps> = ({
  defect,
  statusPending,
  onCycleStatus,
}) => {
  const [saving, setSaving] = useState(false);
  const updateStatus = async () => {
    setSaving(true);
    try {
      await onCycleStatus(defect.id);
    } finally {
      setSaving(false);
    }
  };
  const severityLabel = { minor: 'Ringan', major: 'Berat', critical: 'Kritis' };
  const nextAction = {
    open: 'Mulai perbaikan',
    fixing: 'Verifikasi perbaikan',
    verified: 'Buka kembali temuan',
  };
  const severityTone =
    defect.severity === 'critical'
      ? 'danger'
      : defect.severity === 'major'
      ? 'warning'
      : 'info';

  const statusTone =
    defect.status === 'verified'
      ? 'success'
      : defect.status === 'fixing'
      ? 'gold'
      : 'danger';

  const statusLabel =
    defect.status === 'verified'
      ? 'Terverifikasi'
      : defect.status === 'fixing'
      ? 'Sedang diperbaiki'
      : 'Terbuka';

  return (
    <SurfaceCard noPadding variant="elevated" style={styles.card}>
      {defect.photoUrl ? (
        <View style={styles.photo}>
          <PhotoSurface uri={defect.photoUrl} label={defect.area} />
        </View>
      ) : null}
      <View style={styles.body}>
        <View style={styles.badgeRow}>
          <StatusBadge label={defect.unitCode} tone="gold" />
          <StatusBadge
            label={severityLabel[defect.severity]}
            tone={severityTone}
          />
          <StatusBadge label={statusLabel} tone={statusTone} />
          {statusPending && (
            <StatusBadge label="Di antrean sinkronisasi" tone="warning" />
          )}
        </View>

        <Text style={styles.area}>{defect.area}</Text>
        <Text style={styles.desc}>{defect.description}</Text>
        <Text style={styles.meta}>
          Target Perbaikan: {formatDateId(defect.targetFixDate)}
        </Text>

        {(USE_DUMMY_API || defect.status !== 'verified') && (
          <AppButton
            label={nextAction[defect.status]}
            icon="sync"
            variant="secondary"
            compact
            loading={saving}
            disabled={statusPending}
            onPress={updateStatus}
            style={styles.btn}
          />
        )}
      </View>
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.md,
  },
  photo: {
    width: '100%',
    height: 148,
  },
  body: {
    padding: spacing.md,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: spacing.xs,
  },
  area: {
    ...typography.h3,
    fontSize: moderateScale(15),
    color: colors.textPrimary,
  },
  desc: {
    ...typography.body,
    fontSize: moderateScale(12.5),
    color: colors.textSecondary,
    marginTop: 4,
  },
  meta: {
    fontSize: moderateScale(11.5),
    color: colors.textMuted,
    marginTop: 6,
  },
  btn: {
    marginTop: spacing.sm,
  },
});

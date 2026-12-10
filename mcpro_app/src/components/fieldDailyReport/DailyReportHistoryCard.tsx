import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme/tokens';
import { DailyFieldReport } from '../../types/models';
import { formatDateId } from '../../utils/formatters';
import { moderateScale } from '../../utils/responsive';
import { SurfaceCard } from '../common/SurfaceCard';
import { StatusBadge } from '../common/StatusBadge';

interface DailyReportHistoryCardProps {
  report: DailyFieldReport;
}

export const DailyReportHistoryCard: React.FC<DailyReportHistoryCardProps> = ({
  report,
}) => {
  return (
    <SurfaceCard style={styles.card}>
      <View style={styles.topRow}>
        <StatusBadge label={formatDateId(report.reportDate)} tone="gold" />
        <StatusBadge
          label={report.synced ? 'Terkirim' : 'Offline Queue'}
          tone={report.synced ? 'success' : 'warning'}
        />
      </View>

      <Text style={styles.cluster}>
        {report.projectName} • {report.clusterName}
      </Text>
      <Text style={styles.stats}>
        Cuaca: {report.weather} • Pekerja: {report.workerCount} org • Unit
        Aktif: {report.activeUnitsCount}
      </Text>
      <Text style={styles.body}>Kendala: {report.obstacles}</Text>
      <Text style={styles.notes}>Catatan: {report.notes}</Text>
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  cluster: {
    ...typography.h3,
    fontSize: moderateScale(13.5),
    color: colors.textPrimary,
  },
  stats: {
    fontSize: moderateScale(12),
    color: colors.brandTeal,
    fontWeight: '600',
    marginTop: 4,
  },
  body: {
    fontSize: moderateScale(12),
    color: colors.textSecondary,
    marginTop: 6,
  },
  notes: {
    fontSize: moderateScale(12),
    color: colors.textMuted,
    marginTop: 3,
  },
});

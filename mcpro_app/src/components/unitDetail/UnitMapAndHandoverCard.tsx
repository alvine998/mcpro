import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { PropertyUnit } from '../../types/models';
import { formatDateId, getTodayIso } from '../../utils/formatters';
import { AppButton } from '../common/AppButton';
import { AppIcon } from '../common/AppIcon';
import { DatePickerField } from '../common/DatePickerField';
import { FormInput } from '../common/FormInput';
import { OsmMapView } from '../common/OsmMapView';
import { SectionHeading } from '../common/SectionHeading';
import { StatusBadge } from '../common/StatusBadge';
import { SurfaceCard } from '../common/SurfaceCard';

interface UnitMapAndHandoverCardProps {
  unit: PropertyUnit;
  onSignHandover: (params: {
    unitId: string;
    signerName: string;
    handoverDate: string;
    notes: string;
  }) => Promise<boolean>;
}

export function UnitMapAndHandoverCard({
  unit,
  onSignHandover,
}: UnitMapAndHandoverCardProps) {
  const [signerName, setSignerName] = useState(unit.buyerName);
  const [handoverDate, setHandoverDate] = useState(
    unit.handover.scheduledDate || getTodayIso(),
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const canSign = unit.overallProgress >= 90;
  const unitDetails = [
    {
      icon: 'floor-plan',
      label: unit.unitType,
      value: `Luas tanah ${unit.landAreaM2} m² · Luas bangunan ${unit.buildingAreaM2} m²`,
    },
    {
      icon: 'hard-hat',
      label: 'Pengawas',
      value: [unit.supervisorName, unit.contractorName]
        .filter(Boolean)
        .join(' · '),
    },
    {
      icon: 'account-tie-outline',
      label: 'Marketing',
      value: unit.marketingName,
    },
  ];

  const handleSign = async () => {
    setSubmitting(true);
    await onSignHandover({
      unitId: unit.id,
      signerName: signerName.trim() || unit.buyerName,
      handoverDate,
      notes:
        notes.trim() || 'Unit diterima dalam kondisi baik sesuai spesifikasi.',
    });
    setSubmitting(false);
  };

  return (
    <View style={styles.sections}>
      <View>
        <SectionHeading title="Informasi unit" />
        <SurfaceCard style={styles.details}>
          {unitDetails.map(detail => (
            <View key={detail.icon} style={styles.detail}>
              <View style={styles.detailIcon}>
                <AppIcon
                  name={detail.icon}
                  size={20}
                  color={colors.brandTeal}
                />
              </View>
              <View style={styles.copy}>
                <Text style={styles.detailLabel}>{detail.label}</Text>
                <Text style={styles.body}>{detail.value}</Text>
              </View>
            </View>
          ))}
        </SurfaceCard>
      </View>

      <View>
        <SectionHeading title="Lokasi unit" />
        <OsmMapView
          coordinate={unit.coordinate}
          markerTitle={`${unit.code} - ${unit.projectName}`}
          height={200}
        />
      </View>

      <View>
        <SectionHeading title="Serah terima" />
        <SurfaceCard>
          <View style={styles.handoverHeader}>
            <Text style={styles.handoverTitle}>
              Berita Acara Serah Terima (BAST)
            </Text>
            <StatusBadge
              label={unit.handover.signed ? 'Ditandatangani' : 'Menunggu BAST'}
              tone={unit.handover.signed ? 'success' : 'gold'}
            />
          </View>

          {unit.handover.signed ? (
            <View style={styles.signedBox}>
              <AppIcon
                name="check-decagram-outline"
                size={20}
                color={colors.success}
              />
              <View style={styles.copy}>
                <Text style={styles.detailLabel}>
                  {unit.handover.bastNumber}
                </Text>
                <Text style={styles.body}>{unit.handover.signerName}</Text>
                <Text style={styles.body}>
                  {formatDateId(unit.handover.signedAt ?? '')}
                </Text>
              </View>
            </View>
          ) : (
            <>
              <Text style={styles.body}>
                {canSign
                  ? 'Konfirmasi penerimaan unit untuk menandatangani BAST digital.'
                  : 'BAST digital dapat dikonfirmasi setelah progres unit mencapai 90%.'}
              </Text>
              {canSign && (
                <View style={styles.form}>
                  <FormInput
                    label="Nama lengkap penerima kunci"
                    placeholder="Nama penerima kunci"
                    value={signerName}
                    onChangeText={setSignerName}
                    icon="draw-pen"
                  />
                  <DatePickerField
                    label="Tanggal serah terima"
                    value={handoverDate}
                    onChange={setHandoverDate}
                  />
                  <FormInput
                    label="Catatan serah terima"
                    placeholder="Unit diterima dalam kondisi baik…"
                    value={notes}
                    onChangeText={setNotes}
                    icon="clipboard-text-outline"
                    multiline
                    numberOfLines={2}
                  />
                  <AppButton
                    label="Tanda tangan BAST"
                    icon="file-sign"
                    onPress={handleSign}
                    loading={submitting}
                  />
                </View>
              )}
            </>
          )}
        </SurfaceCard>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: spacing.xl,
  },
  details: {
    gap: spacing.md,
  },
  detail: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  detailIcon: {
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
  detailLabel: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  handoverHeader: {
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  handoverTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  body: {
    ...typography.body,
    color: colors.textSecondary,
  },
  form: {
    marginTop: spacing.md,
  },
  signedBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    backgroundColor: colors.successSoft,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
});

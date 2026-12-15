import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme/tokens';
import { DailyFieldReport, PropertyUnit } from '../../types/models';
import { getTodayIso } from '../../utils/formatters';
import { moderateScale } from '../../utils/responsive';
import { ChoiceGroup } from '../common/ChoiceGroup';
import { FormError } from '../common/FormError';
import { DatePickerField } from '../common/DatePickerField';
import { AppButton } from '../common/AppButton';
import { SurfaceCard } from '../common/SurfaceCard';
import { FormInput } from '../common/FormInput';

const WEATHERS: DailyFieldReport['weather'][] = [
  'Cerah',
  'Berawan',
  'Hujan Ringan',
  'Hujan Deras',
];

interface DailyReportFormProps {
  units: readonly PropertyUnit[];
  isOfflineMode: boolean;
  onSubmit: (payload: {
    reportDate: string;
    projectName: string;
    clusterName: string;
    projectId?: string;
    clusterId?: string;
    weather: DailyFieldReport['weather'];
    workerCount: number;
    activeUnitsCount: number;
    obstacles: string;
    notes: string;
  }) => Promise<boolean>;
}

export const DailyReportForm: React.FC<DailyReportFormProps> = ({
  isOfflineMode,
  units,
  onSubmit,
}) => {
  const [reportDate, setReportDate] = useState(getTodayIso(units[0]?.timezone));
  const [block, setBlock] = useState('');
  const blockKey = (unit: PropertyUnit) =>
    unit.clusterId ??
    `${unit.projectName}:${unit.clusterName}:${unit.blockName}`;
  const blocks = [
    ...new Map(units.map(unit => [blockKey(unit), unit])).values(),
  ];
  const activeBlock =
    blocks.find(unit => blockKey(unit) === block) ?? blocks[0];
  const [weather, setWeather] = useState<DailyFieldReport['weather']>('Cerah');
  const [workerCount, setWorkerCount] = useState('');
  const [activeUnitsCount, setActiveUnitsCount] = useState('');
  const [obstacles, setObstacles] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');

  const handleSave = async () => {
    const workers = Number(workerCount);
    const activeUnits = Number(activeUnitsCount);

    if (!activeBlock) {
      setError('Pilih blok proyek.');
      return;
    }
    if (
      !workerCount.trim() ||
      !activeUnitsCount.trim() ||
      !Number.isSafeInteger(workers) ||
      workers < 0 ||
      !Number.isSafeInteger(activeUnits) ||
      activeUnits < 0
    ) {
      setError('Isi jumlah pekerja dan unit dengan bilangan bulat minimal 0.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      const saved = await onSubmit({
        reportDate,
        weather,
        projectName: activeBlock.projectName,
        clusterName: activeBlock.clusterName,
        projectId: activeBlock.projectId,
        clusterId: activeBlock.clusterId,
        workerCount: workers,
        activeUnitsCount: activeUnits,
        obstacles: obstacles.trim() || 'Tidak ada kendala.',
        notes: notes.trim(),
      }).catch(() => false);
      if (saved) {
        setWorkerCount('');
        setActiveUnitsCount('');
        setObstacles('');
        setNotes('');
      } else {
        setError('Laporan belum tersimpan. Coba kembali.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceCard variant="elevated" style={styles.card}>
      <Text style={styles.title}>Laporan baru</Text>

      <DatePickerField
        label="Tanggal laporan"
        value={reportDate}
        onChange={setReportDate}
      />

      <ChoiceGroup
        label="Blok proyek"
        options={blocks.map(unit => ({
          value: blockKey(unit),
          label: `${unit.projectName} · ${unit.clusterName} · ${unit.blockName}`,
        }))}
        value={activeBlock ? blockKey(activeBlock) : ''}
        onChange={value => {
          setBlock(value);
          setReportDate(
            getTodayIso(
              blocks.find(unit => blockKey(unit) === value)?.timezone,
            ),
          );
        }}
      />
      <ChoiceGroup
        label="Kondisi cuaca"
        options={WEATHERS.map(value => ({ value, label: value }))}
        value={weather}
        onChange={setWeather}
      />

      <View style={styles.row}>
        <View style={styles.half}>
          <FormInput
            label="Jumlah pekerja"
            placeholder="0"
            value={workerCount}
            onChangeText={setWorkerCount}
            icon="account-hard-hat"
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.half}>
          <FormInput
            label="Unit dikerjakan"
            placeholder="0"
            value={activeUnitsCount}
            onChangeText={setActiveUnitsCount}
            icon="home-city-outline"
            keyboardType="number-pad"
          />
        </View>
      </View>

      <FormInput
        label="Kendala (opsional)"
        placeholder="Tulis kendala di lokasi (opsional)"
        value={obstacles}
        onChangeText={setObstacles}
        icon="alert-circle-outline"
        multiline
        numberOfLines={2}
      />

      <FormInput
        label="Rencana besok (opsional)"
        placeholder="Rencana pekerjaan besok (opsional)"
        value={notes}
        onChangeText={setNotes}
        icon="notebook-outline"
        multiline
        numberOfLines={2}
      />

      <FormError message={error} />
      <AppButton
        label={isOfflineMode ? 'Simpan ke antrean offline' : 'Kirim laporan'}
        icon="send-outline"
        variant={isOfflineMode ? 'teal' : 'primary'}
        onPress={handleSave}
        loading={saving}
      />
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.md,
  },
  title: {
    ...typography.h3,
    fontSize: moderateScale(15),
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  half: {
    flex: 1,
  },
});

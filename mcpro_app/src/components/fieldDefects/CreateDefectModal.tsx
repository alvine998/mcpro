import React, { useState } from 'react';
import { DefectItem, GeoCoordinate, PropertyUnit } from '../../types/models';
import { getTodayIso } from '../../utils/formatters';
import { AppButton } from '../common/AppButton';
import { ChoiceGroup } from '../common/ChoiceGroup';
import { DatePickerField } from '../common/DatePickerField';
import { FormError } from '../common/FormError';
import { FormInput } from '../common/FormInput';
import { FormSheet } from '../common/FormSheet';

const severities = [
  { value: 'minor', label: 'Ringan' },
  { value: 'major', label: 'Berat' },
  { value: 'critical', label: 'Kritis' },
] as const;

interface CreateDefectModalProps {
  visible: boolean;
  units: PropertyUnit[];
  onClose: () => void;
  onSubmit: (payload: {
    unitId: string;
    unitCode: string;
    area: string;
    description: string;
    severity: DefectItem['severity'];
    targetFixDate: string;
    coordinate: GeoCoordinate;
  }) => Promise<boolean>;
}

export function CreateDefectModal({
  visible,
  units,
  onClose,
  onSubmit,
}: CreateDefectModalProps) {
  const [unitId, setUnitId] = useState('');
  const [area, setArea] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<DefectItem['severity']>('minor');
  const [targetFixDate, setTargetFixDate] = useState(getTodayIso);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const unit = units.find(item => item.id === unitId) ?? units[0];

  const handleSave = async () => {
    if (!unit) return;
    if (!area.trim() || !description.trim()) {
      setError('Isi area temuan dan deskripsi kerusakan.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const saved = await onSubmit({
        unitId: unit.id,
        unitCode: unit.code,
        coordinate: unit.coordinate,
        area: area.trim(),
        description: description.trim(),
        severity,
        targetFixDate,
      }).catch(() => false);
      if (saved) {
        setArea('');
        setDescription('');
        onClose();
      } else {
        setError('Temuan belum tersimpan. Coba kembali.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      title="Catat temuan"
      onClose={() => {
        setError('');
        onClose();
      }}
    >
      <ChoiceGroup
        label="Unit"
        options={units.map(item => ({ value: item.id, label: item.code }))}
        value={unit?.id ?? ''}
        onChange={setUnitId}
      />
      <ChoiceGroup
        label="Tingkat keparahan"
        options={severities}
        value={severity}
        onChange={setSeverity}
      />
      <FormInput
        label="Area temuan"
        placeholder="Contoh: Dinding kamar mandi"
        value={area}
        onChangeText={setArea}
        icon="map-marker-outline"
      />
      <FormInput
        label="Deskripsi kerusakan"
        placeholder="Jelaskan jenis dan lokasi kerusakan"
        value={description}
        onChangeText={setDescription}
        icon="text-box-outline"
        multiline
        numberOfLines={3}
      />
      <DatePickerField
        label="Target perbaikan"
        value={targetFixDate}
        onChange={setTargetFixDate}
      />
      <FormError message={error} />
      <AppButton
        label="Simpan temuan"
        icon="content-save-outline"
        onPress={handleSave}
        loading={loading}
        disabled={!unit}
      />
    </FormSheet>
  );
}
